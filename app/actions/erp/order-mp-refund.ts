"use server"

import { randomUUID } from "crypto"
import { headers } from "next/headers"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireUser, requireStorePermission } from "@/lib/auth/authorization"
import { requirePermission } from "@/lib/permissions/access"
import { verifyUserPassword } from "@/lib/auth/verify-password"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { getAdminClient } from "@/lib/supabase/admin"
import { getTrustedClientIP } from "@/lib/security/client-ip"
import { getValidMercadoPagoAccessToken } from "@/lib/mercadopago/token-manager"
import {
  computeEffectiveMpRefundedAmount,
  fetchMercadoPagoPaymentRefunds,
  syncExternalMercadoPagoRefunds,
} from "@/lib/mercadopago/sync-external-refunds"
import { SMTP2GOService } from "@/lib/services/smtp2go.service"
import {
  getSellerRefundOtpEmailHtml,
  getSellerRefundOtpEmailText,
  getCustomerSellerRefundEmailHtml,
  getCustomerSellerRefundEmailText,
  type RefundEmailLegLine,
} from "@/lib/services/email-templates/seller-mp-refund.template"
import {
  buildMercadoPagoRefundPayload,
  evaluateMercadoPagoRefundWindow,
  generateSixDigitOtp,
  hashRefundOtpCode,
  humanizeMercadoPagoRefundError,
  maskEmailForDisplay,
  MP_REFUND_WINDOW_DAYS,
  SUPER_ADMIN_REFUND_CONFIRMATION_PHRASE,
  SUPER_ADMIN_REFUND_OTP_MAX_ATTEMPTS,
  SUPER_ADMIN_REFUND_OTP_TTL_MINUTES,
  verifyRefundOtpCode,
} from "@/lib/admin/dudit-return-refund"
import {
  allocateExistingManualRefundsToLegs,
  extractOrderPaymentLegs,
  formatMpMethodDisplayLabel,
  shouldCancelOrderAfterRefund,
  validateMultiLegRefundPlan,
  type AvailableOrderRefundLeg,
  type LockedRefundLeg,
} from "@/lib/payments/seller-order-refund"
import { roundMoney, getOrderAmountPaid } from "@/lib/returns/calculations"
import { logAuditEvent } from "@/lib/services/timeline.service"
import {
  createNotification,
  createNotificationsForUsers,
  getPartnerTeamUserIds,
} from "@/lib/services/notification.service"
import { MANAGEMENT_ROLES } from "@/lib/notifications/audience"
import {
  revalidateEntityTimeline,
  revalidateOrderHistory,
  revalidateOrders,
  revalidateTransactions,
  safeRevalidateTag,
} from "@/lib/utils/revalidation"
import { TAGS } from "@/lib/utils/revalidation-tags"
import { getPartnerCapabilities } from "@/lib/services/partner-capabilities"
import { SecureLogger } from "@/lib/secure-logger"

// ============================================================================
// Types
// ============================================================================

export interface SellerOrderRefundSummary {
  id: string
  return_request_id: string | null
  amount: number
  refund_type: string
  status: string
  payment_provider: string | null
  payment_method: string | null
  mp_payment_id: string | null
  mp_refund_id: string | null
  mp_refund_status: string | null
  initiated_by_role: string
  admin_reason: string | null
  error_message: string | null
  created_at: string
}

export interface SellerOrderMpRefundPreflight {
  eligible: boolean
  ineligibleReason: string | null
  orderId: string
  orderNumber: string
  returnRequestId: string | null
  returnCode: string | null
  partnerId: string
  storeId: string | null
  storeName: string
  customerName: string
  buyerUserId: string | null
  /** Live per-payment-method legs (1 or more MP legs + any manual/direct legs) */
  legs: AvailableOrderRefundLeg[]
  orderTotalPaid: number
  orderTotalAlreadyRefunded: number
  orderRemainingRefundable: number
  totalMpRemaining: number
  totalManualRemaining: number
  suggestedAmount: number
  hasInFlightRefund: boolean
  smtp2goConfigured: boolean
  existingRefunds: SellerOrderRefundSummary[]
}

export interface RequestSellerOrderRefundOtpResult {
  challengeId: string
  maskedEmail: string
  expiresAt: string
  amount: number
  refundType: "full" | "partial"
  legs: LockedRefundLeg[]
  hasMpLegs: boolean
  hasManualLegs: boolean
}

export interface ExecutedRefundLegResult {
  legKey: string
  kind: "mercadopago" | "manual"
  label: string
  amount: number
  refundId: string | null
  mpPaymentId: string | null
  mpRefundId: string | null
  status: "approved" | "in_process" | "manual" | "failed"
  error?: string | null
}

export interface ExecuteSellerOrderMpRefundResult {
  totalAmount: number
  refundType: "full" | "partial"
  legResults: ExecutedRefundLegResult[]
  hasPartialFailure: boolean
  orderCancelled: boolean
  customerEmailSent: boolean
  customerNotified: boolean
  partnerNotifiedCount: number
}

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string }

// ============================================================================
// Validation Schemas
// ============================================================================

const preflightInputSchema = z.object({
  partnerId: z.string().uuid("ID do parceiro inválido."),
  orderId: z.string().uuid("ID do pedido inválido."),
  returnRequestId: z.string().uuid("ID da solicitação de devolução inválido.").nullable().optional(),
})

const requestOtpSchema = z.object({
  partnerId: z.string().uuid("ID do parceiro inválido."),
  orderId: z.string().uuid("ID do pedido inválido."),
  returnRequestId: z.string().uuid("ID da solicitação de devolução inválido.").nullable().optional(),
  legs: z
    .array(
      z.object({
        legKey: z.string().min(1, "Meio de pagamento inválido.").max(120),
        amount: z.number().nonnegative().max(99_999_999),
      }),
    )
    .min(1, "Selecione pelo menos um meio de pagamento para reembolsar.")
    .max(20),
  reason: z
    .string()
    .trim()
    .min(10, "Informe o motivo do reembolso (mínimo de 10 caracteres).")
    .max(1000, "O motivo pode ter no máximo 1000 caracteres."),
})

const executeRefundSchema = z.object({
  partnerId: z.string().uuid("ID do parceiro inválido."),
  challengeId: z.string().uuid("Identificador de verificação inválido."),
  otpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "O código de verificação deve conter exatamente 6 dígitos numéricos."),
  password: z.string().min(1, "Informe sua senha de acesso."),
  confirmationPhrase: z.string().trim(),
  acknowledgeIrreversible: z.literal(true, {
    message: "Marque a caixa de confirmação de ciência antes de executar o reembolso.",
  }),
})

// ============================================================================
// Internal Helpers
// ============================================================================

async function getRequestClientMeta(): Promise<{ ip: string; userAgent: string }> {
  try {
    const h = await headers()
    return {
      ip: getTrustedClientIP(h),
      userAgent: h.get("user-agent") || "unknown",
    }
  } catch {
    return { ip: "unknown", userAgent: "unknown" }
  }
}

function getReturnShortCode(returnRequestId: string | null | undefined): string | null {
  if (!returnRequestId) return null
  return `DVL-${String(returnRequestId).slice(0, 6).toUpperCase()}`
}

function formatBRL(value: number): string {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
}

function isSmtp2goConfigured(): boolean {
  return Boolean(process.env.SMTP2GO_API?.trim())
}

async function resolveSellerContact(
  userId: string,
  fallbackEmail?: string | null,
): Promise<{ email: string; name: string | null }> {
  const admin = getAdminClient()
  let email = fallbackEmail?.trim().toLowerCase() || ""
  let name: string | null = null

  try {
    const [{ data: authData }, { data: profile }] = await Promise.all([
      admin.auth.admin.getUserById(userId),
      admin
        .from("user_profiles")
        .select("full_name")
        .eq("user_id", userId)
        .maybeSingle(),
    ])
    if (!email) {
      email = authData?.user?.email?.trim().toLowerCase() || ""
    }
    name =
      profile?.full_name?.trim() ||
      (authData?.user?.user_metadata?.full_name as string | undefined) ||
      (authData?.user?.user_metadata?.name as string | undefined) ||
      null
  } catch (err) {
    SecureLogger.warn("[SELLER_MP_REFUND] Failed to resolve seller contact", {
      userId,
      error: err instanceof Error ? err.message : String(err),
    })
  }

  return { email, name }
}

