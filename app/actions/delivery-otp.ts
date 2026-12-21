"use server"

import { requirePartnerAccess, requireUser } from "@/lib/auth/authorization"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import {
  getCustomerDeliveryOtp,
  getOrderDeliveryOtpStatus,
  getPartnerOtpThreshold,
  type DeliveryOtpResult,
} from "@/lib/services/delivery-otp.service"
import { evaluateDeliveryConfirmationMode } from "@/lib/services/delivery-confirmation.service"
import { getAdminClient } from "@/lib/supabase/admin"

/**
 * Returns the active OTP delivery confirmation code for the authenticated customer/buyer.
 * Strictly verifies ownership; never returns code to couriers or unauthorized users.
 */
export async function getCustomerOrderDeliveryOtpAction(params: {
  orderId: string
}): Promise<{ success: boolean; data?: DeliveryOtpResult; error?: string }> {
  try {
    const user = await requireUser()
    await requireRateLimit(RateLimitCategory.DELIVERY_OTP_REQUEST)

    const result = await getCustomerDeliveryOtp({
      orderId: params.orderId,
      userId: user.id,
    })

    return result
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Não foi possível carregar o código de entrega.",
    }
  }
}

/**
 * Safe status check for couriers and ERP to determine if a delivery code is required for an order.
 * Never returns the plain text or encrypted code.
 */
export async function checkOrderDeliveryOtpRequirementAction(params: {
  orderId: string
}): Promise<{
  success: boolean
  requiresOtp: boolean
  isConfirmed: boolean
  confirmedAt?: string | null
  isLocked?: boolean
  requiresMutualConfirmation?: boolean
  buyerConfirmedAt?: string | null
  driverConfirmedAt?: string | null
  autoConfirmAt?: string | null
  error?: string
}> {
  try {
    const user = await requireUser()
    const admin = getAdminClient()
    const { data: order } = await admin
      .from("orders")
      .select("id, partner_id, buyer_id")
      .eq("id", params.orderId)
      .maybeSingle()

    if (!order) {
      return { success: false, requiresOtp: false, isConfirmed: false, error: "Pedido não encontrado." }
    }

    let authorized = order.buyer_id === user.id
    if (!authorized && order.partner_id) {
      try {
        await requirePartnerAccess(order.partner_id, user)
        authorized = true
      } catch {
        // check assigned driver
      }
    }
    if (!authorized) {
      const { data: da } = await admin
        .from("delivery_assignments")
        .select("id")
        .eq("order_id", order.id)
        .eq("driver_id", user.id)
        .maybeSingle()
      authorized = Boolean(da)
    }
    if (!authorized) {
      return { success: false, requiresOtp: false, isConfirmed: false, error: "Sem permissão para consultar este pedido." }
    }

    // Evaluate confirmation mode once (it already runs doesOrderRequireDeliveryOtp).
    // Only query order_delivery_otps if OTP is actually required, avoiding a duplicate
    // 6-query doesOrderRequireDeliveryOtp cascade on every call.
    const mutualEval = await evaluateDeliveryConfirmationMode(params.orderId)
    let isConfirmed = false
    let confirmedAt: string | null | undefined = null
    let isLocked = false

    if (mutualEval.requiresOtp) {
      const status = await getOrderDeliveryOtpStatus(params.orderId, {
        requirement: {
          requiresOtp: true,
          modality: mutualEval.modality,
          reason: "",
          eligibleAmount: 0,
          hasActiveDriver: false,
        },
      })
      isConfirmed = status.isConfirmed
      confirmedAt = status.confirmedAt
      isLocked = status.isLocked
    }

    return {
      success: true,
      requiresOtp: mutualEval.requiresOtp,
      isConfirmed,
      confirmedAt,
      isLocked,
      requiresMutualConfirmation: mutualEval.mode === "mutual" && !mutualEval.buyerConfirmedAt && mutualEval.deliveryStatus !== "delivered",
      buyerConfirmedAt: mutualEval.buyerConfirmedAt,
      driverConfirmedAt: mutualEval.driverConfirmedAt,
      autoConfirmAt: mutualEval.autoConfirmAt,
    }
  } catch (err: any) {
    return {
      success: false,
      requiresOtp: false,
      isConfirmed: false,
      error: err?.message || "Erro ao consultar regras de entrega.",
    }
  }
}

/**
 * Checks whether any order linked to a delivery requires an unconfirmed OTP code.
 */
