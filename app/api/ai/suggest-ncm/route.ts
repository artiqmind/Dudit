import { type NextRequest, NextResponse } from "next/server"
import crypto from "node:crypto"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { withCSRFProtection } from "@/lib/security/csrf-middleware"
import { redis } from "@/lib/redis"

const NCM_CACHE_PREFIX = "ai:cache:ncm:v1:"
const NCM_REDIS_TTL_SECONDS = 60 * 60 * 24 * 30 // 30 dias (tabela fiscal pública)
const NCM_MEM_TTL_MS = 60 * 60 * 1000 // 1 hora
const NCM_MEM_MAX = 500
const ncmMemoryCache = new Map<string, { suggestions: any[]; expiresAt: number }>()

function getNcmCacheKey(cleanName: string): string {
    return `${NCM_CACHE_PREFIX}${crypto.createHash("sha256").update(cleanName).digest("hex").slice(0, 24)}`
}

function setNcmMemoryCache(key: string, suggestions: any[]) {
    if (ncmMemoryCache.size >= NCM_MEM_MAX) {
        const firstKey = ncmMemoryCache.keys().next().value
        if (firstKey) ncmMemoryCache.delete(firstKey)
    }
    ncmMemoryCache.set(key, { suggestions, expiresAt: Date.now() + NCM_MEM_TTL_MS })
}

function saveNcmCache(key: string, suggestions: any[]) {
    setNcmMemoryCache(key, suggestions)
    redis.set(key, suggestions, { ex: NCM_REDIS_TTL_SECONDS }).catch(() => {})
}

// ------------------------------------------------------------------
// 1. DICIONÁRIO VIP (Blindado e Atualizado 2024/2025)
// ------------------------------------------------------------------
// VIP MAP FOCADO EM "PEGADINHAS" E "SINÔNIMOS"
// O resto (arroz, camisa, martelo) a busca no banco ou a IA resolvem sozinhas.
const VIP_MAP: Record<string, string> = {
    // --- Nomes Populares vs Nomes Técnicos ---
    "bombril": "73231000",   // Técnico: Palha de aço
    "cotonete": "56012190",  // Técnico: Hastes flexíveis
    "band-aid": "30051010",  // Técnico: Curativo adesivo
    "durex": "39191010",     // Técnico: Fita adesiva
    "isopor": "39031120",    // Técnico: Poliestireno expandido
    "tupperware": "39241000",// Técnico: Artefatos de mesa plástico
    "t-shirt": "61091000",   // Técnico: Camisetas
    "regata": "61091000",
    "moletons": "61102000",
    "jeans": "62034200",     // Técnico: Calças de algodão

    // --- Bebidas (Monofásicos Garantidos) ---
    "coca": "22021000",
    "tubaina": "22021000",
    "sukita": "22021000",
    "pepsi": "22021000",
    "guarana": "22021000",
    "fanta": "22021000",
    "sprite": "22021000",
    "energético": "22029900",
    "red bull": "22029900",
    "monster": "22029900",

    // --- Limpeza (Mudanças recentes de NCM) ---
    "detergente": "34025000", // Código novo
    "ypê": "34025000",
    "limpol": "34025000",
    "minuano": "34025000",
    "veja": "34029090",       // Multiuso
    "vanish": "28289011",     // Alvejante

    // --- Higiene ---
    "pampers": "96190000",    // Fraldas
    "huggies": "96190000",
    "modess": "96190000",     // Absorvente
    "colgate": "33061000",
    "sorriso": "33061000",
    "oral-b": "96032100",     // Escova

    // --- Comidas Específicas ---
    "doriana": "15171000",
    "qualy": "15171000",
    "nutella": "18069000",
    "toddy": "18069000",
    "nescau": "18069000",
    "leite ninho": "04022110",
    "miojo": "19023000",
    "nissin": "19023000",
    "bis": "18063210",
    "kitkat": "18063210"
};

// PALAVRAS DE EMBALAGEM (IGNORAR NA BUSCA)
const GENERIC_CONTAINERS = [
    "caixa", "caixinha", "pacote", "pct", "pote", "potes",
    "garrafa", "litro", "lata", "saco", "sacola", "kit", "unidade", "peca", "kg", "g", "ml"
];

const STOP_WORDS = ["de", "da", "do", "com", "para", "e", "sem", "ao"];