async function resolveCustomerEmail(params: {
  buyerUserId: string | null
  customerId: string | null
  partnerId: string
  orderCustomerEmail?: string | null
}): Promise<string | null> {
  const admin = getAdminClient()

  if (params.buyerUserId) {
    try {
      const { data } = await admin.auth.admin.getUserById(params.buyerUserId)
      const buyerEmail = data?.user?.email?.trim()
      if (buyerEmail && buyerEmail.includes("@")) return buyerEmail
    } catch (err) {
      SecureLogger.warn("[SELLER_MP_REFUND] Failed to resolve buyer auth email", {
        buyerUserId: params.buyerUserId,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  if (params.customerId) {
    try {
      const { data: customer } = await admin
        .from("customers")
        .select("email")
        .eq("id", params.customerId)
        .eq("partner_id", params.partnerId)
        .maybeSingle()
      const custEmail = customer?.email?.trim()
      if (custEmail && custEmail.includes("@")) return custEmail
    } catch {
      // ignore
    }
  }

  const fallback = params.orderCustomerEmail?.trim()
  if (fallback && fallback.includes("@")) return fallback

  return null
}

/**
 * Loads DB context + live Mercado Pago payment status for EVERY payment leg on an order
 * (multiple MP payments and/or direct/manual payments).
 * Strictly enforces tenant isolation (`order.partner_id === partnerId`) and
 * never exposes OAuth tokens to the caller.
 */
async function buildSellerOrderPreflight(params: {
  partnerId: string
  orderId: string
  returnRequestId?: string | null
}): Promise<{
  preflight: SellerOrderMpRefundPreflight
  accessToken: string | null
  rawOrder: any
  rawReturnRequest: any | null
} | null> {
  const admin = getAdminClient()

  const { data: order, error: orderErr } = await admin
    .from("orders")
    .select(`
      id, order_number, partner_id, store_id, buyer_id, customer_id, customer_name,
      situation, delivery_status, total_amount, amount_paid, paid_amount,
      payment_provider, payment_method, payment_breakdown, finance_account_id,
      mp_payment_id, mp_date_approved, created_at,
      stores(id, name)
    `)
    .eq("id", params.orderId)
    .eq("partner_id", params.partnerId)
    .maybeSingle()

  if (orderErr || !order) return null

  let rawReturnRequest: any | null = null
  let itemsNetSum = 0

  if (params.returnRequestId) {
    const { data: rr } = await admin
      .from("return_requests")
      .select(`
        id, partner_id, store_id, order_id, customer_id, customer_user_id,
        status, request_type, refund_amount,
        return_items!return_items_return_request_id_fkey(net_item_value_snapshot)
      `)
      .eq("id", params.returnRequestId)
      .eq("partner_id", params.partnerId)
      .eq("order_id", order.id)
      .is("deleted_at", null)
      .maybeSingle()

    if (!rr) return null
    rawReturnRequest = rr
    itemsNetSum = roundMoney(
      ((rr as any).return_items || []).reduce(
        (sum: number, item: any) => sum + Number(item?.net_item_value_snapshot || 0),
        0,
      ),
    )
  }

  const { data: orderRefunds } = await admin
    .from("return_refunds")
    .select(`
      id, return_request_id, amount, refund_type, status, payment_provider, payment_method,
      mp_payment_id, mp_refund_id, mp_refund_status, idempotency_key,
      initiated_by_role, admin_reason, error_message, created_at
    `)
    .eq("order_id", order.id)
    .eq("partner_id", params.partnerId)
    .order("created_at", { ascending: false })

  const rawRefundRows = orderRefunds || []

  const dbRefunds: SellerOrderRefundSummary[] = rawRefundRows.map((r: any) => ({
    id: r.id,
    return_request_id: r.return_request_id || null,
    amount: roundMoney(r.amount),
    refund_type: String(r.refund_type || "partial"),
    status: String(r.status || "PENDING"),
    payment_provider: r.payment_provider || null,
    payment_method: r.payment_method || null,
    mp_payment_id: r.mp_payment_id || null,
    mp_refund_id: r.mp_refund_id || null,
    mp_refund_status: r.mp_refund_status || null,
    initiated_by_role: String(r.initiated_by_role || "seller"),
    admin_reason: r.admin_reason || null,
    error_message: r.error_message || null,
    created_at: r.created_at,
  }))

  const hasInFlightRefund = dbRefunds.some(
    (r) => r.status === "PROCESSING" && !r.mp_refund_id,
  )

  const extractedLegs = extractOrderPaymentLegs(order)
  const mpExtracted = extractedLegs.filter((l) => l.kind === "mercadopago")
  const manualExtracted = extractedLegs.filter((l) => l.kind === "manual")

  // Fetch MP OAuth token once if there is at least one Mercado Pago leg
  let accessToken: string | null = null
  let mpTokenError: string | null = null

  if (mpExtracted.length > 0) {
    try {
      accessToken = await getValidMercadoPagoAccessToken(params.partnerId)
    } catch {
      mpTokenError =
        "Sua conta Mercado Pago está desconectada ou com autorização expirada. Reconecte em Configurações > Integrações para estornar pagamentos MP."
    }
  }

  const store = (order as any).stores || null
  const storeId = order.store_id || store?.id || null
  const storeName = store?.name || "Loja Parceira"
  const orderNumber = String(order.order_number || order.id.slice(0, 8).toUpperCase())
  const customerName = String(order.customer_name || "Cliente")
  const buyerUserId = rawReturnRequest?.customer_user_id || order.buyer_id || null

  // Query live Mercado Pago status + /refunds list in parallel for every MP leg
  let anyExternalRefundSynced = false
  let shouldAutoCancelFromExternalSync = false

  const evaluatedMpLegs: AvailableOrderRefundLeg[] = await Promise.all(
    mpExtracted.map(async (leg): Promise<AvailableOrderRefundLeg> => {
      const baseLeg: AvailableOrderRefundLeg = {
        legKey: leg.legKey,
        kind: "mercadopago",
        label: leg.label,
        paymentMethod: leg.paymentMethod,
        provider: "Mercado Pago",
        mpPaymentId: leg.mpPaymentId,
        paidAmount: leg.paidAmount,
        alreadyRefundedAmount: 0,
        remainingRefundableAmount: 0,
        eligible: false,
        ineligibleReason: null,
        mpStatus: null,
        mpStatusDetail: null,
        mpPaymentMethodId: null,
        mpPaymentTypeId: null,
        mpDateApproved: order.mp_date_approved || null,
        daysElapsed: null,
        daysRemaining: null,
        within180Days: true,
        financeAccountId: leg.financeAccountId,
      }

      if (!leg.mpPaymentId || !accessToken) {
        return {
          ...baseLeg,
          ineligibleReason: mpTokenError || "ID de pagamento Mercado Pago indisponível.",
        }
      }

      try {
        const [mpResponse, mpRefundsList] = await Promise.all([
          fetch(
            `https://api.mercadopago.com/v1/payments/${encodeURIComponent(leg.mpPaymentId)}`,
            {
              method: "GET",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                Accept: "application/json",
              },
              signal: AbortSignal.timeout(12_000),
            },
          ),
          fetchMercadoPagoPaymentRefunds(leg.mpPaymentId, accessToken),
        ])

        const mpPayment = await mpResponse.json().catch(() => null)
        if (!mpResponse.ok || !mpPayment) {
          return {
            ...baseLeg,
            ineligibleReason: humanizeMercadoPagoRefundError(mpResponse.status, mpPayment),
          }
        }

        const mpStatus = String(mpPayment.status || "").toLowerCase()
        const mpStatusDetail = mpPayment.status_detail ? String(mpPayment.status_detail) : null
        const mpTxAmount = roundMoney(mpPayment.transaction_amount ?? leg.paidAmount)
        const mpAlreadyRefunded = computeEffectiveMpRefundedAmount({
          transactionAmountRefunded: mpPayment.transaction_amount_refunded,
          mpRefunds: mpRefundsList,
          transactionAmount: mpTxAmount,
        })
        const remaining = roundMoney(Math.max(0, mpTxAmount - mpAlreadyRefunded))
        const approvedAtRef = mpPayment.date_approved || order.mp_date_approved || order.created_at || null
        const windowInfo = evaluateMercadoPagoRefundWindow(approvedAtRef)

        // Sync any external refunds made directly in the Mercado Pago app/panel
        if (mpRefundsList.length > 0) {
          const syncRes = await syncExternalMercadoPagoRefunds({
            supabase: admin,
            partnerId: params.partnerId,
            storeId,
            storeName,
            orderId: order.id,
            orderNumber,
            customerId: rawReturnRequest?.customer_id || order.customer_id || null,
            buyerUserId,
            customerName,
            mpPaymentId: leg.mpPaymentId,
            mpTransactionAmount: mpTxAmount,
            mpRefunds: mpRefundsList,
            totalOrderPaid: getOrderAmountPaid(order),
            logOrderHistory: true,
            notifyCustomer: false,
          })
          if (syncRes.syncedCount > 0 || syncRes.updatedCount > 0) {
            anyExternalRefundSynced = true
          }
          if (syncRes.shouldCancelOrder) {
            shouldAutoCancelFromExternalSync = true
          }
        }

        const mpMethodId = mpPayment.payment_method_id ? String(mpPayment.payment_method_id) : null
        const mpTypeId = mpPayment.payment_type_id ? String(mpPayment.payment_type_id) : null
        const liveLabel = formatMpMethodDisplayLabel(mpMethodId, mpTypeId, leg.paymentMethod)

        let eligible = true
        let ineligibleReason: string | null = null

        if (hasInFlightRefund) {
          eligible = false
          ineligibleReason = "Há um reembolso em andamento para este pedido."
        } else if (mpStatus === "refunded" || remaining <= 0) {
          eligible = false
          ineligibleReason = "Pagamento 100% reembolsado no Mercado Pago."
        } else if (mpStatus !== "approved") {
          eligible = false
          ineligibleReason = `Status no Mercado Pago é "${mpStatus}" (somente pagamentos aprovados podem ser estornados).`
        } else if (!windowInfo.withinWindow) {
          eligible = false
          ineligibleReason = `Prazo máximo de ${MP_REFUND_WINDOW_DAYS} dias do Mercado Pago expirado (${windowInfo.daysElapsed} dias desde a aprovação).`
        }

        return {
          ...baseLeg,
          label: liveLabel,
          paidAmount: mpTxAmount,
          alreadyRefundedAmount: mpAlreadyRefunded,
          remainingRefundableAmount: remaining,
          eligible,
          ineligibleReason,
          mpStatus,
          mpStatusDetail,
          mpPaymentMethodId: mpMethodId,
          mpPaymentTypeId: mpTypeId,
          mpDateApproved: windowInfo.approvedAt,
          daysElapsed: windowInfo.daysElapsed,
          daysRemaining: windowInfo.daysRemaining,
          within180Days: windowInfo.withinWindow,
        }
      } catch (err: any) {
        return {
          ...baseLeg,
          ineligibleReason: `Não foi possível consultar este pagamento no Mercado Pago: ${err?.message || "erro de rede"}`,
        }
      }
    }),
  )

  // If external MP refunds were just synced, refresh the existing refunds list and cancel order if 100% refunded
  if (anyExternalRefundSynced) {
    const { data: refreshedRefunds } = await admin
      .from("return_refunds")
      .select(`
        id, return_request_id, amount, refund_type, status, payment_provider, payment_method,
        mp_payment_id, mp_refund_id, mp_refund_status, idempotency_key,
        initiated_by_role, admin_reason, error_message, created_at
      `)
      .eq("order_id", order.id)
      .eq("partner_id", params.partnerId)
      .order("created_at", { ascending: false })

    if (Array.isArray(refreshedRefunds)) {
      dbRefunds.length = 0
      dbRefunds.push(
        ...refreshedRefunds.map((r: any) => ({
          id: r.id,
          return_request_id: r.return_request_id || null,
          amount: roundMoney(r.amount),
          refund_type: String(r.refund_type || "partial"),
          status: String(r.status || "PENDING"),
          payment_provider: r.payment_provider || null,
          payment_method: r.payment_method || null,
          mp_payment_id: r.mp_payment_id || null,
          mp_refund_id: r.mp_refund_id || null,
          mp_refund_status: r.mp_refund_status || null,
          initiated_by_role: String(r.initiated_by_role || "seller"),
          admin_reason: r.admin_reason || null,
          error_message: r.error_message || null,
          created_at: r.created_at,
        })),
      )
    }

    if (shouldAutoCancelFromExternalSync && order.situation !== "cancelled") {
      await admin
        .from("orders")
        .update({ situation: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", order.id)
        .eq("partner_id", params.partnerId)
    }
  }

  // Evaluate manual/direct payment legs using existing DB manual refunds
  const manualRefundedMap = allocateExistingManualRefundsToLegs(
    manualExtracted,
    rawRefundRows.map((r: any) => ({
      status: String(r.status || ""),
      amount: Number(r.amount || 0),
      mp_payment_id: r.mp_payment_id || null,
      payment_method: r.payment_method || null,
      idempotency_key: r.idempotency_key || null,
    })),
  )

  const evaluatedManualLegs: AvailableOrderRefundLeg[] = manualExtracted.map((leg) => {
    const alreadyRefunded = roundMoney(manualRefundedMap.get(leg.legKey) || 0)
    const remaining = roundMoney(Math.max(0, leg.paidAmount - alreadyRefunded))
    const eligible = !hasInFlightRefund && remaining > 0.009
    return {
      legKey: leg.legKey,
      kind: "manual",
      label: leg.label,
      paymentMethod: leg.paymentMethod,
      provider: leg.provider || "Manual",
      mpPaymentId: null,
      paidAmount: leg.paidAmount,
      alreadyRefundedAmount: alreadyRefunded,
      remainingRefundableAmount: remaining,
      eligible,
      ineligibleReason: hasInFlightRefund
        ? "Há um reembolso em andamento para este pedido."
        : remaining <= 0.009
          ? "Este meio de pagamento já foi 100% reembolsado."
          : null,
      mpStatus: null,
      mpStatusDetail: null,
      mpPaymentMethodId: null,
      mpPaymentTypeId: null,
      mpDateApproved: null,
      daysElapsed: null,
      daysRemaining: null,
      within180Days: true,
      financeAccountId: leg.financeAccountId,
    }
  })

  const allLegs: AvailableOrderRefundLeg[] = [...evaluatedMpLegs, ...evaluatedManualLegs]

  const sumLegsPaid = roundMoney(allLegs.reduce((s, l) => s + l.paidAmount, 0))
  const orderTotalPaid = roundMoney(Math.max(sumLegsPaid, getOrderAmountPaid(order)))
  const orderTotalAlreadyRefunded = roundMoney(
    allLegs.reduce((s, l) => s + l.alreadyRefundedAmount, 0),
  )
  const totalMpRemaining = roundMoney(
    evaluatedMpLegs.reduce((s, l) => s + (l.eligible ? l.remainingRefundableAmount : 0), 0),
  )
  const totalManualRemaining = roundMoney(
    evaluatedManualLegs.reduce((s, l) => s + (l.eligible ? l.remainingRefundableAmount : 0), 0),
  )
  const orderRemainingRefundable = roundMoney(totalMpRemaining + totalManualRemaining)

  const eligible = !hasInFlightRefund && allLegs.some((l) => l.eligible && l.remainingRefundableAmount > 0.009)

  let ineligibleReason: string | null = null
  if (!eligible) {
    if (hasInFlightRefund) {
      ineligibleReason =
        "Já existe um reembolso em andamento para este pedido. Aguarde a finalização antes de tentar novamente."
    } else if (allLegs.length === 0) {
      ineligibleReason = "Este pedido não possui pagamentos confirmados disponíveis para reembolso."
    } else if (orderRemainingRefundable <= 0.009) {
      ineligibleReason =
        allLegs.find((l) => l.ineligibleReason)?.ineligibleReason ||
        "Todos os meios de pagamento deste pedido já foram 100% reembolsados."
    }
  }

  const suggestedAmount =
    itemsNetSum > 0
      ? roundMoney(Math.min(itemsNetSum, orderRemainingRefundable))
      : orderRemainingRefundable

  return {
    preflight: {
      eligible,
      ineligibleReason,
      orderId: order.id,
      orderNumber,
      returnRequestId: rawReturnRequest?.id || null,
      returnCode: getReturnShortCode(rawReturnRequest?.id),
      partnerId: params.partnerId,
      storeId,
      storeName,
      customerName,
      buyerUserId,
      legs: allLegs,
      orderTotalPaid,
      orderTotalAlreadyRefunded,
      orderRemainingRefundable,
      totalMpRemaining,
      totalManualRemaining,
      suggestedAmount,
      hasInFlightRefund,
      smtp2goConfigured: isSmtp2goConfigured(),
      existingRefunds: dbRefunds,
    },
    accessToken,
    rawOrder: order,
    rawReturnRequest,
  }
}

// ============================================================================
// 1. PRE-FLIGHT CHECK (Seller with orders.can_refund)
// ============================================================================

export async function getSellerOrderMpRefundPreflightAction(
  input: z.infer<typeof preflightInputSchema>,
): Promise<ActionResult<SellerOrderMpRefundPreflight>> {
  try {
    const user = await requireUser()
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)

    const parsed = preflightInputSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados inválidos para consultar o reembolso.",
      }
    }

    const { partnerId, orderId, returnRequestId } = parsed.data
    await requirePermission(partnerId, "orders", "can_refund", user)

    const built = await buildSellerOrderPreflight({
      partnerId,
      orderId,
      returnRequestId: returnRequestId || null,
    })

    if (!built) {
      return { success: false, error: "Pedido não encontrado ou não pertence a esta conta." }
    }

    if (built.preflight.storeId) {
      await requireStorePermission(built.preflight.storeId, partnerId, "orders", "can_refund")
    }

    return { success: true, data: built.preflight }
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Erro ao verificar elegibilidade para reembolso.",
    }
  }
}

// ============================================================================
// 2. REQUEST 6-DIGIT OTP VIA SMTP2GO (Locks exact per-leg amounts in DB)
// ============================================================================

export async function requestSellerOrderRefundOtpAction(
  input: z.infer<typeof requestOtpSchema>,
): Promise<ActionResult<RequestSellerOrderRefundOtpResult>> {
  try {
    const user = await requireUser()
    await requireRateLimit(RateLimitCategory.SELLER_REFUND_OTP_REQUEST)

    const parsed = requestOtpSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados inválidos para solicitar código de reembolso.",
      }
    }

    if (!isSmtp2goConfigured()) {
      return {
        success: false,
        error: "Serviço de e-mail (SMTP2GO) não está configurado no servidor no momento.",
      }
    }

    const { partnerId, orderId, returnRequestId, legs, reason } = parsed.data
    await requirePermission(partnerId, "orders", "can_refund", user)

    const built = await buildSellerOrderPreflight({
      partnerId,
      orderId,
      returnRequestId: returnRequestId || null,
    })

    if (!built) {
      return { success: false, error: "Pedido não encontrado ou não pertence a esta conta." }
    }

    const { preflight } = built
    if (preflight.storeId) {
      await requireStorePermission(preflight.storeId, partnerId, "orders", "can_refund")
    }

    if (!preflight.eligible) {
      return {
        success: false,
        error: preflight.ineligibleReason || "Este pedido não possui saldo elegível para reembolso.",
      }
    }

    const planValidation = validateMultiLegRefundPlan({
      requestedLegs: legs,
      availableLegs: preflight.legs,
    })

    if (!planValidation.valid) {
      return {
        success: false,
        error: planValidation.error || "Valores de reembolso inválidos.",
      }
    }

    const sellerContact = await resolveSellerContact(user.id, user.email)
    if (!sellerContact.email) {
      return {
        success: false,
        error: "Não foi possível identificar o e-mail da sua conta para envio do código de segurança.",
      }
    }

    const { ip, userAgent } = await getRequestClientMeta()
    const challengeId = randomUUID()
    const otpCode = generateSixDigitOtp()
    const codeHash = hashRefundOtpCode(challengeId, otpCode)
    const expiresAt = new Date(
      Date.now() + SUPER_ADMIN_REFUND_OTP_TTL_MINUTES * 60 * 1000,
    ).toISOString()

    const emailLegLines: RefundEmailLegLine[] = planValidation.lockedLegs.map((l) => ({
      kind: l.kind,
      label: l.label,
      amount: l.amount,
      mpPaymentId: l.mpPaymentId,
    }))

    const adminDb = getAdminClient()

    // 1. Persist challenge BEFORE sending the OTP email so we never send a dead/unusable code
    //    if the database insert fails.
    await adminDb
      .from("seller_refund_verifications")
      .update({ invalidated_at: new Date().toISOString() })
      .eq("seller_user_id", user.id)
      .eq("order_id", orderId)
      .is("consumed_at", null)
      .is("invalidated_at", null)

    const { error: insertErr } = await adminDb.from("seller_refund_verifications").insert({
      id: challengeId,
      seller_user_id: user.id,
      partner_id: partnerId,
      store_id: preflight.storeId,
      order_id: orderId,
      return_request_id: preflight.returnRequestId,
      refund_type: planValidation.overallRefundType,
      amount: planValidation.totalAmount,
      refund_plan: planValidation.lockedLegs,
      reason,
      code_hash: codeHash,
      sent_to_email: sellerContact.email,
      attempts: 0,
      max_attempts: SUPER_ADMIN_REFUND_OTP_MAX_ATTEMPTS,
      expires_at: expiresAt,
      ip_address: ip,
      user_agent: userAgent,
    })

    if (insertErr) {
      SecureLogger.error("[SELLER_MP_REFUND] Failed to persist OTP challenge", {
        orderId,
        partnerId,
        code: insertErr.code,
        details: insertErr.details,
        error: insertErr.message,
      })
      const detail = insertErr.code ? ` (${insertErr.code}: ${insertErr.message})` : ` (${insertErr.message})`
      return {
        success: false,
        error: `Erro ao registrar o desafio de segurança no banco de dados${detail}.`,
      }
    }

    // 2. Now that the challenge is safely persisted, send the 6-digit OTP via SMTP2GO
    const emailRes = await SMTP2GOService.sendEmail({
      to: [
        {
          email: sellerContact.email,
          name: sellerContact.name || preflight.storeName,
        },
      ],
      subject: `[Dudit] Código ${otpCode} — Confirmação de Reembolso ${formatBRL(planValidation.totalAmount)} (Pedido #${preflight.orderNumber})`,
      html: getSellerRefundOtpEmailHtml({
        code: otpCode,
        expirationMinutes: SUPER_ADMIN_REFUND_OTP_TTL_MINUTES,
        orderNumber: preflight.orderNumber,
        returnCode: preflight.returnCode,
        storeName: preflight.storeName,
        customerName: preflight.customerName,
        refundType: planValidation.overallRefundType,
        amount: planValidation.totalAmount,
        legs: emailLegLines,
        reason,
        sellerName: sellerContact.name,
        sellerEmail: sellerContact.email,
        ipAddress: ip,
      }),
      text: getSellerRefundOtpEmailText({
        code: otpCode,
        expirationMinutes: SUPER_ADMIN_REFUND_OTP_TTL_MINUTES,
        orderNumber: preflight.orderNumber,
        returnCode: preflight.returnCode,
        storeName: preflight.storeName,
        customerName: preflight.customerName,
        refundType: planValidation.overallRefundType,
        amount: planValidation.totalAmount,
        legs: emailLegLines,
        reason,
        sellerName: sellerContact.name,
        sellerEmail: sellerContact.email,
        ipAddress: ip,
      }),
      userId: user.id,
    })

    if (!emailRes.success) {
      // Roll back the persisted challenge so it cannot be reused if email delivery failed
      await adminDb
        .from("seller_refund_verifications")
        .update({ invalidated_at: new Date().toISOString() })
        .eq("id", challengeId)

      SecureLogger.error("[SELLER_MP_REFUND] SMTP2GO OTP email failed", {
        orderId,
        partnerId,
        userId: user.id,
        error: emailRes.error?.message,
      })
      return {
        success: false,
        error: `Não foi possível enviar o código de segurança para o seu e-mail (${emailRes.error?.message || "falha no envio"}). Tente novamente em instantes.`,
      }
    }

    return {
      success: true,
      data: {
        challengeId,
        maskedEmail: maskEmailForDisplay(sellerContact.email),
        expiresAt,
        amount: planValidation.totalAmount,
        refundType: planValidation.overallRefundType,
        legs: planValidation.lockedLegs,
        hasMpLegs: planValidation.hasMpLegs,
        hasManualLegs: planValidation.hasManualLegs,
      },
    }
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Erro ao enviar código de segurança.",
    }
  }
}

