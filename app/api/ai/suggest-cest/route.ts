import { type NextRequest, NextResponse } from "next/server"
import crypto from "node:crypto"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { withCSRFProtection } from "@/lib/security/csrf-middleware"
import { redis } from "@/lib/redis"

const CEST_CACHE_PREFIX = "ai:cache:cest:v1:"
const CEST_REDIS_TTL_SECONDS = 60 * 60 * 24 * 30 // 30 dias (tabela fiscal pública CONFAZ)
const CEST_MEM_TTL_MS = 60 * 60 * 1000 // 1 hora
const CEST_MEM_MAX = 500
const cestMemoryCache = new Map<string, { payload: Record<string, any>; expiresAt: number }>()

function getCestCacheKey(ncmClean: string, productName: string): string {
  const normalized = `${ncmClean}:${productName.trim().toLowerCase()}`
  return `${CEST_CACHE_PREFIX}${crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 24)}`
}

function setCestMemoryCache(key: string, payload: Record<string, any>) {
  if (cestMemoryCache.size >= CEST_MEM_MAX) {
    const firstKey = cestMemoryCache.keys().next().value
    if (firstKey) cestMemoryCache.delete(firstKey)
  }
  cestMemoryCache.set(key, { payload, expiresAt: Date.now() + CEST_MEM_TTL_MS })
}

function saveCestCache(key: string, payload: Record<string, any>) {
  setCestMemoryCache(key, payload)
  redis.set(key, payload, { ex: CEST_REDIS_TTL_SECONDS }).catch(() => {})
}

function normalizeNcm(ncm: string): string {
  if (!ncm) return ""
  let clean = ncm.replace(/\D/g, "")
  if (clean.length === 7) clean = "0" + clean
  return clean
}

function normalizeCest(cest: string): string {
  if (!cest) return ""
  return cest.replace(/\D/g, "")
}

