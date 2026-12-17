import "server-only"

import { normalizeBusinessInfo } from "@/lib/business-info"
import { resolveDeliveryPlanCapability } from "@/lib/delivery/plan"
import { hasSuperFreteAccess } from "@/lib/services/addon.service"
import { isStoreDeliveryActive } from "@/lib/services/location.service"
import { getPartnerPlansBatch } from "@/lib/services/subscription.service"
import { isSystemResourceActive } from "@/lib/system-resources"

/**
 * Garante que `delivery_settings` de lojas exibidas no marketplace reflita
 * se a loja realmente tem entrega ativa (configuração `is_delivery_enabled = true`,
 * recursos `deliveries` e `products` ativos em `business_info`, e plano/add-on
 * que libera delivery).
 *
 * Para lojas sem `delivery_settings` ou com `is_delivery_enabled !== true`,
 * não faz nenhuma consulta extra.
 */
export async function sanitizeStoreDeliverySettingsForMarketplace<T extends Record<string, any>>(
  stores: T[],
): Promise<T[]> {
  if (!Array.isArray(stores) || stores.length === 0) return stores

  const candidatePartnerIds = new Set<string>()
  const bizInfoByPartner = new Map<string, any>()
  const resourceBlockedPartners = new Set<string>()

  for (const store of stores) {
    const rawDelivery = Array.isArray(store?.delivery_settings)
      ? store.delivery_settings[0]
      : store?.delivery_settings

    if (!isStoreDeliveryActive(rawDelivery)) continue

    const rawPartner = Array.isArray(store?.partners) ? store.partners[0] : store?.partners
    const partnerId = String(store?.partner_id || rawPartner?.id || "").trim()
    if (!partnerId) continue

    const rawBizInfo = rawPartner?.business_info ?? store?.business_info ?? null
    if (rawBizInfo) {
      const normalized = normalizeBusinessInfo(rawBizInfo)
      if (
        !isSystemResourceActive(normalized, "deliveries") ||
        !isSystemResourceActive(normalized, "products")
      ) {
        resourceBlockedPartners.add(partnerId)
        continue
      }
      bizInfoByPartner.set(partnerId, rawBizInfo)
    }

    candidatePartnerIds.add(partnerId)
  }

  const ineligiblePartners = new Set<string>(resourceBlockedPartners)

  if (candidatePartnerIds.size > 0) {
    const ids = Array.from(candidatePartnerIds)
    const plansMap = await getPartnerPlansBatch(ids)
    const freePartnerIds: string[] = []

    for (const partnerId of ids) {
      const plan = plansMap.get(partnerId)
      const cap = resolveDeliveryPlanCapability(plan?.slug || "free")
      if (!cap.deliveryEnabled) {
        freePartnerIds.push(partnerId)
      }
    }

    if (freePartnerIds.length > 0) {
      const addonResults = await Promise.all(
        freePartnerIds.map(async (partnerId) => {
          const hasAddon = await hasSuperFreteAccess(
            partnerId,
            "free",
            bizInfoByPartner.get(partnerId),
          ).catch(() => false)
          return { partnerId, hasAddon }
        }),
      )
      for (const { partnerId, hasAddon } of addonResults) {
        if (!hasAddon) {
          ineligiblePartners.add(partnerId)
        }
      }
    }
  }

  if (ineligiblePartners.size === 0) return stores

  return stores.map((store) => {
    const rawDelivery = Array.isArray(store?.delivery_settings)
      ? store.delivery_settings[0]
      : store?.delivery_settings
    if (!isStoreDeliveryActive(rawDelivery)) return store

    const rawPartner = Array.isArray(store?.partners) ? store.partners[0] : store?.partners
    const partnerId = String(store?.partner_id || rawPartner?.id || "").trim()
    if (!partnerId || !ineligiblePartners.has(partnerId)) return store

    const disabledDelivery = { ...rawDelivery, is_delivery_enabled: false }
    return {
      ...store,
      delivery_settings: Array.isArray(store?.delivery_settings)
        ? [disabledDelivery]
        : disabledDelivery,
    }
  })
}
