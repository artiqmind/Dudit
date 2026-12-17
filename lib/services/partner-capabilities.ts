import "server-only"
import { cache } from "react"
import { getAdminClient } from "@/lib/supabase/admin"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { hasMinimumPlan, type PlanTierSlug } from "@/lib/subscription/plan-tier"
import { hasSuperFreteAccess, hasReturnsAccess } from "@/lib/services/addon.service"
import { normalizeBusinessInfo, DEFAULT_BUSINESS_INFO } from "@/lib/business-info"
import { isSystemResourceActive, type SystemResourceId } from "@/lib/system-resources"

export interface PartnerCapabilities {
  partnerId: string
  planSlug: string
  hasFinancial: boolean
  hasStockMovements: boolean
  hasProductivity: boolean
  hasGoals: boolean
  hasDeliveries: boolean
  hasCoupons: boolean
  hasCampaigns: boolean
  hasServiceOrders: boolean
  hasAppointments: boolean
  hasReturns: boolean
  hasProducts: boolean
  hasServices: boolean
  isResourceActive: (resourceId: SystemResourceId) => boolean
}

const PARTNER_BIZ_INFO_TTL_MS = 120_000
const PARTNER_BIZ_INFO_MAX = 500
const partnerBizInfoCache = new Map<string, { data: ReturnType<typeof normalizeBusinessInfo> | null; expiresAt: number }>()
const partnerBizInfoInFlight = new Map<string, Promise<ReturnType<typeof normalizeBusinessInfo> | null>>()

export function invalidatePartnerCapabilitiesCache(partnerId?: string): void {
  if (partnerId) {
    for (const k of partnerBizInfoCache.keys()) {
      if (k.startsWith(`${partnerId}:`)) partnerBizInfoCache.delete(k)
    }
    for (const k of partnerBizInfoInFlight.keys()) {
      if (k.startsWith(`${partnerId}:`)) partnerBizInfoInFlight.delete(k)
    }
  } else {
    partnerBizInfoCache.clear()
    partnerBizInfoInFlight.clear()
  }
}

async function loadPartnerBusinessInfoCached(
  partnerId: string,
  storeId?: string | null,
): Promise<ReturnType<typeof normalizeBusinessInfo> | null> {
  const key = `${partnerId}:${storeId || ""}`
  const now = Date.now()
  const cached = partnerBizInfoCache.get(key)
  if (cached && now < cached.expiresAt) return cached.data

  const existing = partnerBizInfoInFlight.get(key)
  if (existing) return existing

  const pending = (async () => {
    const admin = getAdminClient()
    let resolved: ReturnType<typeof normalizeBusinessInfo> | null = null
    const { data: partner } = await admin
      .from("partners")
      .select("business_info")
      .eq("id", partnerId)
      .maybeSingle()

    if (partner?.business_info) {
      resolved = normalizeBusinessInfo(partner.business_info)
    } else if (storeId) {
      const { data: store } = await admin
        .from("stores")
        .select("business_info")
        .eq("id", storeId)
        .eq("partner_id", partnerId)
        .maybeSingle()

      if (store?.business_info) {
        resolved = normalizeBusinessInfo(store.business_info)
      }
    }

    if (partnerBizInfoCache.size >= PARTNER_BIZ_INFO_MAX) {
      partnerBizInfoCache.clear()
    }
    partnerBizInfoCache.set(key, {
      data: resolved,
      expiresAt: Date.now() + PARTNER_BIZ_INFO_TTL_MS,
    })
    return resolved
  })().finally(() => {
    if (partnerBizInfoInFlight.get(key) === pending) {
      partnerBizInfoInFlight.delete(key)
    }
  })

  partnerBizInfoInFlight.set(key, pending)
  return pending
}

/**
 * Resolves the effective capabilities for a partner based on their current
 * subscription plan and active resources configuration.
 *
 * Performance: Uses React cache() + short in-memory cache with in-flight dedup.
 */
export const getPartnerCapabilities = cache(async (
  partnerId: string,
  options?: {
    storeId?: string | null
    businessInfo?: unknown
  }
): Promise<PartnerCapabilities> => {
  // 1. Resolve plan and business_info in parallel
  const planPromise = getPartnerPlan(partnerId)
  const businessInfo = options?.businessInfo
    ? normalizeBusinessInfo(options.businessInfo)
    : await loadPartnerBusinessInfoCached(partnerId, options?.storeId)

  const plan = await planPromise
  const planSlug = plan?.slug || "free"

  const safeInfo = businessInfo || DEFAULT_BUSINESS_INFO
  const checkResource = (resourceId: SystemResourceId) => isSystemResourceActive(safeInfo, resourceId)

  const hasProducts = checkResource("products")
  const hasServices = checkResource("services")
  const hasPlanDeliveries = hasMinimumPlan(planSlug, "crescer")
  const hasPlanReturns = hasMinimumPlan(planSlug, "crescer")

  // Add-ons logísticos (Pacote Venda Online no Começar) também liberam
  // entregas e devoluções, mesmo sem o plano Crescer/Escalar.
  const [deliveryAddonAccess, returnsAddonAccess] = await Promise.all([
    checkResource("deliveries") && !hasPlanDeliveries
      ? hasSuperFreteAccess(partnerId, planSlug).catch(() => false)
      : Promise.resolve(false),
    checkResource("returns") && !hasPlanReturns
      ? hasReturnsAccess(partnerId, planSlug).catch(() => false)
      : Promise.resolve(false),
  ])

  const hasFinancial = checkResource("financial") && hasMinimumPlan(planSlug, "crescer")
  const hasStockMovements = checkResource("stockMovements") && hasProducts
  const hasProductivity = checkResource("productivity") && hasMinimumPlan(planSlug, "escalar")
  const hasGoals = checkResource("goals")
  const hasDeliveries = checkResource("deliveries") && (hasPlanDeliveries || deliveryAddonAccess)
  const hasCoupons = checkResource("coupons") && hasMinimumPlan(planSlug, "crescer")
  const hasCampaigns = checkResource("campaigns") && hasMinimumPlan(planSlug, "escalar")
  const hasServiceOrders = checkResource("serviceOrders") && hasMinimumPlan(planSlug, "crescer")
  const hasAppointments = checkResource("appointments") && hasServices
  const hasReturns = checkResource("returns") && (hasPlanReturns || returnsAddonAccess)

  return {
    partnerId,
    planSlug,
    hasFinancial,
    hasStockMovements,
    hasProductivity,
    hasGoals,
    hasDeliveries,
    hasCoupons,
    hasCampaigns,
    hasServiceOrders,
    hasAppointments,
    hasReturns,
    hasProducts,
    hasServices,
    isResourceActive: checkResource,
  }
})
