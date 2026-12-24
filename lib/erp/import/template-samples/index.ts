import type { EntityType } from "../types"
import { DEFAULT_PRODUCT_SAMPLES, PRODUCT_SAMPLES_BY_SLUG } from "./products"
import { DEFAULT_SERVICE_SAMPLES, SERVICE_SAMPLES_BY_SLUG } from "./services"

export interface TemplateCategoryContext {
  /** Slug da categoria principal do negócio (ex.: "restaurantes-e-alimentacao"). */
  categorySlug?: string | null
  /** Slug da subcategoria do negócio (ex.: "pizzaria"). */
  subcategorySlug?: string | null
}

type SampleRow = Record<string, any>

/**
 * Slugs antigos/legados que ainda podem existir em bases não migradas.
 * Mapeados para os slugs atuais de `marketplace_partner_categories`.
 */
const CATEGORY_SLUG_ALIASES: Record<string, string> = {
  alimentacao: "restaurantes-e-alimentacao",
  varejo: "mercados-e-bebidas",
  servicos: "profissionais-e-prestadores",
  "beleza-e-estetica": "saloes-e-barbearias",
  saude: "saude-e-farmacias",
  automotivo: "automotivo-e-oficinas",
  "construcao-e-casa": "casa-e-construcao",
  "profissional-consultoria": "profissionais-e-prestadores",
  educacao: "profissionais-e-prestadores",
  outros: "outros-negocios",
  marmitas: "marmitaria",
  mercearia: "mercado",
  eletrica: "eletricista",
  hidraulica: "encanador",
  "aulas-particulares": "escola-cursos",
  treinamentos: "escola-cursos",
}

const SAMPLE_MAPS: Record<EntityType, Record<string, SampleRow[]>> = {
  products: PRODUCT_SAMPLES_BY_SLUG,
  services: SERVICE_SAMPLES_BY_SLUG,
  customers: {},
}

const DEFAULT_SAMPLES: Record<EntityType, SampleRow[]> = {
  products: DEFAULT_PRODUCT_SAMPLES,
  services: DEFAULT_SERVICE_SAMPLES,
  customers: [],
}

function normalizeSlug(value?: string | null): string | null {
  if (!value || typeof value !== "string") return null
  const slug = value.trim().toLowerCase()
  if (!slug) return null
  return CATEGORY_SLUG_ALIASES[slug] ?? slug
}

/**
 * Escolhe as linhas de exemplo do modelo de importação.
 *
 * Ordem de prioridade:
 * 1. Subcategoria do negócio (mais específica)
 * 2. Categoria principal do negócio
 * 3. Conjunto padrão (genérico, com vários itens)
 */
export function resolveTemplateSampleRows(
  entityType: EntityType,
  context?: TemplateCategoryContext | null,
): SampleRow[] {
  const map = SAMPLE_MAPS[entityType] || {}
  const candidates = [
    normalizeSlug(context?.subcategorySlug),
    normalizeSlug(context?.categorySlug),
  ]

  for (const slug of candidates) {
    if (!slug) continue
    const rows = map[slug]
    if (rows && rows.length > 0) return rows
  }

  return DEFAULT_SAMPLES[entityType] || []
}
