import { createHash } from "crypto"
import type { SupabaseClient } from "@supabase/supabase-js"
import { captureError } from "@/lib/monitoring/sentry"
import { redis } from "@/lib/redis"
import { CircuitOpenError, withCircuitBreaker } from "@/lib/resilience/circuit-breaker"
import { hasSuperFreteAccess } from "@/lib/services/addon.service"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import {
  SERVICE_LABELS,
  type SuperFreteServiceId,
} from "@/lib/services/shipping/superfrete"
import {
  findSuperFreteIntegration,
  buildSuperFreteClient,
  buildSuperFreteVolumes,
  type ShippingItemLogistics,
} from "@/lib/services/shipping/superfrete-integration"
import {
  isMelhorEnvioEnabled,
  MELHOR_ENVIO_DEFAULT_SERVICES,
  MELHOR_ENVIO_SERVICE_LABELS,
} from "@/lib/services/shipping/melhorenvio"
import {
  MELHOR_ENVIO_PROVIDER,
  findMelhorEnvioIntegration,
  getValidMelhorEnvioClient,
} from "@/lib/services/shipping/melhorenvio-integration"
import {
  applyCarrierFreeShippingToOptions,
  evaluateCarrierFreeShipping,
  isCarrierStateAllowed,
  normalizeStateList,
  resolveStateFromCep,
  type BrazilianStateUf,
  type CarrierFreeShippingRule,
} from "@/lib/services/shipping/carrier-free-shipping"
import { carrierFreeShippingRules as carrierFreeShippingRulesCache } from "@/lib/delivery/order-cache"

export { extractPostalCodeFromAddress } from "@/lib/services/shipping/postal-code"

export interface CarrierQuoteItemInput {
  productId?: string | null
  quantity?: number
  weight_gross?: number | null
  weight_net?: number | null
  width?: number | null
  height?: number | null
  length?: number | null
  packaging_type?: string | null
  preparation_days?: number | null
}

export type ShippingProviderSlug = "superfrete" | "melhor_envio"

export interface CarrierFreightOption {
  serviceId: number
  serviceName: string
  price: number
  originalPrice?: number
  isFreeShipping?: boolean
  freeShippingRuleId?: string | null
  deliveryMinDays: number | null
  deliveryMaxDays: number | null
  companyName: string | null
  providerSlug?: ShippingProviderSlug
}

function normalizeCarrierToken(value: string | null | undefined): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

/**
 * Gera uma chave canônica para deduplicar o mesmo serviço de transportadora
 * retornado por provedores diferentes (ex.: Correios PAC na SuperFrete vs
 * Correios PAC no Melhor Envio), mantendo sempre a menor tarifa no checkout.
 */
export function buildCarrierOptionDedupeKey(option: CarrierFreightOption): string {
  const company = normalizeCarrierToken(option.companyName)
  const service = normalizeCarrierToken(option.serviceName)

  if (company.includes("correios") || service === "pac" || service === "sedex" || service.includes("mini envios")) {
    if (service.includes("mini")) return "correios:mini_envios"
    if (service.includes("sedex")) return "correios:sedex"
    if (service.includes("pac")) return "correios:pac"
  }

  if (company.includes("jadlog") || service.includes("jadlog")) {
    if (service.includes("com")) return "jadlog:com"
    if (service.includes("package") || service === "jadlog") return "jadlog:package"
  }

  if (company.includes("loggi") || service.includes("loggi")) {
    if (service.includes("coleta")) return "loggi:coleta"
    if (service.includes("express")) return "loggi:express"
    if (service.includes("ponto") || service === "loggi") return "loggi:ponto"
  }

  if (company.includes("j t") || company.includes("jt") || service.includes("j t") || service.includes("jt")) {
    return "jt:express"
  }

  return `${company || "carrier"}:${service || option.serviceId}`
}

export function deduplicateCarrierOptions(options: CarrierFreightOption[]): CarrierFreightOption[] {
  const bestByKey = new Map<string, CarrierFreightOption>()

  for (const option of options) {
    if (!option || !Number.isFinite(option.price) || option.serviceId <= 0) continue
    const key = buildCarrierOptionDedupeKey(option)
    const existing = bestByKey.get(key)
    if (!existing) {
      bestByKey.set(key, option)
      continue
    }

    const existingMax = existing.deliveryMaxDays ?? Number.MAX_SAFE_INTEGER
    const nextMax = option.deliveryMaxDays ?? Number.MAX_SAFE_INTEGER
    const existingMin = existing.deliveryMinDays ?? Number.MAX_SAFE_INTEGER
    const nextMin = option.deliveryMinDays ?? Number.MAX_SAFE_INTEGER

    const isCheaper = option.price < existing.price
    const isSamePriceFaster =
      option.price === existing.price &&
      (nextMax < existingMax || (nextMax === existingMax && nextMin < existingMin))

    if (isCheaper || isSamePriceFaster) {
      bestByKey.set(key, option)
    }
  }

  return Array.from(bestByKey.values()).sort((a, b) => a.price - b.price)
}

