import { createCategorySlug } from "@/lib/utils/slugify"

/**
 * Slugs de categoria válidos no caminho /explorar/{cidade}/{categoria}.
 * Inclui as categorias de produtos, de serviços e de lojas (vitrines) — alinhadas
 * 1:1 com marketplace_product_categories, marketplace_service_categories e
 * marketplace_partner_categories.
 */
export const CATEGORY_SLUG_MAP: { [key: string]: string } = {
    // Produtos (10 principais + Outros)
    "alimentacao-e-bebidas": "Alimentação e Bebidas",
    "moda-e-acessorios": "Moda e Acessórios",
    "beleza-e-cuidados": "Beleza e Cuidados",
    "casa-e-decoracao": "Casa, Móveis e Decoração",
    "tecnologia-e-eletronicos": "Tecnologia e Eletrônicos",
    "automotivo": "Automotivo e Motos",
    "construcao-e-ferramentas": "Construção e Ferramentas",
    "saude-e-bem-estar": "Saúde e Bem-Estar",
    "pets": "Pets",
    "lazer-e-papelaria": "Esporte, Lazer e Papelaria",
    "servicos": "Serviços",
    "outros": "Outros",

    // Serviços (8 principais + Outros Serviços)
    "reformas-e-manutencao": "Reformas e Manutenção",
    "servicos-automotivos": "Automotivo e Mecânica",
    "beleza-e-estetica": "Beleza e Estética",
    "assistencia-tecnica": "Assistência Técnica",
    "servicos-de-saude": "Saúde e Bem-Estar",
    "servicos-pet": "Pets",
    "fretes-limpeza-e-eventos": "Fretes, Limpeza e Eventos",
    "aulas-e-consultorias": "Aulas e Consultorias",
    "outros-servicos": "Outros Serviços",

    // Lojas / Vitrines / Parceiros (10 principais + Outros Negócios)
    "restaurantes-e-alimentacao": "Restaurantes e Alimentação",
    "mercados-e-bebidas": "Mercados e Bebidas",
    "moda-e-beleza": "Moda, Calçados e Beleza",
    "casa-e-construcao": "Casa, Construção e Móveis",
    "tecnologia-e-assistencia": "Tecnologia e Assistência",
    "automotivo-e-oficinas": "Automotivo e Oficinas",
    "saloes-e-barbearias": "Salões, Barbearias e Estética",
    "saude-e-farmacias": "Saúde e Farmácias",
    "pet-shops-e-veterinarias": "Pet Shops e Veterinárias",
    "profissionais-e-prestadores": "Profissionais e Prestadores",
    "outros-negocios": "Outros Negócios",
}

export type CategoryImpliedType = "produtos" | "servicos" | "vitrines"

const PRODUCT_CATEGORY_SLUGS = [
    "alimentacao-e-bebidas",
    "moda-e-acessorios",
    "beleza-e-cuidados",
    "casa-e-decoracao",
    "tecnologia-e-eletronicos",
    "automotivo",
    "construcao-e-ferramentas",
    "saude-e-bem-estar",
    "pets",
    "lazer-e-papelaria",
    "servicos",
    "outros",
] as const

const SERVICE_CATEGORY_SLUGS = [
    "reformas-e-manutencao",
    "servicos-automotivos",
    "beleza-e-estetica",
    "assistencia-tecnica",
    "servicos-de-saude",
    "servicos-pet",
    "fretes-limpeza-e-eventos",
    "aulas-e-consultorias",
    "outros-servicos",
] as const

const PARTNER_CATEGORY_SLUGS = [
    "restaurantes-e-alimentacao",
    "mercados-e-bebidas",
    "moda-e-beleza",
    "casa-e-construcao",
    "tecnologia-e-assistencia",
    "automotivo-e-oficinas",
    "saloes-e-barbearias",
    "saude-e-farmacias",
    "pet-shops-e-veterinarias",
    "profissionais-e-prestadores",
    "outros-negocios",
] as const

export interface CategoryTypeEntry {
    slug: string
    name: string
    type: CategoryImpliedType
}

const CATEGORY_TYPE_ENTRIES: CategoryTypeEntry[] = [
    ...PRODUCT_CATEGORY_SLUGS.map((slug) => ({ slug, name: CATEGORY_SLUG_MAP[slug], type: "produtos" as const })),
    ...SERVICE_CATEGORY_SLUGS.map((slug) => ({ slug, name: CATEGORY_SLUG_MAP[slug], type: "servicos" as const })),
    ...PARTNER_CATEGORY_SLUGS.map((slug) => ({ slug, name: CATEGORY_SLUG_MAP[slug], type: "vitrines" as const })),
]