async function handleSuggestNCM(req: NextRequest) {
    try {
        // --- Rate Limit & Auth ---
        const { RateLimitCategory } = await import("@/lib/rate-limiter")
        const { checkRateLimit } = await import("@/lib/security/rate-limiter-wrapper")
        const rateLimit = await checkRateLimit(RateLimitCategory.API_GENERAL)
        if (!rateLimit.success) return NextResponse.json({ error: "Muitas requisições." }, { status: 429 })

        const { requireActiveApiUser } = await import("@/lib/auth/api-auth")
        const { user, errorResponse } = await requireActiveApiUser()
        if (errorResponse) return errorResponse
        // -------------------------

        const { productName } = await req.json()
        if (typeof productName !== "string" || !productName.trim()) {
            return NextResponse.json({ error: "Nome obrigatório" }, { status: 400 })
        }
        if (productName.trim().length > 160) {
            return NextResponse.json({ error: "Nome do produto muito longo (máximo 160 caracteres)." }, { status: 400 })
        }

        const cleanName = productName.trim().replace(/['"]/g, "").toLowerCase()
        const cacheKey = getNcmCacheKey(cleanName)

        // 0. Cache 2 níveis (RAM + Redis 30d) — NCM é tabela fiscal pública da Receita Federal
        const memHit = ncmMemoryCache.get(cacheKey)
        if (memHit && memHit.expiresAt > Date.now()) {
            return NextResponse.json({ suggestions: memHit.suggestions, cached: true })
        }
        try {
            const redisHit = await redis.get<any[]>(cacheKey)
            if (Array.isArray(redisHit) && redisHit.length > 0) {
                setNcmMemoryCache(cacheKey, redisHit)
                return NextResponse.json({ suggestions: redisHit, cached: true })
            }
        } catch {}

        const words = cleanName.split(" ").filter((w: string) => !STOP_WORDS.includes(w) && w.length > 1);

        const supabase = await getSupabaseServerClient()
        const finalSuggestions = []
        const seenNcms = new Set()

        // 1. VIP MAP
        let vipNcm = null
        for (let i = words.length; i > 0; i--) {
            const phrase = words.slice(0, i).join(" ")
            if (VIP_MAP[phrase]) {
                vipNcm = VIP_MAP[phrase]
                break
            }
        }
        if (!vipNcm) {
            for (let i = words.length - 1; i >= 0; i--) { // Busca reversa (Bombom > Caixa)
                if (VIP_MAP[words[i]]) {
                    vipNcm = VIP_MAP[words[i]]
                    break
                }
            }
        }

        if (vipNcm) {
            const { data: dbMatch } = await supabase
                .from("ncm_data")
                .select("codigo, descricao, nacionalfederal, estadual, municipal")
                .or(`codigo.eq.${vipNcm},codigo.eq.${formatNcm(vipNcm)}`)
                .maybeSingle()

            const vipSuggestions = [{
                ncm: vipNcm,
                description: dbMatch?.descricao || "Classificação Padrão Varejo",
                confidence: "alta",
                reasoning: "Item de alto giro identificado automaticamente.",
                taxData: dbMatch ? { nacionalFederal: dbMatch.nacionalfederal, estadual: dbMatch.estadual, municipal: dbMatch.municipal } : null
            }]
            saveNcmCache(cacheKey, vipSuggestions)
            return NextResponse.json({ suggestions: vipSuggestions })
        }

        // 2. IA (Fonte Primária) - Usando Groq
        const apiKey = process.env.GROQ_API_KEY
        if (apiKey) {
            try {
                const prompt = `
              Atue como banco de dados fiscal. Liste 3 NCMs (8 dígitos) para: "${cleanName}".
              - Ignore embalagens (Caixa, Pote). Foque no produto.
              - "Caixa de Bombom" = 18069000 (Chocolate).
              - Ordene por probabilidade.
              - Retorne JSON no formato: { "suggestions": [{ "ncm": "12345678", "description": "...", "confidence": "alta", "reasoning": "..." }] }
            `

                const groqResponse = await fetch(
                    "https://api.groq.com/openai/v1/chat/completions",
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${apiKey}`,
                        },
                        body: JSON.stringify({
                            model: "qwen/qwen3.8-27b",
                            messages: [{ role: "user", content: prompt }],
                            temperature: 0.1,
                            response_format: { type: "json_object" },
                        }),
                        signal: AbortSignal.timeout(15_000),
                    }
                )

                if (groqResponse.ok) {
                    const data = await groqResponse.json()
                    const result = JSON.parse(data.choices?.[0]?.message?.content || "{}")
                    const aiSuggestions = Array.isArray(result.suggestions) ? result.suggestions : []

                    // Batch lookup in ncm_data (eliminates N+1 sequential queries)
                    const candidateCodes: string[] = []
                    for (const item of aiSuggestions) {
                        const code = String(item?.ncm || "").replace(/\D/g, "")
                        if (code.length >= 8 && !candidateCodes.includes(code)) {
                            candidateCodes.push(code)
                        }
                    }

                    if (candidateCodes.length > 0) {
                        const lookupKeys = Array.from(
                            new Set(candidateCodes.flatMap((c) => [c, formatNcm(c)]))
                        )
                        const { data: matchedRows } = await supabase
                            .from("ncm_data")
                            .select("codigo, descricao, nacionalfederal, estadual, municipal")
                            .in("codigo", lookupKeys)

                        const rowByCleanCode = new Map<string, any>()
                        for (const row of matchedRows || []) {
                            rowByCleanCode.set(String(row.codigo || "").replace(/\D/g, ""), row)
                        }

                        for (const code of candidateCodes) {
                            if (seenNcms.has(code)) continue
                            const check = rowByCleanCode.get(code)
                            if (check) {
                                finalSuggestions.push({
                                    ncm: code,
                                    description: check.descricao,
                                    confidence: "alta",
                                    reasoning: "Sugestão Inteligente (IA)",
                                    taxData: { nacionalFederal: check.nacionalfederal, estadual: check.estadual, municipal: check.municipal }
                                })
                                seenNcms.add(code)
                            }
                        }
                    }
                }
            } catch (e) {
                console.warn("[NCM] Erro na IA (Groq), indo para fallback:", e)
            }
        }

        if (finalSuggestions.length >= 3) {
            const top = finalSuggestions.slice(0, 3)
            saveNcmCache(cacheKey, top)
            return NextResponse.json({ suggestions: top })
        }

        // 3. BUSCA OFFLINE MELHORADA (Anti-Embalagem)
        let candidates: any[] = []
        let matchedTerm = ""

        // Tenta: Frase Inteira -> Palavras Individuais (Reverso)
        // "caixa de bombom" -> "bombom" (Caixa é ignorado)
        const searchTerms = [cleanName, ...words.reverse()];

        for (const term of searchTerms) {
            if (term.length < 3) continue
            if (GENERIC_CONTAINERS.includes(term) && term !== cleanName) continue; // Pula "caixa"

            const { data } = await supabase
                .from("ncm_data")
                .select("codigo, descricao, nacionalfederal, estadual, municipal")
                .ilike("descricao", `%${term}%`)
                .limit(30)

            if (data && data.length > 0) {
                matchedTerm = term
                candidates = data
                break
            }
        }

        if (candidates.length > 0) {
            const scoredCandidates = candidates.map((item: any) => {
                let score = 0
                const desc = item.descricao.toLowerCase()

                // Score: Começa com a palavra? (+100)
                if (desc.startsWith(matchedTerm)) score += 100

                // Score: Tamanho (Menor descrição = categoria mãe = melhor)
                score -= (desc.length * 0.5)

                return { item, score }
            })

            scoredCandidates.sort((a: any, b: any) => b.score - a.score)

            for (const candidate of scoredCandidates) {
                if (finalSuggestions.length >= 3) break
                const code = candidate.item.codigo.replace(/\D/g, "")
                if (!seenNcms.has(code)) {
                    finalSuggestions.push({
                        ncm: code,
                        description: candidate.item.descricao,
                        confidence: "média",
                        reasoning: `Busca local por "${matchedTerm}"`,
                        taxData: { nacionalFederal: candidate.item.nacionalfederal, estadual: candidate.item.estadual, municipal: candidate.item.municipal }
                    })
                    seenNcms.add(code)
                }
            }
        }

        if (finalSuggestions.length > 0) {
            saveNcmCache(cacheKey, finalSuggestions)
            return NextResponse.json({ suggestions: finalSuggestions })
        }

        return NextResponse.json({ error: "NCM não encontrado." }, { status: 404 })

    } catch (error: any) {
        console.error("[NCM] Erro Fatal:", error)
        return NextResponse.json({ error: "Erro interno." }, { status: 500 })
    }
}

function formatNcm(ncm: string) {
    return ncm.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1.$2.$3")
}

export const POST = withCSRFProtection(handleSuggestNCM)