export type CarrierUnavailableReason =
  | "plan"
  | "not_connected"
  | "origin_missing"
  | "invalid_destination"
  | "state_not_allowed"
  | "no_options"
  | "quote_failed"

export type CarrierQuoteResult =
  | {
      available: true
      options: CarrierFreightOption[]
      fromPostalCode: string
      destinationState?: BrazilianStateUf | null
      freeShippingThreshold?: number | null
    }
  | { available: false; reason: CarrierUnavailableReason }

export function carrierReasonMessage(reason: CarrierUnavailableReason): string {
  switch (reason) {
    case "plan":
      return "Entrega nacional exige o plano Escalar, o Pacote Venda Online ou o aplicativo Frete Nacional."
    case "origin_missing":
      return "Frete indisponível: cadastre o CEP de origem nas configurações da transportadora."
    case "invalid_destination":
      return "Informe um endereço com CEP válido para calcular o frete."
    case "state_not_allowed":
      return "A loja não realiza entregas por transportadora para este estado."
    case "no_options":
      return "Nenhuma transportadora disponível para este endereço."
    case "quote_failed":
      return "Não foi possível calcular o frete agora. Tente novamente."
    case "not_connected":
    default:
      return "Frete indisponível."
  }
}

// Cotação SuperFrete: cache em memória curto (3min) + Redis compartilhado (15min)
// por parceiro + CEPs + serviços + pacote + opções torna instantâneas as repetições
// (Produto → Sacola → Checkout → ERP, troca de modalidade, recálculo de totais).
// Se a API falhar depois, servimos o último resultado de até 15min.
const CARRIER_QUOTE_TTL_MS = 3 * 60 * 1000
const CARRIER_QUOTE_STALE_MS = 15 * 60 * 1000
const CARRIER_QUOTE_REDIS_TTL_SECONDS = 15 * 60
const CARRIER_QUOTE_CACHE_MAX = 200
const carrierQuoteCache = new Map<string, { at: number; result: CarrierQuoteResult }>()
const carrierQuoteInflight = new Map<string, Promise<CarrierQuoteResult>>()

function isRedisAvailable(): boolean {
  return Boolean(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL)
}

function buildRedisQuoteKey(cacheKey: string): string {
  const digest = createHash("sha256").update(cacheKey).digest("hex").slice(0, 24)
  return `carrier:quote:v2:${digest}`
}

async function readCarrierQuoteFromRedis(cacheKey: string): Promise<CarrierQuoteResult | null> {
  if (!isRedisAvailable()) return null
  try {
    const cached = await redis.get<CarrierQuoteResult>(buildRedisQuoteKey(cacheKey))
    if (cached && typeof cached === "object" && "available" in cached) {
      return cached
    }
  } catch {
    // Fallback silencioso: Redis nunca pode derrubar a cotação de frete
  }
  return null
}

function writeCarrierQuoteToRedis(cacheKey: string, result: CarrierQuoteResult): void {
  if (!isRedisAvailable()) return
  const cacheable = result.available === true || result.reason === "no_options"
  if (!cacheable) return
  void redis
    .set(buildRedisQuoteKey(cacheKey), result, { ex: CARRIER_QUOTE_REDIS_TTL_SECONDS })
    .catch(() => {})
}

export function clearCarrierQuoteCache(partnerId?: string): void {
  if (partnerId) {
    for (const key of carrierFastCache.keys()) {
      if (key.startsWith(`${partnerId}|`)) carrierFastCache.delete(key)
    }
    for (const key of carrierQuoteCache.keys()) {
      if (key.startsWith(`${partnerId}|`)) carrierQuoteCache.delete(key)
    }
  } else {
    carrierFastCache.clear()
    carrierQuoteCache.clear()
  }
}

function pruneCarrierQuoteCache(now: number): void {
  for (const [key, entry] of carrierQuoteCache) {
    if (now - entry.at > CARRIER_QUOTE_STALE_MS) carrierQuoteCache.delete(key)
  }
  while (carrierQuoteCache.size > CARRIER_QUOTE_CACHE_MAX) {
    const oldest = carrierQuoteCache.keys().next().value
    if (oldest === undefined) break
    carrierQuoteCache.delete(oldest)
  }
}

