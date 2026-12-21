"use server"

import { getAdminClient } from "@/lib/supabase/admin"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import {
  quoteCarrierFreightOptions,
  getCarrierStateEligibility,
  carrierReasonMessage,
  type CarrierFreightOption,
  type CarrierUnavailableReason,
  type CarrierQuoteItemInput,
} from "@/lib/services/shipping/carrier-checkout"

/**
 * Public checkout quote for carrier freight (SuperFrete). Used as a fallback
 * when the store's own delivery radius does not cover the customer address.
 */
export async function quoteCarrierFreightAction(input: {
  partnerId: string
  storeId?: string | null
  toPostalCode: string
  items?: CarrierQuoteItemInput[]
  orderSubtotal?: number | null
  /** "erp" permite cotar mesmo em estado não atendido, retornando apenas um aviso. */
  context?: "marketplace" | "erp"
}): Promise<
  | {
      success: true
      options: CarrierFreightOption[]
      fromPostalCode: string
      destinationState?: string | null
      freeShippingThreshold?: number | null
      stateWarning?: string | null
    }
  | { success: false; error: string; reason: CarrierUnavailableReason }
> {
  await requireRateLimit(RateLimitCategory.CART)

  if (!input.partnerId) {
    return { success: false, error: "Loja inválida.", reason: "not_connected" }
  }

  try {
    const supabase = getAdminClient()
    const isErp = input.context === "erp"
    let stateWarning: string | null = null
    if (isErp) {
      const eligibility = await getCarrierStateEligibility(supabase, {
        partnerId: input.partnerId,
        storeId: input.storeId,
        toPostalCode: input.toPostalCode,
      })
      if (!eligibility.allowed) {
        stateWarning = "Atenção: este estado não está habilitado para entrega via transportadora nas configurações da loja. Você pode continuar se quiser."
      }
    }
    const result = await quoteCarrierFreightOptions(supabase, {
      partnerId: input.partnerId,
      storeId: input.storeId,
      toPostalCode: input.toPostalCode,
      items: input.items,
      orderSubtotal: input.orderSubtotal,
      enforceStateRestriction: !isErp,
    })
    if (!result.available) {
      return { success: false, error: carrierReasonMessage(result.reason), reason: result.reason }
    }
    return {
      success: true,
      options: result.options,
      fromPostalCode: result.fromPostalCode,
      destinationState: result.destinationState ?? null,
      freeShippingThreshold: result.freeShippingThreshold ?? null,
      stateWarning,
    }
  } catch {
    return { success: false, error: carrierReasonMessage("quote_failed"), reason: "quote_failed" }
  }
}