export async function checkDeliveryOtpRequirementAction(params: {
  deliveryId: string
}): Promise<{
  success: boolean
  requiresOtp: boolean
  otpOrderCount: number
  requiresMutualConfirmation?: boolean
  mutualOrderCount?: number
  orderNumber?: string | null
  customerName?: string | null
  error?: string
}> {
  try {
    const user = await requireUser()
    const admin = getAdminClient()
    const [linksRes, deliveryRes, groupAssignmentRes] = await Promise.all([
      admin
        .from("delivery_orders")
        .select("order_id, orders(id, order_number, customer_name, total_amount, situation, delivery_status, delivery_type, delivery_breakdown, partner_id, buyer_id, customer_id, order_source, buyer_confirmed_delivery_at, driver_confirmed_delivery_at)")
        .eq("delivery_id", params.deliveryId),
      admin
        .from("deliveries")
        .select("id, delivery_person_id, partner_id")
        .eq("id", params.deliveryId)
        .maybeSingle(),
      admin
        .from("delivery_assignments")
        .select("id, status, driver_id")
        .eq("delivery_id", params.deliveryId)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(1),
    ])

    const links = linksRes.data
    if (linksRes.error || !links || links.length === 0) {
      return { success: true, requiresOtp: false, otpOrderCount: 0 }
    }

    const deliveryData = deliveryRes.data || null
    const groupAssignment = groupAssignmentRes.data?.[0] || null
    const partnerId = deliveryData?.partner_id || (Array.isArray((links[0] as any)?.orders) ? (links[0] as any).orders[0]?.partner_id : (links[0] as any)?.orders?.partner_id) || null

    // SECURITY: Verify caller is assigned driver, partner staff, or buyer of an order in this delivery
    let isAuthorizedForDelivery = Boolean(
      groupAssignment?.driver_id === user.id ||
      (deliveryData?.delivery_person_id && String(deliveryData.delivery_person_id) === user.id) ||
      links.some((link: any) => {
        const order = Array.isArray(link.orders) ? link.orders[0] : link.orders
        return order?.buyer_id === user.id
      }),
    )
    if (!isAuthorizedForDelivery && partnerId) {
      try {
        await requirePartnerAccess(partnerId, user)
        isAuthorizedForDelivery = true
      } catch {
        // not partner staff
      }
    }
    if (!isAuthorizedForDelivery) {
      return { success: false, requiresOtp: false, otpOrderCount: 0, error: "Sem permissão para consultar esta entrega." }
    }
    const threshold = partnerId
      ? await getPartnerOtpThreshold(partnerId, admin)
      : null

    const checks = await Promise.all(
      links.map(async (link: any) => {
        const orderId = String(link?.order_id || "")
        if (!orderId) return null
        const order = Array.isArray(link.orders) ? link.orders[0] : link.orders
        const mutualEval = await evaluateDeliveryConfirmationMode(orderId, {
          adminClient: admin,
          orderData: order || undefined,
          deliveryId: params.deliveryId,
          deliveryData,
          hasDeliveryGroupAssignment: Boolean(groupAssignment),
          deliveryGroupAssignmentDriverId: groupAssignment?.driver_id ?? null,
          deliverySettingsThreshold: threshold,
        })
        let isConfirmed = false
        if (mutualEval.requiresOtp) {
          const status = await getOrderDeliveryOtpStatus(orderId, {
            adminClient: admin,
            requirement: {
              requiresOtp: true,
              modality: mutualEval.modality,
              reason: "",
              eligibleAmount: 0,
              hasActiveDriver: false,
            },
          })
          isConfirmed = status.isConfirmed
        }
        return {
          orderId,
          orderNumber: order?.order_number || null,
          customerName: order?.customer_name || null,
          pendingOtp: Boolean(mutualEval.requiresOtp && !isConfirmed),
          pendingMutual: Boolean(
            mutualEval.mode === "mutual" &&
            !mutualEval.buyerConfirmedAt &&
            mutualEval.deliveryStatus !== "delivered"
          ),
        }
      }),
    )

    const validChecks = checks.filter(Boolean) as Array<{
      orderId: string
      orderNumber: string | null
      customerName: string | null
      pendingOtp: boolean
      pendingMutual: boolean
    }>
    const pendingOtpOrders = validChecks.filter((c) => c.pendingOtp)
    const pendingMutualOrders = validChecks.filter((c) => c.pendingMutual)

    return {
      success: true,
      requiresOtp: pendingOtpOrders.length > 0,
      otpOrderCount: pendingOtpOrders.length,
      requiresMutualConfirmation: pendingMutualOrders.length > 0,
      mutualOrderCount: pendingMutualOrders.length,
      orderNumber: pendingOtpOrders[0]?.orderNumber || pendingMutualOrders[0]?.orderNumber || null,
      customerName: pendingOtpOrders[0]?.customerName || pendingMutualOrders[0]?.customerName || null,
    }
  } catch (err: any) {
    return {
      success: false,
      requiresOtp: false,
      otpOrderCount: 0,
      error: err?.message || "Erro ao consultar regras de entrega.",
    }
  }
}