// Fast-path cache keyed only by partner + destination CEP. The detailed cache
// (carrierQuoteCache) is only checked after loading plan + integration + config
// (2+ queries). This responds repeated quotes from PDV, cart and checkout with
// zero queries while the merchant's SuperFrete config stays the same.
const carrierFastCache = new Map<string, { at: number; result: CarrierQuoteResult }>()
const carrierFastInflight = new Map<string, Promise<CarrierQuoteResult>>()

function pruneCarrierFastCache(now: number): void {
  for (const [key, entry] of carrierFastCache) {
    if (now - entry.at > CARRIER_QUOTE_STALE_MS) carrierFastCache.delete(key)
  }
  while (carrierFastCache.size > CARRIER_QUOTE_CACHE_MAX) {
    const oldest = carrierFastCache.keys().next().value
    if (oldest === undefined) break
    carrierFastCache.delete(oldest)
  }
}

function storeCarrierFastResult(key: string, result: CarrierQuoteResult): void {
  // Only cache useful, CEP-stable outcomes. Config-related unavailability
  // (plan/connection/origin) may change at any time, so those are not cached.
  const cacheable = result.available === true || result.reason === "no_options"
  if (!cacheable) return
  pruneCarrierFastCache(Date.now())
  carrierFastCache.delete(key)
  carrierFastCache.set(key, { at: Date.now(), result })
}

interface ActiveCarrierProviderContext {
  providerSlug: ShippingProviderSlug
  config: Record<string, any>
  fromPostalCode: string
  superfreteClient?: NonNullable<ReturnType<typeof buildSuperFreteClient>>
  melhorEnvioClient?: NonNullable<Awaited<ReturnType<typeof getValidMelhorEnvioClient>>>
}

// Cache curto dos estados atendidos pela transportadora por parceiro/loja.
// Invalidado explicitamente ao salvar a configuração ou alterar a integração.
const carrierAllowedStatesCache = new Map<string, { at: number; states: BrazilianStateUf[] | null }>()
const CARRIER_ALLOWED_STATES_TTL_MS = 60_000

export function invalidateCarrierAllowedStatesCache(partnerId?: string): void {
  if (!partnerId) {
    carrierAllowedStatesCache.clear()
    return
  }
  for (const key of carrierAllowedStatesCache.keys()) {
    if (key.startsWith(`${partnerId}|`)) carrierAllowedStatesCache.delete(key)
  }
}

async function loadCarrierAllowedStates(
  supabase: SupabaseClient,
  partnerId: string,
  storeId?: string | null,
): Promise<BrazilianStateUf[] | null> {
  const key = `${partnerId}|${storeId || ""}`
  const cached = carrierAllowedStatesCache.get(key)
  if (cached && Date.now() - cached.at <= CARRIER_ALLOWED_STATES_TTL_MS) {
    return cached.states
  }

  try {
    const { data: rows } = await supabase
      .from("delivery_settings")
      .select("store_id, carrier_allowed_states, updated_at")
      .eq("partner_id", partnerId)
      .order("updated_at", { ascending: false })

    let selected: any = null
    if (Array.isArray(rows) && rows.length > 0) {
      if (storeId) {
        selected = rows.find((r: any) => r.store_id === storeId) || null
      }
      if (!selected) {
        const storeSpecific = rows.filter((r: any) => r.store_id && r.store_id !== storeId)
        if (storeSpecific.length === 1 && !rows.some((r: any) => !r.store_id)) {
          selected = storeSpecific[0]
        } else if (storeSpecific.length > 1) {
          const { data: stores } = await supabase
            .from("stores")
            .select("id")
            .eq("partner_id", partnerId)
            .order("is_headquarters", { ascending: false })
            .order("created_at", { ascending: true })
            .limit(1)
          const hqId = stores?.[0]?.id || null
          selected = (hqId && storeSpecific.find((r: any) => r.store_id === hqId)) || null
        }
      }
      if (!selected) selected = rows.find((r: any) => r.store_id == null) || rows[0]
    }

    const raw = selected?.carrier_allowed_states
    const states = Array.isArray(raw) && raw.length > 0 ? normalizeStateList(raw) : null
    const normalized = states && states.length > 0 ? states : null
    carrierAllowedStatesCache.set(key, { at: Date.now(), states: normalized })
    return normalized
  } catch {
    return null
  }
}