const CATEGORY_TYPE_ENTRY_BY_SLUG = new Map(CATEGORY_TYPE_ENTRIES.map((entry) => [entry.slug, entry]))

function normalizeCategoryLookup(value: string): string {
    return value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/&/g, "e")
        .replace(/[-_,]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
}

/** Categorias de "Outros" são o bucket genérico e precisam do parâmetro `type`. */
export function isAmbiguousOutrosCategorySlug(slug: string | null | undefined): boolean {
    if (!slug) return false
    const normalized = String(slug).toLowerCase().trim()
    return normalized === "outros" || normalized.startsWith("outros-")
}

export function isAmbiguousOutrosCategoryName(name: string | null | undefined): boolean {
    if (!name) return false
    const normalized = normalizeCategoryLookup(String(name))
    return normalized === "outros" || normalized.startsWith("outros ")
}

function normalizeTypeHint(typeHint?: string | null): CategoryImpliedType | null {
    if (!typeHint) return null
    const normalized = String(typeHint).toLowerCase()
    if (normalized === "produtos") return "produtos"
    if (normalized === "servicos") return "servicos"
    if (normalized === "vitrines" || normalized === "negocios") return "vitrines"
    return null
}

/**
 * Tipo implícito de uma categoria pelo slug canônico.
 * Retorna null para "Outros" (categoria genérica) e slugs desconhecidos.
 */
export function getCategoryImpliedTypeBySlug(slug: string | null | undefined): CategoryImpliedType | null {
    if (!slug) return null
    const normalized = String(slug).toLowerCase().trim()
    if (isAmbiguousOutrosCategorySlug(normalized)) return null
    return CATEGORY_TYPE_ENTRY_BY_SLUG.get(normalized)?.type || null
}

/**
 * Tipo implícito de uma categoria pelo nome.
 * Nomes repetidos entre tipos (ex.: "Pets") só resolvem com `preferredType`.
 */
export function getCategoryImpliedTypeByName(
    name: string | null | undefined,
    preferredType?: string | null
): CategoryImpliedType | null {
    if (!name) return null
    if (isAmbiguousOutrosCategoryName(name)) return null
    const normalizedName = normalizeCategoryLookup(String(name))
    const matches = CATEGORY_TYPE_ENTRIES.filter(
        (entry) => normalizeCategoryLookup(entry.name) === normalizedName
    )
    if (matches.length === 0) return null

    const preferred = normalizeTypeHint(preferredType)
    if (preferred && matches.some((entry) => entry.type === preferred)) return preferred

    const uniqueTypes = Array.from(new Set(matches.map((entry) => entry.type)))
    return uniqueTypes.length === 1 ? uniqueTypes[0] : null
}

/** Resolve o slug canônico de uma categoria pelo nome (com dica de tipo). */
export function findCategorySlugByName(name: string, preferredType?: string | null): string | null {
    const normalizedName = normalizeCategoryLookup(name)
    const preferred = normalizeTypeHint(preferredType)
    const matches = CATEGORY_TYPE_ENTRIES.filter(
        (entry) => normalizeCategoryLookup(entry.name) === normalizedName
    )
    if (matches.length === 0) return null
    if (preferred) {
        const preferredMatch = matches.find((entry) => entry.type === preferred)
        if (preferredMatch) return preferredMatch.slug
    }
    return matches[0]?.slug || null
}

/** Slug canônico de uma categoria pelo nome (evita divergência com o mapa de rotas). */
export function getCanonicalCategorySlug(
    categoryName: string,
    preferredType?: CategoryImpliedType | string | null
): string {
    return findCategorySlugByName(categoryName, preferredType) || createCategorySlug(categoryName)
}

/** Link canônico de categoria: só mantém `?type=` para categorias "Outros". */
export function buildExploreCategoryHref(
    citySlug: string,
    categoryName: string,
    type: CategoryImpliedType
): string {
    const categorySlug = getCanonicalCategorySlug(categoryName, type)
    const typeQuery = isAmbiguousOutrosCategorySlug(categorySlug) ? `?type=${type}` : ""
    return `/explorar/${citySlug}/${categorySlug}${typeQuery}`
}

/**
 * Redirecionamentos 301 de slugs antigos para os novos slugs canônicos,
 * preservando autoridade de URLs já indexadas no Google.
 */
export const LEGACY_CATEGORY_SLUG_REDIRECTS: Record<string, string> = {
    "alimentacao": "alimentacao-e-bebidas",
    "casa": "casa-e-decoracao",
    "tecnologia": "tecnologia-e-eletronicos",
    "saude": "saude-e-bem-estar",
    "fretes-e-profissionais": "fretes-limpeza-e-eventos",
    "profissionais": "aulas-e-consultorias",
    "varejo": "mercados-e-bebidas",
    "construcao-e-casa": "casa-e-construcao",
    "profissional-consultoria": "profissionais-e-prestadores",
    "educacao": "aulas-e-consultorias",
}