// ============================================================================
// 3. CONFIRM PASSWORD + OTP + CHECKBOX + PHRASE & EXECUTE MULTI-LEG REFUND
// ============================================================================

export async function executeSellerOrderMpRefundAction(
  input: z.infer<typeof executeRefundSchema>,
): Promise<ActionResult<ExecuteSellerOrderMpRefundResult>> {
  const adminDb = getAdminClient()
  let activeProcessingRefundId: string | null = null

  try {
    const user = await requireUser()
    await requireRateLimit(RateLimitCategory.REFUND_EXECUTE)

    const parsed = executeRefundSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados de confirmação inválidos.",
      }
    }

    const { partnerId, challengeId, otpCode, password, confirmationPhrase } = parsed.data
    const access = await requirePermission(partnerId, "orders", "can_refund", user)

    if (confirmationPhrase.toUpperCase() !== SUPER_ADMIN_REFUND_CONFIRMATION_PHRASE) {
      return {
        success: false,
        error: `Digite exatamente "${SUPER_ADMIN_REFUND_CONFIRMATION_PHRASE}" para confirmar o estorno.`,
      }
    }

    const { ip, userAgent } = await getRequestClientMeta()

    // 1. Verify authenticated seller's password via isolated Supabase Auth check
    const sellerContact = await resolveSellerContact(user.id, user.email)
    if (!sellerContact.email) {
      return { success: false, error: "E-mail do vendedor não identificado." }
    }

    const passwordCheck = await verifyUserPassword(sellerContact.email, password)
    if (!passwordCheck.success) {
      SecureLogger.warn("[SELLER_MP_REFUND] Password verification failed", {
        userId: user.id,
        partnerId,
        challengeId,
        ip,
      })
      return { success: false, error: "Senha incorreta. Operação bloqueada." }
    }

    // 2. Fetch and validate OTP challenge bound strictly to this seller + partner
    const { data: challenge, error: challengeErr } = await adminDb
      .from("seller_refund_verifications")
      .select("*")
      .eq("id", challengeId)
      .eq("seller_user_id", user.id)
      .eq("partner_id", partnerId)
      .maybeSingle()

    if (challengeErr || !challenge) {
      return {
        success: false,
        error: "Código de verificação não encontrado. Solicite um novo código.",
      }
    }

    const nowIso = new Date().toISOString()

    if (challenge.consumed_at) {
      return {
        success: false,
        error: "Este código de verificação já foi utilizado. Solicite um novo código se necessário.",
      }
    }

    if (challenge.invalidated_at) {
      return {
        success: false,
        error: "Este código de verificação foi invalidado. Solicite um novo código.",
      }
    }

    if (new Date(challenge.expires_at).getTime() <= Date.now()) {
      await adminDb
        .from("seller_refund_verifications")
        .update({ invalidated_at: nowIso })
        .eq("id", challengeId)
        .is("consumed_at", null)
      return {
        success: false,
        error: "O código de verificação expirou. Solicite um novo código.",
      }
    }

    if (challenge.attempts >= challenge.max_attempts) {
      await adminDb
        .from("seller_refund_verifications")
        .update({ invalidated_at: nowIso })
        .eq("id", challengeId)
        .is("consumed_at", null)
      return {
        success: false,
        error: "Limite máximo de tentativas excedido para este código. Solicite um novo código.",
      }
    }

    // Constant-time OTP verification
    const otpValid = verifyRefundOtpCode(challengeId, otpCode, challenge.code_hash)
    if (!otpValid) {
      const nextAttempts = Number(challenge.attempts || 0) + 1
      const exhausted =
        nextAttempts >= Number(challenge.max_attempts || SUPER_ADMIN_REFUND_OTP_MAX_ATTEMPTS)

      await adminDb
        .from("seller_refund_verifications")
        .update({
          attempts: nextAttempts,
          ...(exhausted ? { invalidated_at: nowIso } : {}),
        })
        .eq("id", challengeId)

      const remaining = Math.max(0, Number(challenge.max_attempts) - nextAttempts)
      return {
        success: false,
        error: exhausted
          ? "Código incorreto. Limite de tentativas atingido — solicite um novo código."
          : `Código de verificação incorreto. Restam ${remaining} tentativa(s).`,
      }
    }

    // 3. Atomically consume the OTP challenge (prevents concurrent reuse / replay)
    const { data: consumedChallenge, error: consumeErr } = await adminDb
      .from("seller_refund_verifications")
      .update({ consumed_at: nowIso })
      .eq("id", challengeId)
      .eq("seller_user_id", user.id)
      .eq("partner_id", partnerId)
      .is("consumed_at", null)
      .is("invalidated_at", null)
      .gt("expires_at", nowIso)
      .lt("attempts", challenge.max_attempts)
      .select("*")
      .maybeSingle()

    if (consumeErr || !consumedChallenge) {
      return {
        success: false,
        error: "Este código já foi consumido por outra requisição ou expirou.",
      }
    }

    // 4. Use ONLY the locked payload stored in the verified challenge row
    const lockedOrderId = String(consumedChallenge.order_id)
    const lockedReturnRequestId = consumedChallenge.return_request_id
      ? String(consumedChallenge.return_request_id)
      : null
    const lockedReason = String(consumedChallenge.reason).trim()
    const lockedPlanRaw = Array.isArray(consumedChallenge.refund_plan)
      ? (consumedChallenge.refund_plan as LockedRefundLeg[])
      : []

    if (lockedPlanRaw.length === 0) {
      return {
        success: false,
        error: "Plano de reembolso vazio ou inválido. Solicite um novo código.",
      }
    }

    // 5. Re-run live preflight + store permission check right before execution
    const built = await buildSellerOrderPreflight({
      partnerId,
      orderId: lockedOrderId,
      returnRequestId: lockedReturnRequestId,
    })

    if (!built) {
      return {
        success: false,
        error: "Não foi possível validar o pedido para executar o reembolso.",
      }
    }

    const { preflight, accessToken, rawOrder, rawReturnRequest } = built
    if (preflight.storeId) {
      await requireStorePermission(preflight.storeId, partnerId, "orders", "can_refund")
    }

    const revalidation = validateMultiLegRefundPlan({
      requestedLegs: lockedPlanRaw.map((l) => ({ legKey: l.legKey, amount: l.amount })),
      availableLegs: preflight.legs,
    })

    if (!revalidation.valid) {
      return {
        success: false,
        error: revalidation.error || "Os saldos disponíveis para reembolso mudaram. Atualize e tente novamente.",
      }
    }

    const availableLegMap = new Map(preflight.legs.map((l) => [l.legKey, l]))
    const executedAt = new Date().toISOString()
    const legResults: ExecutedRefundLegResult[] = []

    // Fetch partner financial capability & active MP account once
    let hasFinancial = false
    let mpFinanceAccountId: string | null = null
    try {
      const capabilities = await getPartnerCapabilities(partnerId, {
        storeId: preflight.storeId,
      })
      hasFinancial = capabilities.hasFinancial
      if (hasFinancial) {
        const { data: mpAcc } = await adminDb
          .from("finance_accounts")
          .select("id")
          .eq("partner_id", partnerId)
          .eq("integration_source", "mercadopago")
          .eq("is_active", true)
          .maybeSingle()
        mpFinanceAccountId = mpAcc?.id || null
      }
    } catch {
      hasFinancial = false
    }

    // 6. Execute each locked leg sequentially (MP legs first, then Manual legs)
    for (const lockedLeg of revalidation.lockedLegs) {
      const liveLeg = availableLegMap.get(lockedLeg.legKey)
      if (!liveLeg) continue

      if (lockedLeg.kind === "mercadopago") {
        if (!accessToken || !lockedLeg.mpPaymentId) {
          legResults.push({
            legKey: lockedLeg.legKey,
            kind: "mercadopago",
            label: lockedLeg.label,
            amount: lockedLeg.amount,
            refundId: null,
            mpPaymentId: lockedLeg.mpPaymentId,
            mpRefundId: null,
            status: "failed",
            error: "Autorização OAuth do Mercado Pago indisponível.",
          })
          continue
        }

        // Acquire DB mutex for this MP leg
        const idempotencyKey = `seller-mp-refund:${challengeId}:${lockedLeg.legKey}`
        const { data: refundRow, error: refundInsertErr } = await adminDb
          .from("return_refunds")
          .insert({
            return_request_id: lockedReturnRequestId,
            partner_id: partnerId,
            order_id: preflight.orderId,
            customer_id: rawReturnRequest?.customer_id || rawOrder.customer_id || null,
            store_id: preflight.storeId,
            amount: lockedLeg.amount,
            refund_type: lockedLeg.refundType,
            status: "PROCESSING",
            payment_provider: "Mercado Pago",
            payment_method: lockedLeg.paymentMethod || "Mercado Pago",
            mp_payment_id: lockedLeg.mpPaymentId,
            idempotency_key: idempotencyKey,
            initiated_by_role: "seller",
            admin_reason: lockedReason,
            created_by: user.id,
          })
          .select("id")
          .single()

        if (refundInsertErr || !refundRow) {
          legResults.push({
            legKey: lockedLeg.legKey,
            kind: "mercadopago",
            label: lockedLeg.label,
            amount: lockedLeg.amount,
            refundId: null,
            mpPaymentId: lockedLeg.mpPaymentId,
            mpRefundId: null,
            status: "failed",
            error:
              refundInsertErr?.code === "23505"
                ? "Já existe um reembolso em andamento ou duplicado para este pagamento."
                : "Falha ao registrar o reembolso no banco.",
          })
          continue
        }

        activeProcessingRefundId = refundRow.id

        const mpBody = buildMercadoPagoRefundPayload({
          refundType: lockedLeg.refundType,
          amount: lockedLeg.amount,
          mpTransactionAmount: liveLeg.paidAmount,
          mpAlreadyRefundedAmount: liveLeg.alreadyRefundedAmount,
        })

        let mpResponse: Response
        let mpPayload: any = {}
        try {
          mpResponse = await fetch(
            `https://api.mercadopago.com/v1/payments/${encodeURIComponent(lockedLeg.mpPaymentId)}/refunds`,
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${accessToken}`,
                "Content-Type": "application/json",
                "X-Idempotency-Key": `seller-mp-refund-${refundRow.id}`,
                "X-Render-In-Process-Refunds": "true",
              },
              body: JSON.stringify(mpBody),
              signal: AbortSignal.timeout(20_000),
            },
          )
          mpPayload = await mpResponse.json().catch(() => ({}))
        } catch (netErr: any) {
          const msg = `Erro de comunicação com o Mercado Pago: ${netErr?.message || "timeout"}`
          await adminDb
            .from("return_refunds")
            .update({
              status: "FAILED",
              error_message: msg,
              updated_at: new Date().toISOString(),
            })
            .eq("id", refundRow.id)
            .eq("status", "PROCESSING")
          activeProcessingRefundId = null

          legResults.push({
            legKey: lockedLeg.legKey,
            kind: "mercadopago",
            label: lockedLeg.label,
            amount: lockedLeg.amount,
            refundId: refundRow.id,
            mpPaymentId: lockedLeg.mpPaymentId,
            mpRefundId: null,
            status: "failed",
            error: msg,
          })
          continue
        }

        if (!mpResponse.ok) {
          const humanizedError = humanizeMercadoPagoRefundError(mpResponse.status, mpPayload)
          await adminDb
            .from("return_refunds")
            .update({
              status: "FAILED",
              mp_refund_status: String(mpPayload?.status || "rejected"),
              error_message: humanizedError,
              updated_at: new Date().toISOString(),
            })
            .eq("id", refundRow.id)
            .eq("status", "PROCESSING")
          activeProcessingRefundId = null

          legResults.push({
            legKey: lockedLeg.legKey,
            kind: "mercadopago",
            label: lockedLeg.label,
            amount: lockedLeg.amount,
            refundId: refundRow.id,
            mpPaymentId: lockedLeg.mpPaymentId,
            mpRefundId: null,
            status: "failed",
            error: humanizedError,
          })
          continue
        }

        const mpRefundId = mpPayload?.id ? String(mpPayload.id) : null
        const rawMpStatus = String(mpPayload?.status || "").toLowerCase()
        const isApproved = rawMpStatus === "approved"
        const isInProcess = rawMpStatus === "in_process" || rawMpStatus === "pending"

        if (!mpRefundId || (!isApproved && !isInProcess)) {
          const rejectedMsg =
            mpPayload?.message ||
            `O Mercado Pago retornou status "${rawMpStatus || "desconhecido"}" sem confirmar o estorno.`
          await adminDb
            .from("return_refunds")
            .update({
              status: "FAILED",
              mp_refund_id: mpRefundId,
              mp_refund_status: rawMpStatus || "unknown",
              error_message: rejectedMsg,
              updated_at: new Date().toISOString(),
            })
            .eq("id", refundRow.id)
            .eq("status", "PROCESSING")
          activeProcessingRefundId = null

          legResults.push({
            legKey: lockedLeg.legKey,
            kind: "mercadopago",
            label: lockedLeg.label,
            amount: lockedLeg.amount,
            refundId: refundRow.id,
            mpPaymentId: lockedLeg.mpPaymentId,
            mpRefundId,
            status: "failed",
            error: rejectedMsg,
          })
          continue
        }

        // Persist confirmed MP refund
        await adminDb
          .from("return_refunds")
          .update({
            status: isApproved ? "APPROVED" : "PROCESSING",
            mp_refund_id: mpRefundId,
            mp_refund_status: rawMpStatus,
            error_message: isInProcess
              ? "Reembolso aceito e em processamento assíncrono no Mercado Pago (Pix/Banco Central)."
              : null,
            updated_at: executedAt,
          })
          .eq("id", refundRow.id)

        activeProcessingRefundId = null

        // Record idempotent ERP expense on MP finance account
        if (hasFinancial && mpFinanceAccountId) {
          try {
            const txRef = `seller-order-mp-refund:${refundRow.id}`
            const { data: existingTx } = await adminDb
              .from("transactions")
              .select("id")
              .eq("partner_id", partnerId)
              .eq("reference_note", txRef)
              .maybeSingle()

            if (!existingTx) {
              const { data: insertedTx } = await adminDb
                .from("transactions")
                .insert({
                  partner_id: partnerId,
                  store_id: preflight.storeId,
                  account_id: mpFinanceAccountId,
                  customer_id: rawReturnRequest?.customer_id || rawOrder.customer_id || null,
                  contact_type: "customer",
                  transaction_type: "expense",
                  category: "Reembolso",
                  description: `Reembolso ${lockedLeg.label} — Pedido #${preflight.orderNumber}${preflight.returnCode ? ` (${preflight.returnCode})` : ""}`,
                  amount: lockedLeg.amount,
                  original_amount: lockedLeg.amount,
                  paid_amount: lockedLeg.amount,
                  status: "paid",
                  payment_type: "Mercado Pago",
                  origin: "marketplace",
                  kind: "refund",
                  refund_kind: "return",
                  due_date: executedAt.slice(0, 10),
                  payment_date: executedAt,
                  transaction_date: executedAt,
                  reference_note: txRef,
                  idempotency_key: txRef,
                  created_by_user_id: user.id,
                })
                .select("id")
                .maybeSingle()

              if (insertedTx?.id) {
                await adminDb
                  .from("return_refunds")
                  .update({ financial_transaction_id: insertedTx.id })
                  .eq("id", refundRow.id)
              }

              await adminDb.rpc("apply_account_balance_delta", {
                p_account_id: mpFinanceAccountId,
                p_partner_id: partnerId,
                p_delta: -lockedLeg.amount,
              })
            }
          } catch (finErr) {
            SecureLogger.error("[SELLER_MP_REFUND] MP leg financial ledger sync failed", {
              refundId: refundRow.id,
              error: finErr instanceof Error ? finErr.message : String(finErr),
            })
          }
        }

        legResults.push({
          legKey: lockedLeg.legKey,
          kind: "mercadopago",
          label: lockedLeg.label,
          amount: lockedLeg.amount,
          refundId: refundRow.id,
          mpPaymentId: lockedLeg.mpPaymentId,
          mpRefundId,
          status: isApproved ? "approved" : "in_process",
        })
      } else {
        // Manual / Direct payment leg (Dinheiro, Pix direto, Maquininha externa, etc.)
        const idempotencyKey = `seller-manual-refund:${challengeId}:${lockedLeg.legKey}`
        const { data: manualRow, error: manualInsertErr } = await adminDb
          .from("return_refunds")
          .insert({
            return_request_id: lockedReturnRequestId,
            partner_id: partnerId,
            order_id: preflight.orderId,
            customer_id: rawReturnRequest?.customer_id || rawOrder.customer_id || null,
            store_id: preflight.storeId,
            amount: lockedLeg.amount,
            refund_type: lockedLeg.refundType,
            status: "MANUAL",
            payment_provider: "Manual",
            payment_method: lockedLeg.paymentMethod,
            mp_payment_id: null,
            idempotency_key: idempotencyKey,
            initiated_by_role: "seller",
            admin_reason: lockedReason,
            created_by: user.id,
          })
          .select("id")
          .single()

        if (manualInsertErr || !manualRow) {
          legResults.push({
            legKey: lockedLeg.legKey,
            kind: "manual",
            label: lockedLeg.label,
            amount: lockedLeg.amount,
            refundId: null,
            mpPaymentId: null,
            mpRefundId: null,
            status: "failed",
            error: "Falha ao registrar o reembolso manual no banco.",
          })
          continue
        }

        // Record idempotent ERP expense for manual leg if financial module is active
        if (hasFinancial) {
          try {
            const targetAccountId = lockedLeg.financeAccountId || rawOrder.finance_account_id || null
            const txRef = `seller-order-manual-refund:${manualRow.id}`
            const { data: existingTx } = await adminDb
              .from("transactions")
              .select("id")
              .eq("partner_id", partnerId)
              .eq("reference_note", txRef)
              .maybeSingle()

            if (!existingTx) {
              const { data: insertedTx } = await adminDb
                .from("transactions")
                .insert({
                  partner_id: partnerId,
                  store_id: preflight.storeId,
                  account_id: targetAccountId,
                  customer_id: rawReturnRequest?.customer_id || rawOrder.customer_id || null,
                  contact_type: "customer",
                  transaction_type: "expense",
                  category: "Reembolso",
                  description: `Reembolso manual (${lockedLeg.label}) — Pedido #${preflight.orderNumber}${preflight.returnCode ? ` (${preflight.returnCode})` : ""}`,
                  amount: lockedLeg.amount,
                  original_amount: lockedLeg.amount,
                  paid_amount: lockedLeg.amount,
                  status: "paid",
                  payment_type: lockedLeg.paymentMethod,
                  origin: "erp",
                  kind: "refund",
                  refund_kind: "return",
                  due_date: executedAt.slice(0, 10),
                  payment_date: executedAt,
                  transaction_date: executedAt,
                  reference_note: txRef,
                  idempotency_key: txRef,
                  created_by_user_id: user.id,
                })
                .select("id")
                .maybeSingle()

              if (insertedTx?.id) {
                await adminDb
                  .from("return_refunds")
                  .update({ financial_transaction_id: insertedTx.id })
                  .eq("id", manualRow.id)
              }

              if (targetAccountId) {
                await adminDb.rpc("apply_account_balance_delta", {
                  p_account_id: targetAccountId,
                  p_partner_id: partnerId,
                  p_delta: -lockedLeg.amount,
                })
              }
            }
          } catch (finErr) {
            SecureLogger.error("[SELLER_MP_REFUND] Manual leg financial ledger sync failed", {
              refundId: manualRow.id,
              error: finErr instanceof Error ? finErr.message : String(finErr),
            })
          }
        }

        legResults.push({
          legKey: lockedLeg.legKey,
          kind: "manual",
          label: lockedLeg.label,
          amount: lockedLeg.amount,
          refundId: manualRow.id,
          mpPaymentId: null,
          mpRefundId: null,
          status: "manual",
        })
      }
    }

    const succeededLegs = legResults.filter((r) => r.status !== "failed")
    const failedLegs = legResults.filter((r) => r.status === "failed")

    if (succeededLegs.length === 0) {
      return {
        success: false,
        error: failedLegs[0]?.error || "Não foi possível processar o reembolso.",
      }
    }

    const totalSucceededAmount = roundMoney(succeededLegs.reduce((s, l) => s + l.amount, 0))
    const totalSucceededMpAmount = roundMoney(
      succeededLegs.filter((l) => l.kind === "mercadopago").reduce((s, l) => s + l.amount, 0),
    )

    // 7. Smart auto-cancel: ONLY cancel order when total refunded across ALL methods >= total paid on the order!
    const totalRefundedAcrossOrderAfter = roundMoney(
      preflight.orderTotalAlreadyRefunded + totalSucceededAmount,
    )
    const isFullOrderRefunded = shouldCancelOrderAfterRefund({
      totalOrderPaid: preflight.orderTotalPaid,
      totalRefundedAcrossOrderAfter,
    })

    let orderCancelled = false
    if (isFullOrderRefunded && rawOrder.situation !== "cancelled") {
      const { error: cancelOrderErr } = await adminDb
        .from("orders")
        .update({
          situation: "cancelled",
          updated_at: executedAt,
        })
        .eq("id", preflight.orderId)
        .eq("partner_id", partnerId)

      if (!cancelOrderErr) {
        orderCancelled = true
      }
    }

    // Reconcile pending ERP settlements if MP legs were refunded
    if (hasFinancial && totalSucceededMpAmount > 0) {
      try {
        const { cancelPendingSettlementsForOrder, reduceFutureSettlementsForRefund } =
          await import("@/lib/services/transaction.service")
        const reconcileKey = `seller-mp-refund:${challengeId}`
        const reconcileReason = preflight.returnCode
          ? `Reembolso (Vendedor) ${preflight.returnCode}`
          : `Reembolso (Vendedor) Pedido #${preflight.orderNumber}`

        if (isFullOrderRefunded) {
          await cancelPendingSettlementsForOrder({
            supabase: adminDb,
            partnerId,
            orderId: preflight.orderId,
            orderNumber: preflight.orderNumber,
            reason: reconcileReason,
            reconcileKey,
            actorUserId: user.id,
          })
        } else {
          await reduceFutureSettlementsForRefund({
            supabase: adminDb,
            partnerId,
            orderId: preflight.orderId,
            orderNumber: preflight.orderNumber,
            refundAmount: totalSucceededMpAmount,
            reason: reconcileReason,
            reconcileKey,
            actorUserId: user.id,
          })
        }
      } catch (finErr) {
        SecureLogger.error("[SELLER_MP_REFUND] Settlement reconciliation failed (non-blocking)", {
          orderId: preflight.orderId,
          error: finErr instanceof Error ? finErr.message : String(finErr),
        })
      }
    }

    // 8. Update return_requests if linked to a return request
    if (lockedReturnRequestId && rawReturnRequest) {
      const previousRefundAmount = roundMoney(rawReturnRequest.refund_amount || 0)

      // If there were legacy PENDING/FAILED Mercado Pago placeholder rows created before
      // the real OTP+password refund flow, mark them superseded so the UI stays clean.
      if (totalSucceededMpAmount > 0) {
        await adminDb
          .from("return_refunds")
          .update({
            status: "FAILED",
            error_message: "Substituído por reembolso real confirmado via Mercado Pago.",
            updated_at: executedAt,
          })
          .eq("return_request_id", lockedReturnRequestId)
          .eq("partner_id", partnerId)
          .is("mp_payment_id", null)
          .is("mp_refund_id", null)
          .in("status", ["PENDING", "FAILED"])
          .ilike("payment_method", "%mercado%")
      }

      // Reconcile the return's refund_amount from the actual successful refund rows.
      // `refund_amount` may already contain a pending target/previous value, so
      // summing `previousRefundAmount + totalSucceededAmount` double-counted it.
      const { data: validRefundRows } = await adminDb
        .from("return_refunds")
        .select("amount, status")
        .eq("return_request_id", lockedReturnRequestId)
        .eq("partner_id", partnerId)

      const validRefundStatuses = new Set([
        "APPROVED",
        "PROCESSING",
        "MANUAL",
        "COMPLETED",
        "SUCCEEDED",
        "PAID",
      ])
      const reconciledRefundAmount = roundMoney(
        (validRefundRows || [])
          .filter((r: any) => validRefundStatuses.has(String(r.status || "").toUpperCase()))
          .reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0),
      )
      const nextTotalRefundOnReturn = reconciledRefundAmount > 0
        ? reconciledRefundAmount
        : roundMoney(previousRefundAmount + totalSucceededAmount)
      const methodsUsed = Array.from(new Set(succeededLegs.map((l) => l.label))).join(" + ")

      await adminDb
        .from("return_requests")
        .update({
          status: "RESOLVED",
          approved_resolution: "refund",
          resolution_type: "refund",
          refund_amount: nextTotalRefundOnReturn,
          refund_payment_method: methodsUsed || "Mercado Pago",
          resolved_at: executedAt,
          updated_by: user.id,
          updated_at: executedAt,
        })
        .eq("id", lockedReturnRequestId)
        .eq("partner_id", partnerId)
    }

    // 9. Save detailed per-leg breakdown in Order History (`audit_logs` -> visible to BOTH Seller & Customer!)
    const effectiveOverallType: "full" | "partial" = isFullOrderRefunded ? "full" : "partial"
    const refundTypeLabel = effectiveOverallType === "full" ? "integral" : "parcial"
    const actorDisplayName = sellerContact.name || sellerContact.email || preflight.storeName

    const legHistoryLines = succeededLegs.map((l) => {
      if (l.kind === "mercadopago") {
        const st = l.status === "in_process" ? "em processamento (Pix)" : "aprovado MP"
        return `• ${l.label}: ${formatBRL(l.amount)} (${st}${l.mpRefundId ? ` • ID MP: ${l.mpRefundId}` : ""}).`
      }
      return `• ${l.label}: ${formatBRL(l.amount)} (reembolso direto/manual registrado).`
    })

    const orderTimelineLines = [
      `Reembolso ${refundTypeLabel} de ${formatBRL(totalSucceededAmount)} realizado.`,
      ...legHistoryLines,
      `Motivo: "${lockedReason}"`,
    ]

    const sharedAuditMetadata = {
      challenge_id: challengeId,
      refund_type: effectiveOverallType,
      refund_amount: totalSucceededAmount,
      legs: succeededLegs,
      reason: lockedReason,
      return_request_id: lockedReturnRequestId,
      roleId: access.roleId,
      ip,
      userAgent,
      otp_verified: true,
    }

    await logAuditEvent({
      partnerId,
      storeId: preflight.storeId,
      storeName: preflight.storeName,
      actorUserId: user.id,
      actorName: actorDisplayName,
      actorEmail: sellerContact.email,
      entityType: "order",
      entityId: preflight.orderId,
      actionType: "refunded",
      changeLines: orderTimelineLines,
      source: "erp",
      metadata: sharedAuditMetadata,
    })

    if (lockedReturnRequestId) {
      await logAuditEvent({
        partnerId,
        storeId: preflight.storeId,
        storeName: preflight.storeName,
        actorUserId: user.id,
        actorName: actorDisplayName,
        actorEmail: sellerContact.email,
        entityType: "return_request",
        entityId: lockedReturnRequestId,
        actionType: "mercadopago_refund_executed",
        changeLines: orderTimelineLines,
        source: "erp",
        metadata: {
          ...sharedAuditMetadata,
          from_status: rawReturnRequest?.status || "PENDING_REVIEW",
          to_status: "RESOLVED",
        },
      })
    }

    // 10. Send Notifications: Customer Email (SMTP2GO) + Customer In-App/PWA Push + Partner Management Team Push
    const siteBaseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://dudit.com.br").replace(/\/+$/, "")
    const customerOrderUrl = `${siteBaseUrl}/pedidos?view=${encodeURIComponent(preflight.orderId)}`

    const customerEmailLegs: RefundEmailLegLine[] = succeededLegs.map((l) => ({
      kind: l.kind,
      label: l.label,
      amount: l.amount,
      mpPaymentId: l.mpPaymentId,
      mpRefundId: l.mpRefundId,
      mpStatus: l.kind === "mercadopago" ? (l.status === "in_process" ? "in_process" : "approved") : null,
    }))

    const hasInProcess = succeededLegs.some((l) => l.status === "in_process")
    const primaryRefundId = succeededLegs[0]?.refundId || challengeId

    let customerEmailSent = false
    let customerNotified = false
    let partnerNotifiedCount = 0

    const [customerEmail, partnerTeamIds] = await Promise.all([
      resolveCustomerEmail({
        buyerUserId: preflight.buyerUserId,
        customerId: rawReturnRequest?.customer_id || rawOrder.customer_id || null,
        partnerId,
        orderCustomerEmail: (rawOrder as any).customer_email || null,
      }),
      getPartnerTeamUserIds(partnerId, MANAGEMENT_ROLES),
    ])

    await Promise.allSettled([
      // 10a. Email to Customer via SMTP2GO
      (async () => {
        if (!customerEmail) return
        const emailRes = await SMTP2GOService.sendEmail({
          to: [
            {
              email: customerEmail,
              name: preflight.customerName,
            },
          ],
          subject: `[Dudit] Reembolso ${refundTypeLabel} de ${formatBRL(totalSucceededAmount)} realizado — Pedido #${preflight.orderNumber}`,
          html: getCustomerSellerRefundEmailHtml({
            customerName: preflight.customerName,
            storeName: preflight.storeName,
            orderNumber: preflight.orderNumber,
            returnCode: preflight.returnCode,
            refundType: effectiveOverallType,
            amount: totalSucceededAmount,
            reason: lockedReason,
            legs: customerEmailLegs,
            executedAt,
            orderUrl: customerOrderUrl,
          }),
          text: getCustomerSellerRefundEmailText({
            customerName: preflight.customerName,
            storeName: preflight.storeName,
            orderNumber: preflight.orderNumber,
            returnCode: preflight.returnCode,
            refundType: effectiveOverallType,
            amount: totalSucceededAmount,
            reason: lockedReason,
            legs: customerEmailLegs,
            executedAt,
            orderUrl: customerOrderUrl,
          }),
          userId: preflight.buyerUserId || undefined,
        })
        customerEmailSent = Boolean(emailRes.success)
        if (!emailRes.success) {
          SecureLogger.error("[SELLER_MP_REFUND] Customer SMTP2GO email failed", {
            orderId: preflight.orderId,
            error: emailRes.error?.message,
          })
        }
      })(),

      // 10b. In-App + PWA Push to Customer
      (async () => {
        if (!preflight.buyerUserId) return
        const res = await createNotification({
          userId: preflight.buyerUserId,
          type: "order_refunded",
          title: `Reembolso realizado — Pedido #${preflight.orderNumber}`,
          message: hasInProcess
            ? `A loja ${preflight.storeName} processou seu reembolso ${refundTypeLabel} de ${formatBRL(totalSucceededAmount)} (estorno Pix em processamento pelo banco).`
            : `A loja ${preflight.storeName} realizou seu reembolso ${refundTypeLabel} de ${formatBRL(totalSucceededAmount)} no pedido #${preflight.orderNumber}.`,
          entityType: "order",
          entityId: preflight.orderId,
          data: {
            audience: "customer",
            partner_id: partnerId,
            store_id: preflight.storeId,
            store_name: preflight.storeName,
            return_request_id: lockedReturnRequestId,
            order_number: preflight.orderNumber,
            orderNumber: preflight.orderNumber,
            customerName: preflight.customerName,
            storeName: preflight.storeName,
            amount: formatBRL(totalSucceededAmount),
          },
          idempotencyKey: `seller-mp-refund-customer:${primaryRefundId}:${preflight.buyerUserId}`,
          origin: "system",
        })
        customerNotified = Boolean(res.notification)
      })(),

      // 10c. In-App + PWA Push to Partner Management Team
      (async () => {
        if (partnerTeamIds.length === 0) return
        await createNotificationsForUsers(partnerTeamIds, (uid) => ({
          userId: uid,
          type: "order_refunded",
          title: `Reembolso executado — Pedido #${preflight.orderNumber}`,
          message: `${actorDisplayName} realizou um reembolso ${refundTypeLabel} de ${formatBRL(totalSucceededAmount)} no pedido #${preflight.orderNumber}.`,
          entityType: "order",
          entityId: preflight.orderId,
          data: {
            audience: "seller",
            scope: "partner",
            partner_id: partnerId,
            store_id: preflight.storeId,
            store_name: preflight.storeName,
            return_request_id: lockedReturnRequestId,
            order_number: preflight.orderNumber,
            amount: formatBRL(totalSucceededAmount),
          },
          idempotencyKey: `seller-mp-refund-partner:${primaryRefundId}:${uid}`,
          origin: "system",
        }))
        partnerNotifiedCount = partnerTeamIds.length
      })(),
    ])

    // 11. Revalidate caches & timelines
    await Promise.allSettled([
      revalidateOrders(partnerId),
      revalidateOrderHistory(preflight.orderId),
      revalidateEntityTimeline("order", preflight.orderId),
      ...(lockedReturnRequestId
        ? [revalidateEntityTimeline("return_request", lockedReturnRequestId)]
        : []),
      revalidateTransactions(partnerId),
      safeRevalidateTag(TAGS.partner(partnerId)),
      (async () => {
        revalidatePath("/erp/pedidos")
        revalidatePath(`/erp/pedidos/${preflight.orderId}`)
        revalidatePath("/erp/devolucoes")
        revalidatePath("/pedidos")
      })(),
    ])

    return {
      success: true,
      data: {
        totalAmount: totalSucceededAmount,
        refundType: effectiveOverallType,
        legResults,
        hasPartialFailure: failedLegs.length > 0,
        orderCancelled,
        customerEmailSent,
        customerNotified,
        partnerNotifiedCount,
      },
    }
  } catch (err: any) {
    if (activeProcessingRefundId) {
      try {
        await adminDb
          .from("return_refunds")
          .update({
            status: "FAILED",
            error_message: `[FALLBACK] ${err?.message || "Erro inesperado ao executar reembolso"}`,
            updated_at: new Date().toISOString(),
          })
          .eq("id", activeProcessingRefundId)
          .eq("status", "PROCESSING")
          .is("mp_refund_id", null)
      } catch (fallbackErr) {
        SecureLogger.error("[SELLER_MP_REFUND] Failed to release stuck PROCESSING refund", {
          refundId: activeProcessingRefundId,
          error: fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr),
        })
      }
    }

    return {
      success: false,
      error: err?.message || "Erro inesperado ao executar o reembolso.",
    }
  }
}