export async function getCarrierStateEligibility(
  supabase: SupabaseClient,
  input: {
    partnerId: string
    storeId?: string | null
    toPostalCode?: string | null
    destinationState?: string | null
  },
): Promise<{
  allowed: boolean
  destinationState: BrazilianStateUf | null
  allowedStates: BrazilianStateUf[] | null
}> {
  const explicit = String(input.destinationState || "").trim().toUpperCase()
  const destinationState = resolveStateFromCep(input.toPostalCode) || (
    explicit.length === 2 ? (explicit as BrazilianStateUf) : null
  )
  const allowedStates = await loadCarrierAllowedStates(supabase, input.partnerId, input.storeId)
  return {
    allowed: isCarrierStateAllowed(allowedStates, destinationState),
    destinationState,
    allowedStates,
  }
}

async function resolveStoreFallbackPostalCode(
  supabase: SupabaseClient,
  partnerId: string,
): Promise<string> {
  const { data: store } = await supabase
    .from("stores")
    .select("id")
    .eq("partner_id", partnerId)
    .order("is_headquarters", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!store?.id) return ""

  const { data: storeAddr } = await supabase
    .from("addresses")
    .select("zip_code")
    .eq("store_id", store.id)
    .maybeSingle()

  return String(storeAddr?.zip_code || "").replace(/\D/g, "")
}

async function loadCarrierContext(
  supabase: SupabaseClient,
  partnerId: string,
  toPostalCode: string,
): Promise<
  | {
      ok: true
      providers: ActiveCarrierProviderContext[]
      fromPostalCode: string
    }
  | { ok: false; reason: CarrierUnavailableReason }
> {
  if (!/^\d{8}$/.test(toPostalCode)) {
    return { ok: false, reason: "invalid_destination" }
  }

  const meEnabled = isMelhorEnvioEnabled()
  const [plan, sfIntegration, meIntegration] = await Promise.all([
    getPartnerPlan(partnerId),
    findSuperFreteIntegration(supabase, partnerId),
    meEnabled ? findMelhorEnvioIntegration(supabase, partnerId) : Promise.resolve(null),
  ])

  const carrierAllowed = await hasSuperFreteAccess(partnerId, plan?.slug || "free")
  if (!carrierAllowed) {
    return { ok: false, reason: "plan" }
  }

  const sfConnected = Boolean(
    sfIntegration && sfIntegration.status === "connected" && sfIntegration.access_token_encrypted,
  )
  const meConnected = Boolean(
    meIntegration && meIntegration.status === "connected" && meIntegration.access_token_encrypted,
  )

  if (!sfConnected && !meConnected) {
    return { ok: false, reason: "not_connected" }
  }

  const sfConfig = (sfIntegration?.config as Record<string, any>) || {}
  const meConfig = (meIntegration?.config as Record<string, any>) || {}

  const sfCep = sfConnected ? String(sfConfig.originCep || "").replace(/\D/g, "") : ""
  const meCep = meConnected ? String(meConfig.originCep || "").replace(/\D/g, "") : ""
  const needsFallbackCep = (sfConnected && sfCep.length !== 8) || (meConnected && meCep.length !== 8)

  const [fallbackCep, meClient] = await Promise.all([
    needsFallbackCep ? resolveStoreFallbackPostalCode(supabase, partnerId) : Promise.resolve(""),
    meConnected
      ? getValidMelhorEnvioClient(supabase, partnerId, meIntegration).catch((err) => {
          console.warn("[carrier-quote] Melhor Envio client init failed:", err)
          return null
        })
      : Promise.resolve(null),
  ])

  const providers: ActiveCarrierProviderContext[] = []

  if (sfConnected && sfIntegration) {
    const sfClient = buildSuperFreteClient(sfIntegration)
    const fromCep = sfCep.length === 8 ? sfCep : fallbackCep
    if (sfClient && fromCep.length === 8) {
      providers.push({
        providerSlug: "superfrete",
        config: sfConfig,
        fromPostalCode: fromCep,
        superfreteClient: sfClient,
      })
    }
  }

  if (meConnected && meClient) {
    const fromCep = meCep.length === 8 ? meCep : fallbackCep
    if (fromCep.length === 8) {
      providers.push({
        providerSlug: MELHOR_ENVIO_PROVIDER,
        config: meConfig,
        fromPostalCode: fromCep,
        melhorEnvioClient: meClient,
      })
    }
  }

  if (providers.length === 0) {
    if ((sfConnected || meConnected) && fallbackCep.length !== 8 && sfCep.length !== 8 && meCep.length !== 8) {
      return { ok: false, reason: "origin_missing" }
    }
    return { ok: false, reason: "not_connected" }
  }

  return { ok: true, providers, fromPostalCode: providers[0].fromPostalCode }
}