export const CATEGORY_GRADIENTS: Record<string, string> = {
    "alimentacao-e-bebidas": "from-[#d63031] to-[#e17055]",
    "moda-e-acessorios": "from-[#fe0979] to-[#ff6a00]",
    "beleza-e-cuidados": "from-[#f857a6] to-[#ff5858]",
    "casa-e-decoracao": "from-[#FF8008] to-[#FFC837]",
    "tecnologia-e-eletronicos": "from-[#00c6ff] to-[#0072ff]",
    "automotivo": "from-[#4facfe] to-[#00f2fe]",
    "construcao-e-ferramentas": "from-[#f7971e] to-[#ffd200]",
    "saude-e-bem-estar": "from-[#11998e] to-[#38ef7d]",
    "pets": "from-[#7F00FF] to-[#E100FF]",
    "lazer-e-papelaria": "from-[#667eea] to-[#764ba2]",
    "servicos": "from-[#636e72] to-[#8d99ae]",
    "outros": "from-[#b2bec3] to-[#636e72]",
}

export const FALLBACK_CATEGORIES = [
    { name: "Alimentação e Bebidas", slug: "alimentacao-e-bebidas", icon_url: "/images/categories/products/Alimentacao.png" },
    { name: "Moda e Acessórios", slug: "moda-e-acessorios", icon_url: "/images/categories/products/Moda-e-beleza.png" },
    { name: "Beleza e Cuidados", slug: "beleza-e-cuidados", icon_url: "/images/categories/services/Beleza-e-estetica.png" },
    { name: "Casa, Móveis e Decoração", slug: "casa-e-decoracao", icon_url: "/images/categories/products/Casa-e-utilidades.png" },
    { name: "Tecnologia e Eletrônicos", slug: "tecnologia-e-eletronicos", icon_url: "/images/categories/products/Tecnologia-e-eletronicos.png" },
    { name: "Automotivo e Motos", slug: "automotivo", icon_url: "/images/categories/products/Auto-e-moto.png" },
    { name: "Construção e Ferramentas", slug: "construcao-e-ferramentas", icon_url: "/images/categories/products/Construcao-e-ferramentas.png" },
    { name: "Saúde e Bem-Estar", slug: "saude-e-bem-estar", icon_url: "/images/categories/products/Saude-e-bem-estar.png" },
    { name: "Pets", slug: "pets", icon_url: "/images/categories/products/Pets.png" },
    { name: "Esporte, Lazer e Papelaria", slug: "lazer-e-papelaria", icon_url: "/images/categories/products/Infantil-e-brinquedos.png" },
    { name: "Outros", slug: "outros", icon_url: "/images/categories/Outros.png" },
]

export const FALLBACK_SERVICE_CATEGORIES = [
    { name: "Reformas e Manutenção", slug: "reformas-e-manutencao", icon_url: "/images/categories/services/Servicos-gerais.png" },
    { name: "Automotivo e Mecânica", slug: "servicos-automotivos", icon_url: "/images/categories/services/Automotivo.png" },
    { name: "Beleza e Estética", slug: "beleza-e-estetica", icon_url: "/images/categories/services/Beleza-e-estetica.png" },
    { name: "Assistência Técnica", slug: "assistencia-tecnica", icon_url: "/images/categories/services/Assitencia-tecnica.png" },
    { name: "Saúde e Bem-Estar", slug: "servicos-de-saude", icon_url: "/images/categories/products/Saude-e-bem-estar.png" },
    { name: "Pets", slug: "servicos-pet", icon_url: "/images/categories/products/Pets.png" },
    { name: "Fretes, Limpeza e Eventos", slug: "fretes-limpeza-e-eventos", icon_url: "/images/categories/services/Eventos-e-festas.png" },
    { name: "Aulas e Consultorias", slug: "aulas-e-consultorias", icon_url: "/images/categories/services/Aulas-e-treinamentos.png" },
    { name: "Outros Serviços", slug: "outros-servicos", icon_url: "/images/categories/Outros.png" },
]