async function handleSuggestCEST(req: NextRequest) {
  try {
    // --- Auth/Rate Limit ---
    const { RateLimitCategory } = await import("@/lib/rate-limiter")
    const { checkRateLimit } = await import("@/lib/security/rate-limiter-wrapper")
    const rateLimit = await checkRateLimit(RateLimitCategory.API_GENERAL)
    if (!rateLimit.success) return NextResponse.json({ error: "Muitas requisições." }, { status: 429 })

    const { requireActiveApiUser } = await import("@/lib/auth/api-auth")
    const { user, errorResponse } = await requireActiveApiUser()
    if (errorResponse) return errorResponse
    // -----------------------

    const { productName, ncmCode } = await req.json()
    if (typeof productName !== "string" || !productName.trim() || typeof ncmCode !== "string" || !ncmCode.trim()) {
      return NextResponse.json({ error: "Dados incompletos" }, { status: 400 })
    }
    if (productName.trim().length > 160 || ncmCode.trim().length > 20) {
      return NextResponse.json({ error: "Parâmetros excedem o limite permitido." }, { status: 400 })
    }

    const ncmClean = normalizeNcm(ncmCode)
    const ncmFormatted = ncmClean.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1.$2.$3")
    const cacheKey = getCestCacheKey(ncmClean, productName)

    // 0. Cache 2 níveis (RAM + Redis 30d) — CEST é tabela fiscal pública CONFAZ
    const memHit = cestMemoryCache.get(cacheKey)
    if (memHit && memHit.expiresAt > Date.now()) {
      return NextResponse.json({ ...memHit.payload, cached: true })
    }
    try {
      const redisHit = await redis.get<Record<string, any>>(cacheKey)
      if (redisHit && typeof redisHit === "object" && "found" in redisHit) {
        setCestMemoryCache(cacheKey, redisHit)
        return NextResponse.json({ ...redisHit, cached: true })
      }
    } catch {}

    const supabase = await getSupabaseServerClient()

    // 1. Busca exata no banco (ambas colunas NCM)
    let { data: candidates } = await supabase
      .from("cest_data")
      .select("*")
      .or(`NCM.eq.${ncmClean},NCM.eq.${ncmFormatted}`)

    // Fallback para coluna antiga NCM/SH
    if (!candidates || candidates.length === 0) {
      const { data: retryData } = await supabase
        .from("cest_data")
        .select("*")
        .or(`"NCM/SH.".eq.${ncmClean},"NCM/SH.".eq.${ncmFormatted}`)
      candidates = retryData || []
    }

    // 2. Fallback: busca por prefixo (primeiros 4 dígitos = capítulo)
    if (!candidates || candidates.length === 0) {
      const chapter = ncmClean.substring(0, 4)

      const { data: chapterMatches } = await supabase
        .from("cest_data")
        .select("*")
        .or(`NCM.like.${chapter}%,"NCM/SH.".like.${chapter}%`)
        .limit(20)

      candidates = chapterMatches || []
    }

    if (!candidates || candidates.length === 0) {
      const notFoundPayload = {
        found: false,
        cest: null,
        csosn: "102",
        message: "Nenhum CEST encontrado.",
      }
      saveCestCache(cacheKey, notFoundPayload)
      return NextResponse.json(notFoundPayload)
    }

    // 3. Se encontrou apenas 1 resultado, retorna direto
    if (candidates.length === 1) {
      const row = candidates[0]
      const cestCode = row["CEST"] || row["CEST."]
      const desc = row["Descricao"] || row["Descrição"] || row["Descrição CEST"]

      const exactPayload = {
        found: true,
        cest: normalizeCest(cestCode),
        csosn: "500",
        method: "db_exact",
        description: desc,
      }
      saveCestCache(cacheKey, exactPayload)
      return NextResponse.json(exactPayload)
    }

    // 4. Múltiplos resultados: usa IA (Groq) para desempatar
    const optionsList = candidates
      .map((row: any, idx: number) => {
        const c = row["CEST"] || row["CEST."]
        const d = row["Descricao"] || row["Descrição"] || row["Descrição CEST"]
        return `ID: ${idx} | CEST: ${c} | Desc: "${d}"`
      })
      .join("\n")

    const apiKey = process.env.GROQ_API_KEY
    if (!apiKey) {
      console.error("[CEST] API Key do Groq não configurada")
      // Fallback: retorna primeiro resultado
      const fallbackRow = candidates[0]
      return NextResponse.json({
        found: true,
        cest: normalizeCest(fallbackRow["CEST"] || fallbackRow["CEST."]),
        csosn: "500",
        method: "fallback_first",
        description: fallbackRow["Descricao"] || fallbackRow["Descrição"],
      })
    }

    const prompt = `
      Auditor Fiscal. Produto: "${productName}".
      Escolha o CEST correto da lista.
      - Atenção a PESO/VOLUME (ex: 500g, 1kg).
      - Atenção a EMBALAGEM (Vidro, Pet, Lata).
      
      Lista:
      ${optionsList}
      
      Retorne JSON no formato: { "selected_id": 0, "reasoning": "..." }
    `

    try {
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
            temperature: 0.0,
            response_format: { type: "json_object" },
          }),
          signal: AbortSignal.timeout(15_000),
        }
      )

      if (!groqResponse.ok) {
        throw new Error(`Groq API retornou status ${groqResponse.status}`)
      }

      const result = await groqResponse.json()

      if (!result.choices || !result.choices[0]?.message?.content) {
        throw new Error("Resposta da IA em formato inesperado")
      }

      const aiContent = JSON.parse(result.choices[0].message.content)

      const selectedIndex = aiContent.selected_id || 0
      const selectedRow = candidates[selectedIndex] || candidates[0]

      const finalCest = selectedRow["CEST"] || selectedRow["CEST."]
      const finalDesc = selectedRow["Descricao"] || selectedRow["Descrição"] || selectedRow["Descrição CEST"]

      const aiPayload = {
        found: true,
        cest: normalizeCest(finalCest),
        csosn: "500",
        method: "ai_smart_selection",
        description: finalDesc,
        reasoning: aiContent.reasoning,
      }
      saveCestCache(cacheKey, aiPayload)
      return NextResponse.json(aiPayload)
    } catch (aiError: any) {
      console.error("[CEST] Erro na IA (Groq):", aiError.message)

      // Fallback: retorna primeiro resultado se IA falhar
      const fallbackRow = candidates[0]
      return NextResponse.json({
        found: true,
        cest: normalizeCest(fallbackRow["CEST"] || fallbackRow["CEST."]),
        csosn: "500",
        method: "fallback_ai_error",
        description: fallbackRow["Descricao"] || fallbackRow["Descrição"],
        aiError: aiError.message,
      })
    }
  } catch (error: any) {
    console.error("[CEST] Erro crítico:", error)
    return NextResponse.json(
      {
        found: false,
        error: error.message,
      },
      { status: 500 },
    )
  }
}

export const POST = withCSRFProtection(handleSuggestCEST)