async function loadCarrierFreeShippingRules(
  supabase: SupabaseClient,
  partnerId: string,
  storeId?: string | null,
): Promise<CarrierFreeShippingRule[]> {
  const key = `${partnerId}|${storeId || ""}`
  const cached = carrierFreeShippingRulesCache.get(key, Date.now())
  if (cached) return cached

  try {
    let query = supabase
      .from("carrier_free_shipping_rules")
      .select("id, store_id, min_order_value, all_states, states, applies_to, is_active")
      .eq("partner_id", partnerId)
      .eq("is_active", true)

    if (storeId) {
      query = query.or(`store_id.eq.${storeId},store_id.is.null`)
    }

    const { data, error } = await query.order("min_order_value", { ascending: true })
    if (error || !Array.isArray(data)) {
      return []
    }

    const mapped: CarrierFreeShippingRule[] = data.map((row: any) => ({
      id: String(row.id),
      storeId: row.store_id || null,
      minOrderValue: Math.max(0, Number(row.min_order_value || 0)),
      allStates: Boolean(row.all_states),
      states: normalizeStateList(row.states),
      appliesTo: row.applies_to === "all" ? "all" : "cheapest",
      isActive: Boolean(row.is_active ?? true),
    }))
    carrierFreeShippingRulesCache.set(key, mapped)
    return mapped
  } catch {
    return []
  }
}

async function applyFreeShippingToResult(
  supabase: SupabaseClient,
  result: CarrierQuoteResult,
  input: {
    partnerId: string
    storeId?: string | null
    toPostalCode: string
    orderSubtotal?: number | null
    preloadedRules?: Promise<CarrierFreeShippingRule[]>
  },
): Promise<CarrierQuoteResult> {
  if (!result.available) return result

  const rules = input.preloadedRules
    ? await input.preloadedRules
    : await loadCarrierFreeShippingRules(supabase, input.partnerId, input.storeId)
  const evaluation = evaluateCarrierFreeShipping({
    destinationCep: input.toPostalCode,
    orderSubtotal: input.orderSubtotal,
    rules,
  })

  const options = applyCarrierFreeShippingToOptions(result.options, evaluation)
  return {
    available: true,
    options,
    fromPostalCode: result.fromPostalCode,
    destinationState: evaluation.destinationState,
    freeShippingThreshold: evaluation.applicableThreshold,
  }
}