export const FALLBACK_PARTNER_CATEGORIES = [
    { name: "Restaurantes e Alimentação", slug: "restaurantes-e-alimentacao", icon_url: "/images/categories/products/Alimentacao.png" },
    { name: "Mercados e Bebidas", slug: "mercados-e-bebidas", icon_url: "/images/categories/Produtos.png" },
    { name: "Moda, Calçados e Beleza", slug: "moda-e-beleza", icon_url: "/images/categories/products/Moda-e-beleza.png" },
    { name: "Casa, Construção e Móveis", slug: "casa-e-construcao", icon_url: "/images/categories/products/Casa-e-utilidades.png" },
    { name: "Tecnologia e Assistência", slug: "tecnologia-e-assistencia", icon_url: "/images/categories/products/Tecnologia-e-eletronicos.png" },
    { name: "Automotivo e Oficinas", slug: "automotivo-e-oficinas", icon_url: "/images/categories/services/Automotivo.png" },
    { name: "Salões, Barbearias e Estética", slug: "saloes-e-barbearias", icon_url: "/images/categories/services/Beleza-e-estetica.png" },
    { name: "Saúde e Farmácias", slug: "saude-e-farmacias", icon_url: "/images/categories/products/Saude-e-bem-estar.png" },
    { name: "Pet Shops e Veterinárias", slug: "pet-shops-e-veterinarias", icon_url: "/images/categories/products/Pets.png" },
    { name: "Profissionais e Prestadores", slug: "profissionais-e-prestadores", icon_url: "/images/categories/services/Servicos-gerais.png" },
]

export const COMMON_CITY_ACCENTS: Record<string, string> = {
    "sao-paulo": "São Paulo",
    "cambe": "Cambé",
    "brasilia": "Brasília",
    "goiania": "Goiânia",
    "florianopolis": "Florianópolis",
    "belem": "Belém",
    "sao-luis": "São Luís",
    "maceio": "Maceió",
    "cuiaba": "Cuiabá",
    "macapa": "Macapá",
    "vitoria": "Vitória",
    "ribeirao-preto": "Ribeirão Preto",
    "sao-jose-dos-campos": "São José dos Campos",
    "sao-bernardo-do-campo": "São Bernardo do Campo",
    "sao-caetano-do-sul": "São Caetano do Sul",
    "sao-jose-do-rio-preto": "São José do Rio Preto",
    "sao-goncalo": "São Gonçalo",
    "sao-joao-de-meriti": "São João de Meriti",
    "sao-jose": "São José",
    "petropolis": "Petrópolis",
    "teresopolis": "Teresópolis",
    "sao-carlos": "São Carlos",
    "chapeco": "Chapecó",
    "marilia": "Marília",
    "paranagua": "Paranaguá",
    "cacador": "Caçador",
    "criciuma": "Criciúma",
    "tubarao": "Tubarão",
    "blumenau": "Blumenau",
    "joinville": "Joinville",
    "itajai": "Itajaí",
    "balneario-camboriu": "Balneário Camboriú",
    "sao-francisco-do-sul": "São Francisco do Sul",
    "sao-joaquim": "São João",
    "caxias-do-sul": "Caxias do Sul",
    "maringa": "Maringá",
    "cascavel": "Cascavel",
    "ponta-grossa": "Ponta Grossa",
    "foz-do-iguacu": "Foz do Iguaçu",
    "guarapuava": "Guarapuava",
    "paranavai": "Paranavaí",
    "apucarana": "Apucarana",
    "arapongas": "Arapongas",
    "umuarama": "Umuarama",
    "toledo": "Toledo",
    "campo-mourao": "Campo Mourão",
    "patos-de-minas": "Patos de Minas",
    "pocos-de-caldas": "Poços de Caldas",
    "juiz-de-fora": "Juiz de Fora",
    "governador-valadares": "Governador Valadares",
    "teofilo-otoni": "Teófilo Otoni",
    "sao-joao-del-rei": "São João del-Rei",
    "sao-lourenco": "São Lourenço",
    "sao-sebastiao": "São Sebastião",
    "ilhabela": "Ilhabela",
    "ubatuba": "Ubatuba",
    "guaruja": "Guarujá",
    "aracaju": "Aracaju",
    "joao-pessoa": "João Pessoa",
}

export const ESTADO_MAP: Record<string, string> = {
    ac: "Acre", al: "Alagoas", ap: "Amapá", am: "Amazonas",
    ba: "Bahia", ce: "Ceará", df: "Distrito Federal",
    es: "Espírito Santo", go: "Goiás", ma: "Maranhão",
    mt: "Mato Grosso", ms: "Mato Grosso do Sul", mg: "Minas Gerais",
    pa: "Pará", pb: "Paraíba", pr: "Paraná", pe: "Pernambuco",
    pi: "Piauí", rj: "Rio de Janeiro", rn: "Rio Grande do Norte",
    rs: "Rio Grande do Sul", ro: "Rondônia", rr: "Roraima",
    sc: "Santa Catarina", sp: "São Paulo", se: "Sergipe", to: "Tocantins",
}

export type SortOption =
    | "relevancia"
    | "preco_menor"
    | "preco_maior"
    | "recentes"
    | "avaliacao"
    | "distancia"
