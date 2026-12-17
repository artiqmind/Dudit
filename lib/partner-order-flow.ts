import "server-only"
import { cache } from "react"
import { getAdminClient } from "@/lib/supabase/admin"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { hasMercadoPagoAccess } from "@/lib/services/addon.service"
import {
  findMercadoPagoIntegration,
  isMercadoPagoConnected,
} from "@/lib/services/payments/mercadopago-integration"
import {
  evaluateDuditOrderFlowEligibility,
  type DuditOrderFlowEligibility,
} from "@/lib/order-flow-eligibility"
import { resolveMarketplaceCapabilities } from "@/lib/marketplace-capabilities"

export type OrderFlow = "whatsapp" | "dudit"

/**
 * Checks whether a partner meets the requirements to use the Dudit order flow:
 * - Paid plan (`crescer` / `escalar`) OR active `national_selling_pack` add-on
 * - Connected Mercado Pago integration
 */
export const getDuditOrderFlowEligibility = cache(
  async (partnerId: string): Promise<DuditOrderFlowEligibility> => {
    const admin = getAdminClient()
    const [plan, mpIntegration, partnerRes] = await Promise.all([
      getPartnerPlan(partnerId).catch(() => null),
      findMercadoPagoIntegration(admin, partnerId).catch(() => null),
      admin
        .from("partners")
        .select("business_info")
        .eq("id", partnerId)
        .maybeSingle(),
    ])

    const planSlug = plan?.slug || "free"
    const rawBusinessInfo = (partnerRes.data as any)?.business_info ?? null
    const hasSellingPackOrPlan = await hasMercadoPagoAccess(
      partnerId,
      planSlug,
      rawBusinessInfo,
    ).catch(() => false)

    return evaluateDuditOrderFlowEligibility({
      planSlug,
      hasSellingPackAddon: hasSellingPackOrPlan,
      mpConnected: isMercadoPagoConnected(mpIntegration),
    })
  },
)

/**
 * Resolves the effective order_flow for a partner.
 *
 * Delegates to `resolveMarketplaceCapabilities` so that plan, Pacote Venda Online
 * add-on, and Mercado Pago connection requirements are enforced uniformly across
 * every marketplace entry point.
 *
 * Cached via React `cache()` for request-level deduplication.
 */
export const getPartnerOrderFlow = cache(async (partnerId: string): Promise<OrderFlow> => {
  const capabilities = await resolveMarketplaceCapabilities(partnerId)
  return capabilities.baseOrderFlow
})

/**
 * Returns true when the partner's effective order flow is WhatsApp (either
 * explicitly configured or downgraded because Dudit flow prerequisites are not met).
 */
export const isPartnerWhatsappFlow = cache(async (partnerId: string): Promise<boolean> => {
  const flow = await getPartnerOrderFlow(partnerId)
  return flow === "whatsapp"
})