export async function quoteCarrierFreightOptions(
  supabase: SupabaseClient,
  input: {
    partnerId: string
    storeId?: string | null
    toPostalCode: string
    items?: CarrierQuoteItemInput[]
    orderSubtotal?: number | null
    /** false = não bloqueia por estado (usado no ERP, que apenas avisa). */
    enforceStateRestriction?: boolean
  },
): Promise<CarrierQuoteResult> {
  const toPostalCode = String(input.toPostalCode || "").replace(/\D/g, "")
  if (!/^\d{8}$/.test(toPostalCode)) {
    return { available: false, reason: "invalid_destination" }
  }

  // Inicia regras de frete grátis e elegibilidade de estado em paralelo desde o início
  // para eliminar roundtrips sequenciais ao DB antes e depois da cotação.
  const freeShippingRulesPromise = loadCarrierFreeShippingRules(
    supabase,
    input.partnerId,
    input.storeId,
  )
  const eligibilityPromise =
    input.enforceStateRestriction !== false
      ? getCarrierStateEligibility(supabase, {
          partnerId: input.partnerId,
          storeId: input.storeId,
          toPostalCode,
        })
      : null

  const itemsKey = input.items && input.items.length > 0
    ? input.items.map((i) => `${i.productId || ""}:${i.quantity || 1}`).sort().join(",")
    : ""
  const fastKey = `${input.partnerId}|${toPostalCode}|${itemsKey}`
  const fastNow = Date.now()
  const fastCached = carrierFastCache.get(fastKey)
  if (fastCached && fastNow - fastCached.at <= CARRIER_QUOTE_TTL_MS) {
    if (eligibilityPromise) {
      const eligibility = await eligibilityPromise
      if (!eligibility.allowed) {
        return { available: false, reason: "state_not_allowed" }
      }
    }
    return applyFreeShippingToResult(supabase, fastCached.result, {
      partnerId: input.partnerId,
      storeId: input.storeId,
      toPostalCode,
      orderSubtotal: input.orderSubtotal,
      preloadedRules: freeShippingRulesPromise,
    })
  }
  const fastInflight = carrierFastInflight.get(fastKey)
  if (fastInflight) {
    const [eligibility, raw] = await Promise.all([
      eligibilityPromise ?? Promise.resolve(null),
      fastInflight,
    ])
    if (eligibility && !eligibility.allowed) {
      return { available: false, reason: "state_not_allowed" }
    }
    return applyFreeShippingToResult(supabase, raw, {
      partnerId: input.partnerId,
      storeId: input.storeId,
      toPostalCode,
      orderSubtotal: input.orderSubtotal,
      preloadedRules: freeShippingRulesPromise,
    })
  }

  const run = (async (): Promise<CarrierQuoteResult> => {
    const missingProductIds =
      input.items && input.items.length > 0
        ? input.items
            .filter((i) => i.productId && i.weight_gross == null && i.width == null)
            .map((i) => i.productId!)
        : []

    // Paraleliza elegibilidade de estado + contexto do parceiro (plano + integração + CEP origem)
    // + dimensões em product_logistics para economizar 2 roundtrips sequenciais ao DB.
    const [eligibility, ctx, dbLogisticsResult] = await Promise.all([
      eligibilityPromise ?? Promise.resolve(null),
      loadCarrierContext(supabase, input.partnerId, toPostalCode),
      missingProductIds.length > 0
        ? supabase
            .from("product_logistics")
            .select("product_id, weight_gross, weight_net, width, height, length, packaging_type, preparation_days")
            .in("product_id", missingProductIds)
        : Promise.resolve({ data: null as any[] | null }),
    ])
    if (eligibility && !eligibility.allowed) {
      return { available: false, reason: "state_not_allowed" }
    }
    if (!ctx.ok) return { available: false, reason: ctx.reason }

    const { providers, fromPostalCode } = ctx

    // Resolve dimensões e peso da tabela product_logistics se houver itens
    let resolvedItems: ShippingItemLogistics[] | undefined = undefined
    if (input.items && input.items.length > 0) {
      const dbMap = new Map<string, any>()
      if (dbLogisticsResult?.data) {
        for (const row of dbLogisticsResult.data) {
          dbMap.set(row.product_id, row)
        }
      }

      resolvedItems = input.items.map((i) => {
        const dbRow = i.productId ? dbMap.get(i.productId) : undefined
        return {
          quantity: Math.max(1, Number(i.quantity || 1)),
          weight_gross: i.weight_gross != null ? Number(i.weight_gross) : (dbRow?.weight_gross != null ? Number(dbRow.weight_gross) : null),
          weight_net: i.weight_net != null ? Number(i.weight_net) : (dbRow?.weight_net != null ? Number(dbRow.weight_net) : null),
          width: i.width != null ? Number(i.width) : (dbRow?.width != null ? Number(dbRow.width) : null),
          height: i.height != null ? Number(i.height) : (dbRow?.height != null ? Number(dbRow.height) : null),
          length: i.length != null ? Number(i.length) : (dbRow?.length != null ? Number(dbRow.length) : null),
          packaging_type: i.packaging_type || dbRow?.packaging_type || null,
          preparation_days: i.preparation_days != null ? Number(i.preparation_days) : (dbRow?.preparation_days != null ? Number(dbRow.preparation_days) : null),
        }
      })
    }

    const providerRequests = providers.map((provider) => {
      const volumes = buildSuperFreteVolumes(provider.config, resolvedItems)
      const services =
        provider.providerSlug === MELHOR_ENVIO_PROVIDER
          ? Array.isArray(provider.config.services) && provider.config.services.length > 0
            ? provider.config.services.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
            : MELHOR_ENVIO_DEFAULT_SERVICES
          : Array.isArray(provider.config.services) && provider.config.services.length > 0
            ? (provider.config.services as SuperFreteServiceId[])
            : ([1, 2] as SuperFreteServiceId[])

      return {
        provider,
        volumes,
        requestParams: {
          fromPostalCode: provider.fromPostalCode,
          toPostalCode,
          services,
          package: {
            height: volumes.height,
            width: volumes.width,
            length: volumes.length,
            weight: volumes.weight,
          },
          options: {
            own_hand: Boolean(provider.config.ownHand),
            receipt: Boolean(provider.config.receipt),
            insurance_value: Number(provider.config.insuranceValue || 0),
            use_insurance_value: Number(provider.config.insuranceValue || 0) > 0,
          },
        },
      }
    })

    const cacheSignature = providerRequests.map((p) => ({
      provider: p.provider.providerSlug,
      ...p.requestParams,
    }))
    const cacheKey = `${input.partnerId}|${JSON.stringify(cacheSignature)}`
    const now = Date.now()
    const cached = carrierQuoteCache.get(cacheKey)
    if (cached && now - cached.at <= CARRIER_QUOTE_TTL_MS) {
      return cached.result
    }

    const inflight = carrierQuoteInflight.get(cacheKey)
    if (inflight) return inflight

    const pending = (async (): Promise<CarrierQuoteResult> => {
      try {
        const redisCached = await readCarrierQuoteFromRedis(cacheKey)
        if (redisCached) {
          pruneCarrierQuoteCache(Date.now())
          carrierQuoteCache.delete(cacheKey)
          carrierQuoteCache.set(cacheKey, { at: Date.now(), result: redisCached })
          storeCarrierFastResult(fastKey, redisCached)
          return redisCached
        }

        const shouldTripBreaker = (err: any) => {
          const status = Number(err?.status)
          return !Number.isFinite(status) || status === 429 || status >= 500
        }

        const settled = await Promise.allSettled(
          providerRequests.map(async ({ provider, volumes, requestParams }) => {
            const prepDays = volumes.preparationDays || 0

            if (provider.providerSlug === MELHOR_ENVIO_PROVIDER && provider.melhorEnvioClient) {
              const meClient = provider.melhorEnvioClient
              const quotes = await withCircuitBreaker(
                "melhorenvio:calculator",
                () =>
                  meClient.calculateFreight({
                    fromPostalCode: requestParams.fromPostalCode,
                    toPostalCode: requestParams.toPostalCode,
                    services: requestParams.services as number[],
                    package: requestParams.package,
                    options: {
                      own_hand: requestParams.options.own_hand,
                      receipt: requestParams.options.receipt,
                      insurance_value: requestParams.options.insurance_value,
                    },
                  }),
                {
                  failureThreshold: 5,
                  openDurationMs: 30_000,
                  shouldTrip: shouldTripBreaker,
                },
              )

              return (Array.isArray(quotes) ? quotes : [])
                .filter((q: any) => q && !q.error && Number.isFinite(Number(q.custom_price ?? q.price)))
                .map((q: any): CarrierFreightOption => {
                  const rawPrice = Number(q.custom_price ?? q.price)
                  const range = q.custom_delivery_range ?? q.delivery_range
                  const baseTime = q.custom_delivery_time ?? q.delivery_time ?? null
                  const minDays = range?.min ?? baseTime ?? null
                  const maxDays = range?.max ?? baseTime ?? null
                  return {
                    serviceId: Number(q.id),
                    serviceName: q.name || MELHOR_ENVIO_SERVICE_LABELS[Number(q.id)] || `Serviço ${q.id}`,
                    price: Math.round(rawPrice * 100) / 100,
                    deliveryMinDays: minDays != null ? Number(minDays) + prepDays : null,
                    deliveryMaxDays: maxDays != null ? Number(maxDays) + prepDays : null,
                    companyName: q.company?.name || null,
                    providerSlug: MELHOR_ENVIO_PROVIDER,
                  }
                })
                .filter((o) => o.serviceId > 0)
            }

            if (provider.superfreteClient) {
              const sfClient = provider.superfreteClient
              const quotes = await withCircuitBreaker(
                "superfrete:calculator",
                () =>
                  sfClient.calculateFreight({
                    ...requestParams,
                    services: requestParams.services as SuperFreteServiceId[],
                  }),
                {
                  failureThreshold: 5,
                  openDurationMs: 30_000,
                  shouldTrip: shouldTripBreaker,
                },
              )

              return (Array.isArray(quotes) ? quotes : [])
                .filter((q: any) => q && !q.has_error && Number.isFinite(Number(q.price)))
                .map((q: any): CarrierFreightOption => {
                  const minDays = q.delivery_range?.min ?? q.delivery_time ?? null
                  const maxDays = q.delivery_range?.max ?? q.delivery_time ?? null
                  return {
                    serviceId: Number(q.id),
                    serviceName: q.name || SERVICE_LABELS[Number(q.id)] || `Serviço ${q.id}`,
                    price: Math.round(Number(q.price) * 100) / 100,
                    deliveryMinDays: minDays != null ? Number(minDays) + prepDays : null,
                    deliveryMaxDays: maxDays != null ? Number(maxDays) + prepDays : null,
                    companyName: q.company?.name || null,
                    providerSlug: "superfrete",
                  }
                })
                .filter((o) => o.serviceId > 0)
            }

            return [] as CarrierFreightOption[]
          }),
        )

        const allOptions: CarrierFreightOption[] = []
        const errors: unknown[] = []

        for (const item of settled) {
          if (item.status === "fulfilled") {
            allOptions.push(...item.value)
          } else {
            errors.push(item.reason)
          }
        }

        if (allOptions.length === 0 && errors.length === settled.length && errors.length > 0) {
          throw errors[0]
        }

        const options = deduplicateCarrierOptions(allOptions)

        const result: CarrierQuoteResult =
          options.length === 0
            ? { available: false, reason: "no_options" }
            : { available: true, options, fromPostalCode }
        pruneCarrierQuoteCache(Date.now())
        carrierQuoteCache.delete(cacheKey)
        carrierQuoteCache.set(cacheKey, { at: Date.now(), result })
        storeCarrierFastResult(fastKey, result)
        writeCarrierQuoteToRedis(cacheKey, result)
        return result
      } catch (err) {
        const stale = carrierQuoteCache.get(cacheKey)
        if (stale && Date.now() - stale.at <= CARRIER_QUOTE_STALE_MS) {
          console.warn("[carrier-quote] Transportadoras falharam; servindo cotação stale:", cacheKey)
          return stale.result
        }
        if (err instanceof CircuitOpenError) {
          console.warn("[carrier-quote] Carrier circuit open; failing fast:", err.message)
          return { available: false, reason: "quote_failed" }
        }
        captureError(err, {
          module: "shipping",
          action: "quote_carrier_freight",
          partnerId: input.partnerId,
        })
        return { available: false, reason: "quote_failed" }
      }
    })()
    carrierQuoteInflight.set(cacheKey, pending)
    try {
      return await pending
    } finally {
      carrierQuoteInflight.delete(cacheKey)
    }
  })()

  carrierFastInflight.set(fastKey, run)
  try {
    const result = await run
    storeCarrierFastResult(fastKey, result)
    return applyFreeShippingToResult(supabase, result, {
      partnerId: input.partnerId,
      storeId: input.storeId,
      toPostalCode,
      orderSubtotal: input.orderSubtotal,
      preloadedRules: freeShippingRulesPromise,
    })
  } finally {
    carrierFastInflight.delete(fastKey)
  }
}

export async function quoteCarrierFreightFee(
  supabase: SupabaseClient,
  input: {
    partnerId: string
    storeId?: string | null
    toPostalCode: string
    serviceId: number
    providerSlug?: ShippingProviderSlug | null
    items?: CarrierQuoteItemInput[]
    orderSubtotal?: number | null
  },
): Promise<
  | { success: true; fee: number; breakdown: Record<string, unknown> }
  | { success: false; error: string; reason: CarrierUnavailableReason }
> {
  const quoted = await quoteCarrierFreightOptions(supabase, {
    partnerId: input.partnerId,
    storeId: input.storeId,
    toPostalCode: input.toPostalCode,
    items: input.items,
    orderSubtotal: input.orderSubtotal,
  })
  if (!quoted.available) {
    return { success: false, error: carrierReasonMessage(quoted.reason), reason: quoted.reason }
  }

  const selected =
    (input.providerSlug
      ? quoted.options.find(
          (o) => o.serviceId === Number(input.serviceId) && o.providerSlug === input.providerSlug,
        )
      : undefined) || quoted.options.find((o) => o.serviceId === Number(input.serviceId))
  if (!selected) {
    return {
      success: false,
      error: carrierReasonMessage("no_options"),
      reason: "no_options",
    }
  }

  const resolvedProvider: ShippingProviderSlug = selected.providerSlug || "superfrete"
  const carrierLabel = resolvedProvider === MELHOR_ENVIO_PROVIDER ? "Melhor Envio" : "SuperFrete"

  return {
    success: true,
    fee: selected.price,
    breakdown: {
      source: resolvedProvider,
      providerSlug: resolvedProvider,
      carrier: carrierLabel,
      serviceId: selected.serviceId,
      serviceName: selected.serviceName,
      companyName: selected.companyName,
      deliveryMinDays: selected.deliveryMinDays,
      deliveryMaxDays: selected.deliveryMaxDays,
      fromPostalCode: quoted.fromPostalCode,
      toPostalCode: String(input.toPostalCode).replace(/\D/g, ""),
      destinationState: quoted.destinationState ?? null,
      originalFee: selected.originalPrice ?? selected.price,
      isFreeShipping: Boolean(selected.isFreeShipping),
      freeShippingRuleId: selected.freeShippingRuleId ?? null,
      freeShippingThreshold: quoted.freeShippingThreshold ?? null,
    },
  }
}
