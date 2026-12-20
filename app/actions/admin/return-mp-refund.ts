"use server"

import { randomUUID } from "crypto"
import { headers } from "next/headers"
import { z } from "zod"
import { requireSuperAdmin } from "@/lib/auth/admin-authorization"
import { verifyUserPassword } from "@/lib/auth/verify-password"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { getAdminClient } from "@/lib/supabase/admin"
import { adminAuditLog } from "@/lib/admin/audit"
import { AdminActionType } from "@/lib/admin/types"
import { applyAdminActionContext } from "@/lib/admin/action-context"
import { getTrustedClientIP } from "@/lib/security/client-ip"
import { getValidMercadoPagoAccessToken } from "@/lib/mercadopago/token-manager"
import {
  computeEffectiveMpRefundedAmount,
  fetchMercadoPagoPaymentRefunds,
  syncExternalMercadoPagoRefunds,
} from "@/lib/mercadopago/sync-external-refunds"
import {
  CloudflareEmailService,
  CLOUDFLARE_DEFAULT_TO_EMAIL,
  isCloudflareEmailConfigured,
} from "@/lib/services/cloudflare-email.service"
import { SMTP2GOService } from "@/lib/services/smtp2go.service"
import {
  getSuperAdminRefundOtpEmailHtml,
  getSuperAdminRefundOtpEmailText,
  getPartnerDuditRefundEmailHtml,
  getPartnerDuditRefundEmailText,
} from "@/lib/services/email-templates/dudit-return-refund.template"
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
  validateSuperAdminRefundAmount,
  verifyRefundOtpCode,
} from "@/lib/admin/dudit-return-refund"
import { roundMoney, getOrderAmountPaid } from "@/lib/returns/calculations"
import { shouldCancelOrderAfterRefund } from "@/lib/payments/seller-order-refund"
import { logAuditEvent } from "@/lib/services/timeline.service"
import { createNotification, createNotificationsForUsers, getPartnerTeamUserIds } from "@/lib/services/notification.service"
import { MANAGEMENT_ROLES } from "@/lib/notifications/audience"
import {
  revalidateEntityTimeline,
  revalidateOrderHistory,
  revalidateOrders,
  revalidateTransactions,
  safeRevalidateTag,
} from "@/lib/utils/revalidation"
import { TAGS } from "@/lib/utils/revalidation-tags"
import { revalidatePath } from "next/cache"
import { getPartnerCapabilities } from "@/lib/services/partner-capabilities"
import { SecureLogger } from "@/lib/secure-logger"

// ============================================================================
// Types
// ============================================================================

export interface ExistingReturnRefundSummary {
  id: string
  amount: number
  refund_type: string
  status: string
  payment_provider: string | null
  mp_payment_id: string | null
  mp_refund_id: string | null
  mp_refund_status: string | null
  initiated_by_role: string
  admin_reason: string | null
  error_message: string | null
  created_at: string
}

export interface SuperAdminMpRefundPreflight {
  eligible: boolean
  ineligibleReason: string | null
  returnRequestId: string
  returnCode: string
  returnStatus: string
  requestType: string
  orderId: string
  orderNumber: string
  partnerId: string
  storeId: string | null
  storeName: string
  storeRiskScore: number | null
  customerName: string
  buyerUserId: string | null
  mpPaymentId: string | null
  mpStatus: string | null
  mpStatusDetail: string | null
  mpPaymentMethodId: string | null
  mpPaymentTypeId: string | null
  mpDateApproved: string | null
  daysElapsed: number | null
  daysRemaining: number | null
  within180Days: boolean
  mpTransactionAmount: number
  mpAlreadyRefundedAmount: number
  remainingRefundableAmount: number
  suggestedReturnAmount: number
  hasInFlightRefund: boolean
  cloudflareEmailConfigured: boolean
  existingRefunds: ExistingReturnRefundSummary[]
}

type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string }

// ============================================================================
// Validation Schemas
// ============================================================================

const requestOtpSchema = z.object({
  returnRequestId: z.string().uuid("ID da solicitação inválido."),
  refundType: z.enum(["full", "partial"]),
  amount: z.number().positive("O valor do reembolso deve ser maior que zero.").max(99_999_999),
  reason: z
    .string()
    .trim()
    .min(15, "Informe uma justificativa detalhada (mínimo de 15 caracteres).")
    .max(1000, "A justificativa pode ter no máximo 1000 caracteres."),
})

const executeRefundSchema = z.object({
  challengeId: z.string().uuid("Identificador de verificação inválido."),
  otpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "O código de verificação deve conter exatamente 6 dígitos numéricos."),
  password: z.string().min(1, "Informe sua senha de Super-Admin."),
  confirmationPhrase: z.string().trim(),
  riskScore: z.number().int().min(0).max(100).nullable().optional(),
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

function getReturnShortCode(returnRequestId: string): string {
  return `DVL-${String(returnRequestId || "").slice(0, 6).toUpperCase()}`
}

function formatBRL(value: number): string {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
}

async function resolveAdminEmail(adminUserId: string, fallbackEmail?: string | null): Promise<string> {
  const cleaned = fallbackEmail?.trim().toLowerCase()
  if (cleaned) return cleaned
  const admin = getAdminClient()
  const { data } = await admin.auth.admin.getUserById(adminUserId)
  return data?.user?.email?.trim().toLowerCase() || ""
}

async function resolvePartnerOwnerContact(partnerId: string): Promise<{
  ownerUserId: string | null
  ownerEmail: string | null
  ownerName: string | null
}> {
  const admin = getAdminClient()
  const { data: partner } = await admin
    .from("partners")
    .select("user_id")
    .eq("id", partnerId)
    .maybeSingle()

  const ownerUserId = partner?.user_id || null
  if (!ownerUserId) {
    return { ownerUserId: null, ownerEmail: null, ownerName: null }
  }

  let ownerEmail: string | null = null
  let ownerName: string | null = null

  try {
    const [{ data: authData }, { data: profile }] = await Promise.all([
      admin.auth.admin.getUserById(ownerUserId),
      admin
        .from("user_profiles")
        .select("full_name")
        .eq("user_id", ownerUserId)
        .maybeSingle(),
    ])
    ownerEmail = authData?.user?.email?.trim() || null
    ownerName =
      profile?.full_name?.trim() ||
      (authData?.user?.user_metadata?.full_name as string | undefined) ||
      (authData?.user?.user_metadata?.name as string | undefined) ||
      null
  } catch (err) {
    SecureLogger.warn("[SUPER_ADMIN_MP_REFUND] Failed to resolve partner owner contact", {
      partnerId,
      error: err instanceof Error ? err.message : String(err),
    })
  }

  return { ownerUserId, ownerEmail, ownerName }
}

/**
 * Loads DB context + live Mercado Pago payment status for a return request.
 * Never exposes OAuth tokens to the caller.
 */
async function buildSuperAdminPreflight(
  returnRequestId: string,
): Promise<{ preflight: SuperAdminMpRefundPreflight; accessToken: string | null; rawRequest: any; rawOrder: any } | null> {
  const admin = getAdminClient()

  const { data: req, error } = await admin
    .from("return_requests")
    .select(`
      id, partner_id, store_id, order_id, customer_id, customer_user_id,
      status, request_type, source, refund_amount,
      order_number_snapshot, customer_name_snapshot,
      stores(id, name, risk_score),
      orders!order_id(
        id, order_number, partner_id, store_id, buyer_id, customer_id, customer_name,
        situation, delivery_status, total_amount, amount_paid, paid_amount,
        payment_provider, payment_method, payment_breakdown,
        mp_payment_id, mp_date_approved, created_at
      ),
      return_items!return_items_return_request_id_fkey(net_item_value_snapshot),
      return_refunds(
        id, amount, refund_type, status, payment_provider,
        mp_payment_id, mp_refund_id, mp_refund_status,
        initiated_by_role, admin_reason, error_message, created_at
      )
    `)
    .eq("id", returnRequestId)
    .is("deleted_at", null)
    .maybeSingle()

  if (error || !req) return null

  const order = (req as any).orders || null
  if (!order) return null

  const partnerId = String(req.partner_id)
  const store = (req as any).stores || null
  const storeId = req.store_id || order.store_id || store?.id || null
  const storeName = store?.name || "Loja Parceira"
  const storeRiskScore = typeof store?.risk_score === "number" ? store.risk_score : null
  const orderNumber = String(req.order_number_snapshot || order.order_number || order.id.slice(0, 8).toUpperCase())
  const customerName = String(req.customer_name_snapshot || order.customer_name || "Cliente")
  const buyerUserId = req.customer_user_id || order.buyer_id || null
  const returnCode = getReturnShortCode(req.id)
  const mpPaymentId = order.mp_payment_id ? String(order.mp_payment_id).trim() : null

  const dbRefunds: ExistingReturnRefundSummary[] = (Array.isArray((req as any).return_refunds) ? (req as any).return_refunds : [])
    .map((r: any) => ({
      id: r.id,
      amount: roundMoney(r.amount),
      refund_type: String(r.refund_type || "partial"),
      status: String(r.status || "PENDING"),
      payment_provider: r.payment_provider || null,
      mp_payment_id: r.mp_payment_id || null,
      mp_refund_id: r.mp_refund_id || null,
      mp_refund_status: r.mp_refund_status || null,
      initiated_by_role: String(r.initiated_by_role || "seller"),
      admin_reason: r.admin_reason || null,
      error_message: r.error_message || null,
      created_at: r.created_at,
    }))
    .sort((a: ExistingReturnRefundSummary, b: ExistingReturnRefundSummary) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )

  // Check across the entire order for an in-flight refund without an assigned mp_refund_id
  const { data: inFlightRows } = await admin
    .from("return_refunds")
    .select("id")
    .eq("order_id", order.id)
    .eq("status", "PROCESSING")
    .is("mp_refund_id", null)
    .limit(1)

  const hasInFlightRefund = Boolean(inFlightRows && inFlightRows.length > 0)

  const itemsNetSum = roundMoney(
    ((req as any).return_items || []).reduce(
      (sum: number, item: any) => sum + Number(item?.net_item_value_snapshot || 0),
      0,
    ),
  )

  const basePreflight: SuperAdminMpRefundPreflight = {
    eligible: false,
    ineligibleReason: null,
    returnRequestId: req.id,
    returnCode,
    returnStatus: String(req.status || ""),
    requestType: String(req.request_type || "return"),
    orderId: order.id,
    orderNumber,
    partnerId,
    storeId,
    storeName,
    storeRiskScore,
    customerName,
    buyerUserId,
    mpPaymentId,
    mpStatus: null,
    mpStatusDetail: null,
    mpPaymentMethodId: null,
    mpPaymentTypeId: null,
    mpDateApproved: order.mp_date_approved || null,
    daysElapsed: null,
    daysRemaining: null,
    within180Days: true,
    mpTransactionAmount: getOrderAmountPaid(order),
    mpAlreadyRefundedAmount: 0,
    remainingRefundableAmount: 0,
    suggestedReturnAmount: 0,
    hasInFlightRefund,
    cloudflareEmailConfigured: isCloudflareEmailConfigured(),
    existingRefunds: dbRefunds,
  }

  if (!mpPaymentId) {
    return {
      preflight: {
        ...basePreflight,
        ineligibleReason: "Este pedido não possui um ID de pagamento do Mercado Pago vinculado (mp_payment_id ausente).",
      },
      accessToken: null,
      rawRequest: req,
      rawOrder: order,
    }
  }

  let accessToken: string
  try {
    accessToken = await getValidMercadoPagoAccessToken(partnerId)
  } catch (err: any) {
    return {
      preflight: {
        ...basePreflight,
        ineligibleReason:
          "A conta Mercado Pago desta loja está desconectada ou com token OAuth revogado/expirado. Não é possível consultar ou estornar o pagamento pela API.",
      },
      accessToken: null,
      rawRequest: req,
      rawOrder: order,
    }
  }

  // Live check against Mercado Pago Payments API + /refunds list
  let mpPayment: any = null
  let mpRefundsList: Awaited<ReturnType<typeof fetchMercadoPagoPaymentRefunds>> = []
  try {
    const [mpResponse, refundsRes] = await Promise.all([
      fetch(
        `https://api.mercadopago.com/v1/payments/${encodeURIComponent(mpPaymentId)}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(12_000),
        },
      ),
      fetchMercadoPagoPaymentRefunds(mpPaymentId, accessToken),
    ])

    const parsed = await mpResponse.json().catch(() => null)
    if (!mpResponse.ok || !parsed) {
      return {
        preflight: {
          ...basePreflight,
          ineligibleReason: humanizeMercadoPagoRefundError(mpResponse.status, parsed),
        },
        accessToken,
        rawRequest: req,
        rawOrder: order,
      }
    }
    mpPayment = parsed
    mpRefundsList = refundsRes
  } catch (err: any) {
    return {
      preflight: {
        ...basePreflight,
        ineligibleReason: `Não foi possível consultar o pagamento no Mercado Pago agora: ${err?.message || "erro de rede"}`,
      },
      accessToken,
      rawRequest: req,
      rawOrder: order,
    }
  }

  const mpStatus = String(mpPayment.status || "").toLowerCase()
  const mpStatusDetail = mpPayment.status_detail ? String(mpPayment.status_detail) : null
  const mpTransactionAmount = roundMoney(mpPayment.transaction_amount ?? getOrderAmountPaid(order))
  const mpAlreadyRefundedAmount = computeEffectiveMpRefundedAmount({
    transactionAmountRefunded: mpPayment.transaction_amount_refunded,
    mpRefunds: mpRefundsList,
    transactionAmount: mpTransactionAmount,
  })
  const remainingRefundableAmount = roundMoney(Math.max(0, mpTransactionAmount - mpAlreadyRefundedAmount))
  const approvedAtRef = mpPayment.date_approved || order.mp_date_approved || order.created_at || null
  const windowInfo = evaluateMercadoPagoRefundWindow(approvedAtRef)

  if (mpRefundsList.length > 0) {
    await syncExternalMercadoPagoRefunds({
      supabase: admin,
      partnerId,
      storeId,
      storeName,
      orderId: order.id,
      orderNumber,
      customerId: req.customer_id || order.customer_id || null,
      buyerUserId,
      customerName,
      mpPaymentId,
      mpTransactionAmount,
      mpRefunds: mpRefundsList,
      totalOrderPaid: getOrderAmountPaid(order),
      logOrderHistory: true,
      notifyCustomer: false,
    })
  }

  const suggestedReturnAmount =
    req.request_type === "cancellation" || itemsNetSum <= 0
      ? remainingRefundableAmount
      : roundMoney(Math.min(itemsNetSum, remainingRefundableAmount))

  let eligible = true
  let ineligibleReason: string | null = null

  if (hasInFlightRefund) {
    eligible = false
    ineligibleReason = "Já existe um reembolso em andamento para este pedido. Aguarde a finalização antes de tentar novamente."
  } else if (mpStatus === "refunded" || remainingRefundableAmount <= 0) {
    eligible = false
    ineligibleReason = "Este pagamento já foi 100% reembolsado no Mercado Pago (saldo estornável zerado)."
  } else if (mpStatus !== "approved") {
    eligible = false
    ineligibleReason = `O pagamento no Mercado Pago está com status "${mpStatus}" (somente pagamentos aprovados podem ser estornados).`
  } else if (!windowInfo.withinWindow) {
    eligible = false
    ineligibleReason = `O prazo máximo de ${MP_REFUND_WINDOW_DAYS} dias do Mercado Pago para reembolso já expirou (${windowInfo.daysElapsed} dias desde a aprovação).`
  }

  return {
    preflight: {
      ...basePreflight,
      eligible,
      ineligibleReason,
      mpStatus,
      mpStatusDetail,
      mpPaymentMethodId: mpPayment.payment_method_id ? String(mpPayment.payment_method_id) : null,
      mpPaymentTypeId: mpPayment.payment_type_id ? String(mpPayment.payment_type_id) : null,
      mpDateApproved: windowInfo.approvedAt,
      daysElapsed: windowInfo.daysElapsed,
      daysRemaining: windowInfo.daysRemaining,
      within180Days: windowInfo.withinWindow,
      mpTransactionAmount,
      mpAlreadyRefundedAmount,
      remainingRefundableAmount,
      suggestedReturnAmount,
    },
    accessToken,
    rawRequest: req,
    rawOrder: order,
  }
}

// ============================================================================
// 1. PRE-FLIGHT CHECK (Super-Admin Only)
// ============================================================================

export async function getSuperAdminReturnMpRefundPreflightAction(
  returnRequestId: string,
): Promise<ActionResult<SuperAdminMpRefundPreflight>> {
  try {
    await requireSuperAdmin()
    await requireRateLimit(RateLimitCategory.ADMIN_READ)

    if (!z.string().uuid().safeParse(returnRequestId).success) {
      return { success: false, error: "ID da solicitação de devolução inválido." }
    }

    const built = await buildSuperAdminPreflight(returnRequestId)
    if (!built) {
      return { success: false, error: "Solicitação de devolução ou pedido não encontrado." }
    }

    return { success: true, data: built.preflight }
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Erro ao verificar elegibilidade para reembolso no Mercado Pago.",
    }
  }
}

// ============================================================================
// 2. REQUEST 6-DIGIT OTP VIA CLOUDFLARE EMAIL SENDING (Super-Admin Only)
// ============================================================================

export interface RequestSuperAdminRefundOtpResult {
  challengeId: string
  maskedEmail: string
  expiresAt: string
  amount: number
  refundType: "full" | "partial"
}

export async function requestSuperAdminReturnRefundOtpAction(
  input: z.infer<typeof requestOtpSchema>,
): Promise<ActionResult<RequestSuperAdminRefundOtpResult>> {
  try {
    const adminUser = await requireSuperAdmin()
    await requireRateLimit(RateLimitCategory.ADMIN_REFUND_OTP_REQUEST)

    const parsed = requestOtpSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados inválidos para solicitar código de reembolso.",
      }
    }

    if (!isCloudflareEmailConfigured()) {
      return {
        success: false,
        error:
          "Cloudflare Email Sending não está configurado no servidor (verifique CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_EMAIL_API_TOKEN).",
      }
    }

    const { returnRequestId, refundType, amount, reason } = parsed.data

    const built = await buildSuperAdminPreflight(returnRequestId)
    if (!built) {
      return { success: false, error: "Solicitação de devolução não encontrada." }
    }

    const { preflight } = built
    if (!preflight.eligible || !preflight.mpPaymentId) {
      return {
        success: false,
        error: preflight.ineligibleReason || "Este pedido não está elegível para reembolso via Mercado Pago.",
      }
    }

    const amountValidation = validateSuperAdminRefundAmount({
      refundType,
      requestedAmount: amount,
      remainingRefundableAmount: preflight.remainingRefundableAmount,
    })

    if (!amountValidation.valid) {
      return {
        success: false,
        error: amountValidation.error || "Valor de reembolso inválido.",
      }
    }

    const normalizedAmount = amountValidation.normalizedAmount
    const adminEmail = await resolveAdminEmail(adminUser.userId, adminUser.email)
    const { ip, userAgent } = await getRequestClientMeta()

    const challengeId = randomUUID()
    const otpCode = generateSixDigitOtp()
    const codeHash = hashRefundOtpCode(challengeId, otpCode)
    const expiresAt = new Date(
      Date.now() + SUPER_ADMIN_REFUND_OTP_TTL_MINUTES * 60 * 1000,
    ).toISOString()

    // Determine Cloudflare verified destination email
    const configuredOverride = process.env.SUPER_ADMIN_REFUND_OTP_EMAIL?.trim() || ""
    const primaryRecipient = configuredOverride || adminEmail || CLOUDFLARE_DEFAULT_TO_EMAIL

    const emailPayload = {
      subject: `[Dudit Super-Admin] Código ${otpCode} — Reembolso MP ${formatBRL(normalizedAmount)} (${preflight.returnCode})`,
      html: getSuperAdminRefundOtpEmailHtml({
        code: otpCode,
        expirationMinutes: SUPER_ADMIN_REFUND_OTP_TTL_MINUTES,
        returnCode: preflight.returnCode,
        orderNumber: preflight.orderNumber,
        storeName: preflight.storeName,
        customerName: preflight.customerName,
        mpPaymentId: preflight.mpPaymentId,
        refundType,
        amount: normalizedAmount,
        reason,
        adminEmail: adminEmail || adminUser.userId,
        ipAddress: ip,
      }),
      text: getSuperAdminRefundOtpEmailText({
        code: otpCode,
        expirationMinutes: SUPER_ADMIN_REFUND_OTP_TTL_MINUTES,
        returnCode: preflight.returnCode,
        orderNumber: preflight.orderNumber,
        storeName: preflight.storeName,
        customerName: preflight.customerName,
        mpPaymentId: preflight.mpPaymentId,
        refundType,
        amount: normalizedAmount,
        reason,
        adminEmail: adminEmail || adminUser.userId,
        ipAddress: ip,
      }),
    }

    let deliveredEmail = primaryRecipient
    let sendResult = await CloudflareEmailService.sendEmail({
      ...emailPayload,
      to: primaryRecipient,
      fromName: "Dudit Segurança",
    })

    // On Cloudflare Workers Free, only verified destination addresses are allowed.
    // If the admin's login email is not verified in Cloudflare and no explicit env
    // override was set, fall back to the verified platform address (usedudit@gmail.com).
    if (
      !sendResult.success &&
      !configuredOverride &&
      primaryRecipient.toLowerCase() !== CLOUDFLARE_DEFAULT_TO_EMAIL.toLowerCase()
    ) {
      deliveredEmail = CLOUDFLARE_DEFAULT_TO_EMAIL
      sendResult = await CloudflareEmailService.sendEmail({
        ...emailPayload,
        to: CLOUDFLARE_DEFAULT_TO_EMAIL,
        fromName: "Dudit Segurança",
      })
    }

    if (!sendResult.success) {
      SecureLogger.error("[SUPER_ADMIN_MP_REFUND] Cloudflare OTP email failed", {
        returnRequestId,
        adminUserId: adminUser.userId,
        statusCode: sendResult.statusCode,
        error: sendResult.error,
      })
      return {
        success: false,
        error: `Não foi possível enviar o código via Cloudflare Email Sending (${sendResult.error || "erro desconhecido"}). Verifique se o e-mail de destino está verificado na Cloudflare.`,
      }
    }

    const adminDb = getAdminClient()

    // Invalidate any previous open OTP challenges for this admin + return request
    await adminDb
      .from("admin_refund_verifications")
      .update({ invalidated_at: new Date().toISOString() })
      .eq("admin_user_id", adminUser.userId)
      .eq("return_request_id", returnRequestId)
      .is("consumed_at", null)
      .is("invalidated_at", null)

    const { error: insertError } = await adminDb.from("admin_refund_verifications").insert({
      id: challengeId,
      admin_user_id: adminUser.userId,
      return_request_id: returnRequestId,
      order_id: preflight.orderId,
      partner_id: preflight.partnerId,
      refund_type: refundType,
      amount: normalizedAmount,
      reason,
      code_hash: codeHash,
      sent_to_email: deliveredEmail,
      attempts: 0,
      max_attempts: SUPER_ADMIN_REFUND_OTP_MAX_ATTEMPTS,
      expires_at: expiresAt,
      ip_address: ip,
      user_agent: userAgent,
    })

    if (insertError) {
      SecureLogger.error("[SUPER_ADMIN_MP_REFUND] Failed to persist OTP challenge", {
        error: insertError.message,
      })
      return { success: false, error: "Erro interno ao registrar o desafio de segurança." }
    }

    await adminAuditLog({
      adminUserId: adminUser.userId,
      actionType: AdminActionType.RETURN_MP_REFUND_OTP_REQUESTED,
      targetType: "return_request",
      targetId: returnRequestId,
      metadata: {
        challengeId,
        orderId: preflight.orderId,
        orderNumber: preflight.orderNumber,
        partnerId: preflight.partnerId,
        mpPaymentId: preflight.mpPaymentId,
        refundType,
        amount: normalizedAmount,
        sentToMasked: maskEmailForDisplay(deliveredEmail),
        expiresAt,
      },
    })

    return {
      success: true,
      data: {
        challengeId,
        maskedEmail: maskEmailForDisplay(deliveredEmail),
        expiresAt,
        amount: normalizedAmount,
        refundType,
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
// 3. CONFIRM PASSWORD + OTP & EXECUTE MERCADO PAGO REFUND (Super-Admin Only)
// ============================================================================

export interface ExecuteSuperAdminMpRefundResult {
  refundId: string
  mpRefundId: string | null
  mpStatus: "approved" | "in_process"
  amount: number
  refundType: "full" | "partial"
  orderCancelled: boolean
  partnerEmailSent: boolean
  partnerNotifiedCount: number
  customerNotified: boolean
}

export async function executeSuperAdminReturnMpRefundAction(
  input: z.infer<typeof executeRefundSchema>,
): Promise<ActionResult<ExecuteSuperAdminMpRefundResult>> {
  const adminDb = getAdminClient()
  let createdRefundId: string | null = null
  let adminUserIdForFallback: string | null = null

  try {
    const adminUser = await requireSuperAdmin()
    adminUserIdForFallback = adminUser.userId
    await requireRateLimit(RateLimitCategory.ADMIN_REFUND_EXECUTE)

    const parsed = executeRefundSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Dados de confirmação inválidos.",
      }
    }

    const { challengeId, otpCode, password, confirmationPhrase, riskScore } = parsed.data

    if (confirmationPhrase.toUpperCase() !== SUPER_ADMIN_REFUND_CONFIRMATION_PHRASE) {
      return {
        success: false,
        error: `Digite exatamente "${SUPER_ADMIN_REFUND_CONFIRMATION_PHRASE}" para confirmar o estorno.`,
      }
    }

    const { ip, userAgent } = await getRequestClientMeta()

    // 1. Verify Super-Admin password via isolated Supabase Auth check
    const adminEmail = await resolveAdminEmail(adminUser.userId, adminUser.email)
    if (!adminEmail) {
      return { success: false, error: "E-mail do Super-Admin não identificado." }
    }

    const passwordCheck = await verifyUserPassword(adminEmail, password)
    if (!passwordCheck.success) {
      await adminAuditLog({
        adminUserId: adminUser.userId,
        actionType: AdminActionType.ADMIN_LOGIN_FAILED,
        targetType: "return_request",
        metadata: {
          action: "super_admin_mp_refund_password_failed",
          challengeId,
        },
      })
      return { success: false, error: "Senha incorreta. Operação bloqueada." }
    }

    // 2. Fetch and validate OTP challenge bound to this Super-Admin
    const { data: challenge, error: challengeErr } = await adminDb
      .from("admin_refund_verifications")
      .select("*")
      .eq("id", challengeId)
      .eq("admin_user_id", adminUser.userId)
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
        .from("admin_refund_verifications")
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
        .from("admin_refund_verifications")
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
      const exhausted = nextAttempts >= Number(challenge.max_attempts || SUPER_ADMIN_REFUND_OTP_MAX_ATTEMPTS)

      await adminDb
        .from("admin_refund_verifications")
        .update({
          attempts: nextAttempts,
          ...(exhausted ? { invalidated_at: nowIso } : {}),
        })
        .eq("id", challengeId)

      await adminAuditLog({
        adminUserId: adminUser.userId,
        actionType: AdminActionType.ADMIN_LOGIN_FAILED,
        targetType: "return_request",
        targetId: challenge.return_request_id,
        metadata: {
          action: "super_admin_mp_refund_otp_mismatch",
          challengeId,
          attempts: nextAttempts,
          exhausted,
        },
      })

      const remaining = Math.max(0, Number(challenge.max_attempts) - nextAttempts)
      return {
        success: false,
        error: exhausted
          ? "Código incorreto. Limite de tentativas atingido — solicite um novo código."
          : `Código de verificação incorreto. Restam ${remaining} tentativa(s).`,
      }
    }

    // 3. Atomically consume the OTP challenge (prevents concurrent reuse)
    const { data: consumedChallenge, error: consumeErr } = await adminDb
      .from("admin_refund_verifications")
      .update({ consumed_at: nowIso })
      .eq("id", challengeId)
      .eq("admin_user_id", adminUser.userId)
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
    const returnRequestId = String(consumedChallenge.return_request_id)
    const lockedAmount = roundMoney(consumedChallenge.amount)
    const lockedRefundType = consumedChallenge.refund_type as "full" | "partial"
    const lockedReason = String(consumedChallenge.reason).trim()

    // 5. Re-run live preflight against Mercado Pago right before calling POST /refunds
    const built = await buildSuperAdminPreflight(returnRequestId)
    if (!built || !built.accessToken) {
      return {
        success: false,
        error: built?.preflight?.ineligibleReason || "Não foi possível validar o pagamento no Mercado Pago.",
      }
    }

    const { preflight, accessToken, rawRequest, rawOrder } = built
    if (!preflight.eligible || !preflight.mpPaymentId) {
      return {
        success: false,
        error: preflight.ineligibleReason || "Pagamento não elegível para estorno no Mercado Pago.",
      }
    }

    if (lockedAmount > preflight.remainingRefundableAmount + 0.009) {
      return {
        success: false,
        error: `O valor autorizado (${formatBRL(lockedAmount)}) agora excede o saldo disponível no Mercado Pago (${formatBRL(preflight.remainingRefundableAmount)}).`,
      }
    }

    // 6. Acquire DB mutex by inserting return_refunds row with status = 'PROCESSING'
    //    Protected by:
    //    - idx_return_refunds_idempotency (return_request_id, idempotency_key)
    //    - idx_return_refunds_single_in_flight_order (order_id WHERE status='PROCESSING' AND mp_refund_id IS NULL)
    const idempotencyKey = `dudit-admin-refund:${challengeId}`
    const { data: refundRow, error: refundInsertErr } = await adminDb
      .from("return_refunds")
      .insert({
        return_request_id: returnRequestId,
        partner_id: preflight.partnerId,
        order_id: preflight.orderId,
        customer_id: rawRequest.customer_id || rawOrder.customer_id || null,
        store_id: preflight.storeId,
        amount: lockedAmount,
        refund_type: lockedRefundType,
        status: "PROCESSING",
        payment_provider: "Mercado Pago",
        payment_method: "Mercado Pago",
        mp_payment_id: preflight.mpPaymentId,
        idempotency_key: idempotencyKey,
        initiated_by_role: "dudit_super_admin",
        admin_reason: lockedReason,
        created_by: adminUser.userId,
      })
      .select("id")
      .single()

    if (refundInsertErr || !refundRow) {
      if (refundInsertErr?.code === "23505") {
        return {
          success: false,
          error: "Já existe um reembolso em andamento ou duplicado para este pedido. Verifique o histórico antes de tentar novamente.",
        }
      }
      throw refundInsertErr || new Error("Falha ao criar registro de reembolso.")
    }

    createdRefundId = refundRow.id

    // 7. Execute real refund on Mercado Pago API
    const mpBody = buildMercadoPagoRefundPayload({
      refundType: lockedRefundType,
      amount: lockedAmount,
      mpTransactionAmount: preflight.mpTransactionAmount,
      mpAlreadyRefundedAmount: preflight.mpAlreadyRefundedAmount,
    })

    const mpResponse = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(preflight.mpPaymentId)}/refunds`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": `dudit-admin-refund-${refundRow.id}`,
          "X-Render-In-Process-Refunds": "true",
        },
        body: JSON.stringify(mpBody),
        signal: AbortSignal.timeout(20_000),
      },
    )

    const mpPayload = await mpResponse.json().catch(() => ({}))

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

      await adminAuditLog({
        adminUserId: adminUser.userId,
        actionType: AdminActionType.RETURN_MP_REFUND_FAILED,
        targetType: "return_request",
        targetId: returnRequestId,
        metadata: {
          refundId: refundRow.id,
          challengeId,
          orderId: preflight.orderId,
          partnerId: preflight.partnerId,
          mpPaymentId: preflight.mpPaymentId,
          amount: lockedAmount,
          refundType: lockedRefundType,
          httpStatus: mpResponse.status,
          error: humanizedError,
          ip,
        },
      })

      return { success: false, error: humanizedError }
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

      await adminAuditLog({
        adminUserId: adminUser.userId,
        actionType: AdminActionType.RETURN_MP_REFUND_FAILED,
        targetType: "return_request",
        targetId: returnRequestId,
        metadata: {
          refundId: refundRow.id,
          challengeId,
          orderId: preflight.orderId,
          partnerId: preflight.partnerId,
          mpPaymentId: preflight.mpPaymentId,
          mpRefundId,
          rawMpStatus,
          amount: lockedAmount,
          error: rejectedMsg,
        },
      })

      return { success: false, error: rejectedMsg }
    }

    const executedAt = new Date().toISOString()
    const mpStatusNormalized: "approved" | "in_process" = isApproved ? "approved" : "in_process"

    // 8. Persist confirmed Mercado Pago refund status
    const { error: persistErr } = await adminDb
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

    if (persistErr) {
      SecureLogger.error("[SUPER_ADMIN_MP_REFUND] MP succeeded but local update failed", {
        refundId: refundRow.id,
        mpRefundId,
        error: persistErr.message,
      })
    }

    // 9. Update return_requests status & accumulated refund_amount
    const previousStatus = String(rawRequest.status || "PENDING_REVIEW")
    const previousRefundAmount = roundMoney(rawRequest.refund_amount || 0)
    const nextTotalRefundOnReturn = roundMoney(previousRefundAmount + lockedAmount)

    await adminDb
      .from("return_requests")
      .update({
        status: "RESOLVED",
        approved_resolution: "refund",
        resolution_type: "refund",
        refund_amount: nextTotalRefundOnReturn,
        refund_payment_method: "Mercado Pago",
        resolved_at: executedAt,
        updated_by: adminUser.userId,
        updated_at: executedAt,
      })
      .eq("id", returnRequestId)

    // 10. Only mark order as cancelled when total refunded across ALL methods covers 100% of total paid on the order
    const { data: orderManualRefundRows } = await adminDb
      .from("return_refunds")
      .select("amount")
      .eq("order_id", preflight.orderId)
      .is("mp_payment_id", null)
      .in("status", ["APPROVED", "MANUAL"])

    const priorManualRefunded = roundMoney(
      (orderManualRefundRows || []).reduce((sum: number, r: any) => sum + Number(r?.amount || 0), 0),
    )
    const totalOrderPaid = roundMoney(Math.max(getOrderAmountPaid(rawOrder), preflight.mpTransactionAmount))
    const totalRefundedOnOrderAfter = roundMoney(
      preflight.mpAlreadyRefundedAmount + lockedAmount + priorManualRefunded,
    )
    const isFullOrderRefunded = shouldCancelOrderAfterRefund({
      totalOrderPaid,
      totalRefundedAcrossOrderAfter: totalRefundedOnOrderAfter,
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

      if (!cancelOrderErr) {
        orderCancelled = true
      }
    }

    // 11. Reconcile partner ERP financial ledger & MP finance account (non-blocking on MP success)
    try {
      const capabilities = await getPartnerCapabilities(preflight.partnerId, {
        storeId: preflight.storeId,
      })
      if (capabilities.hasFinancial) {
        const { cancelPendingSettlementsForOrder, reduceFutureSettlementsForRefund } =
          await import("@/lib/services/transaction.service")
        const reconcileKey = `dudit-return-refund:${refundRow.id}`
        const reconcileReason = `Reembolso Dudit (MP) ${preflight.returnCode}`

        if (isFullOrderRefunded) {
          await cancelPendingSettlementsForOrder({
            supabase: adminDb,
            partnerId: preflight.partnerId,
            orderId: preflight.orderId,
            orderNumber: preflight.orderNumber,
            reason: reconcileReason,
            reconcileKey,
            actorUserId: adminUser.userId,
          })
        } else {
          await reduceFutureSettlementsForRefund({
            supabase: adminDb,
            partnerId: preflight.partnerId,
            orderId: preflight.orderId,
            orderNumber: preflight.orderNumber,
            refundAmount: lockedAmount,
            reason: reconcileReason,
            reconcileKey,
            actorUserId: adminUser.userId,
          })
        }

        // Record idempotent refund expense & adjust MP finance account balance if active
        const { data: mpAcc } = await adminDb
          .from("finance_accounts")
          .select("id")
          .eq("partner_id", preflight.partnerId)
          .eq("integration_source", "mercadopago")
          .eq("is_active", true)
          .maybeSingle()

        if (mpAcc?.id) {
          const txRef = `return-mp-refund:${refundRow.id}`
          const { data: existingTx } = await adminDb
            .from("transactions")
            .select("id")
            .eq("partner_id", preflight.partnerId)
            .eq("reference_note", txRef)
            .maybeSingle()

          if (!existingTx) {
            const { data: insertedTx } = await adminDb
              .from("transactions")
              .insert({
                partner_id: preflight.partnerId,
                store_id: preflight.storeId,
                account_id: mpAcc.id,
                customer_id: rawRequest.customer_id || rawOrder.customer_id || null,
                contact_type: "customer",
                transaction_type: "expense",
                category: "Reembolso",
                description: `Reembolso via Mercado Pago (Mediação Dudit) — Pedido #${preflight.orderNumber} (${preflight.returnCode})`,
                amount: lockedAmount,
                original_amount: lockedAmount,
                paid_amount: lockedAmount,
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
                created_by_user_id: adminUser.userId,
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
              p_account_id: mpAcc.id,
              p_partner_id: preflight.partnerId,
              p_delta: -lockedAmount,
            })
          }
        }
      }
    } catch (finErr) {
      SecureLogger.error("[SUPER_ADMIN_MP_REFUND] ERP financial reconciliation failed (non-blocking)", {
        refundId: refundRow.id,
        error: finErr instanceof Error ? finErr.message : String(finErr),
      })
    }

    // 12. Write Dudit Action into Return History (`audit_logs` -> visible to BOTH customer & seller!)
    const refundTypeLabel = lockedRefundType === "full" ? "integral" : "parcial"
    const mpStatusLine = isInProcess
      ? "Status no Mercado Pago: em processamento (Pix/Banco Central)."
      : "Status no Mercado Pago: aprovado e estornado."

    const timelineLines = [
      `Equipe Dudit executou um reembolso ${refundTypeLabel} de ${formatBRL(lockedAmount)} via Mercado Pago.`,
      `Motivo da intervenção Dudit: "${lockedReason}"`,
      mpStatusLine,
      `ID do reembolso Mercado Pago: ${mpRefundId}.`,
    ]

    await logAuditEvent({
      partnerId: preflight.partnerId,
      storeId: preflight.storeId,
      storeName: preflight.storeName,
      actorUserId: adminUser.userId,
      actorName: "Equipe Dudit",
      actorEmail: adminEmail,
      entityType: "return_request",
      entityId: returnRequestId,
      actionType: "dudit_mercadopago_refund",
      changeLines: timelineLines,
      source: "admin",
      metadata: {
        dudit_action: true,
        is_admin_action: true,
        admin_actor_name: adminEmail,
        admin_actor_id: adminUser.userId,
        from_status: previousStatus,
        to_status: "RESOLVED",
        refund_id: refundRow.id,
        refund_type: lockedRefundType,
        refund_amount: lockedAmount,
        refund_payment_method: "Mercado Pago",
        mpRefundId,
        mpPaymentId: preflight.mpPaymentId,
        mp_status: mpStatusNormalized,
        reason: lockedReason,
      },
    })

    // 13. Optional store risk score update (without duplicate generic notification)
    if (typeof riskScore === "number" && Number.isFinite(riskScore)) {
      await applyAdminActionContext({
        adminUserId: adminUser.userId,
        partnerId: preflight.partnerId,
        storeId: preflight.storeId,
        targetType: "return_request",
        targetId: returnRequestId,
        actionTitle: "Ajuste de Score de Risco (Mediação Dudit)",
        entityLabel: "devolução",
        entityName: preflight.returnCode,
        sellerUrl: `/erp/devolucoes?view=${returnRequestId}`,
        ctx: {
          reason: lockedReason,
          riskScore,
          notifySeller: false,
        },
      })
    }

    // 14. Send Notifications: Partner Email (SMTP2GO) + Partner In-App/PWA Push + Customer In-App/PWA Push
    const siteBaseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://dudit.com.br").replace(/\/+$/, "")
    const partnerReturnUrl = `${siteBaseUrl}/erp/devolucoes?view=${encodeURIComponent(returnRequestId)}`

    let partnerEmailSent = false
    let partnerNotifiedCount = 0
    let customerNotified = false

    const [partnerContact, partnerTeamIds] = await Promise.all([
      resolvePartnerOwnerContact(preflight.partnerId),
      getPartnerTeamUserIds(preflight.partnerId, MANAGEMENT_ROLES),
    ])

    await Promise.allSettled([
      // 14a. Email to partner via SMTP2GO
      (async () => {
        if (!partnerContact.ownerEmail) return
        const emailRes = await SMTP2GOService.sendEmail({
          to: [
            {
              email: partnerContact.ownerEmail,
              name: partnerContact.ownerName || preflight.storeName,
            },
          ],
          subject: `[Dudit] Reembolso ${refundTypeLabel} de ${formatBRL(lockedAmount)} executado pela mediação — Pedido #${preflight.orderNumber}`,
          html: getPartnerDuditRefundEmailHtml({
            recipientName: partnerContact.ownerName,
            storeName: preflight.storeName,
            returnCode: preflight.returnCode,
            orderNumber: preflight.orderNumber,
            customerName: preflight.customerName,
            refundType: lockedRefundType,
            amount: lockedAmount,
            reason: lockedReason,
            mpPaymentId: preflight.mpPaymentId!,
            mpRefundId,
            mpStatus: mpStatusNormalized,
            executedAt,
            returnUrl: partnerReturnUrl,
          }),
          text: getPartnerDuditRefundEmailText({
            recipientName: partnerContact.ownerName,
            storeName: preflight.storeName,
            returnCode: preflight.returnCode,
            orderNumber: preflight.orderNumber,
            customerName: preflight.customerName,
            refundType: lockedRefundType,
            amount: lockedAmount,
            reason: lockedReason,
            mpPaymentId: preflight.mpPaymentId!,
            mpRefundId,
            mpStatus: mpStatusNormalized,
            executedAt,
            returnUrl: partnerReturnUrl,
          }),
          userId: partnerContact.ownerUserId || undefined,
        })
        partnerEmailSent = Boolean(emailRes.success)
        if (!emailRes.success) {
          SecureLogger.error("[SUPER_ADMIN_MP_REFUND] Partner SMTP2GO email failed", {
            partnerId: preflight.partnerId,
            error: emailRes.error?.message,
          })
        }
      })(),

      // 14b. In-App + PWA Push to Partner management team
      (async () => {
        if (partnerTeamIds.length === 0) return
        await createNotificationsForUsers(partnerTeamIds, (uid) => ({
          userId: uid,
          type: "order_refunded",
          title: `Reembolso executado pela Dudit (${preflight.returnCode})`,
          message: `A equipe Dudit executou um reembolso ${refundTypeLabel} de ${formatBRL(lockedAmount)} via Mercado Pago no pedido #${preflight.orderNumber}. Motivo: ${lockedReason}`,
          entityType: "order",
          entityId: preflight.orderId,
          data: {
            audience: "seller",
            scope: "partner",
            partner_id: preflight.partnerId,
            store_id: preflight.storeId,
            store_name: preflight.storeName,
            return_request_id: returnRequestId,
            order_number: preflight.orderNumber,
            refund_id: refundRow.id,
            mp_refund_id: mpRefundId,
            amount: formatBRL(lockedAmount),
            dudit_action: true,
          },
          idempotencyKey: `dudit-mp-refund-partner:${refundRow.id}:${uid}`,
          origin: "system",
        }))
        partnerNotifiedCount = partnerTeamIds.length
      })(),

      // 14c. In-App + PWA Push to Customer
      (async () => {
        if (!preflight.buyerUserId) return
        const res = await createNotification({
          userId: preflight.buyerUserId,
          type: "order_refunded",
          title: `Reembolso aprovado pela Equipe Dudit — Pedido #${preflight.orderNumber}`,
          message: isInProcess
            ? `A Equipe Dudit processou seu reembolso ${refundTypeLabel} de ${formatBRL(lockedAmount)} via Mercado Pago (em processamento pelo banco/Pix). Acompanhe no histórico do pedido.`
            : `A Equipe Dudit realizou seu reembolso ${refundTypeLabel} de ${formatBRL(lockedAmount)} via Mercado Pago no pedido #${preflight.orderNumber}.`,
          entityType: "order",
          entityId: preflight.orderId,
          data: {
            audience: "customer",
            partner_id: preflight.partnerId,
            store_id: preflight.storeId,
            store_name: preflight.storeName,
            return_request_id: returnRequestId,
            order_number: preflight.orderNumber,
            orderNumber: preflight.orderNumber,
            customerName: preflight.customerName,
            storeName: preflight.storeName,
            amount: formatBRL(lockedAmount),
            mp_refund_id: mpRefundId,
            dudit_action: true,
          },
          idempotencyKey: `dudit-mp-refund-customer:${refundRow.id}:${preflight.buyerUserId}`,
          origin: "system",
        })
        customerNotified = Boolean(res.notification)
      })(),
    ])

    // 15. Immutable Admin Audit Log
    await adminAuditLog({
      adminUserId: adminUser.userId,
      actionType: AdminActionType.RETURN_MP_REFUND_EXECUTED,
      targetType: "return_request",
      targetId: returnRequestId,
      metadata: {
        challengeId,
        refundId: refundRow.id,
        orderId: preflight.orderId,
        orderNumber: preflight.orderNumber,
        partnerId: preflight.partnerId,
        storeId: preflight.storeId,
        storeName: preflight.storeName,
        mpPaymentId: preflight.mpPaymentId,
        mpRefundId,
        mpStatus: mpStatusNormalized,
        refundType: lockedRefundType,
        amount: lockedAmount,
        reason: lockedReason,
        orderCancelled,
        riskScore: typeof riskScore === "number" ? riskScore : null,
        otpSentToMasked: maskEmailForDisplay(consumedChallenge.sent_to_email),
        partnerEmailSent,
        partnerNotifiedCount,
        customerNotified,
        ip,
        userAgent,
      },
    })

    // 16. Post-refund housekeeping: caches, SLA auto-restore, Redis sync
    await Promise.allSettled([
      revalidateOrders(preflight.partnerId),
      revalidateOrderHistory(preflight.orderId),
      revalidateEntityTimeline("return_request", returnRequestId),
      revalidateEntityTimeline("order", preflight.orderId),
      revalidateTransactions(preflight.partnerId),
      safeRevalidateTag(TAGS.partner(preflight.partnerId)),
      (async () => {
        revalidatePath("/ddt-admin/returns")
        revalidatePath(`/ddt-admin/returns/${returnRequestId}`)
        revalidatePath("/erp/devolucoes")
        revalidatePath("/pedidos")
      })(),
      (async () => {
        if (!preflight.storeId) return
        const { tryRestoreResolvedSlaShowcases } = await import(
          "@/lib/services/showcase-sla-notifications.service"
        )
        await tryRestoreResolvedSlaShowcases({ storeId: preflight.storeId })
      })(),
      (async () => {
        if (!preflight.storeId) return
        const { syncToExploreRedis } = await import("@/lib/redis-sync")
        await syncToExploreRedis({ id: preflight.storeId, type: "loja", data: {} })
      })(),
    ])

    return {
      success: true,
      data: {
        refundId: refundRow.id,
        mpRefundId,
        mpStatus: mpStatusNormalized,
        amount: lockedAmount,
        refundType: lockedRefundType,
        orderCancelled,
        partnerEmailSent,
        partnerNotifiedCount,
        customerNotified,
      },
    }
  } catch (err: any) {
    // Defensive fallback: never leave a return_refunds row stuck in PROCESSING without mp_refund_id
    if (createdRefundId) {
      try {
        await adminDb
          .from("return_refunds")
          .update({
            status: "FAILED",
            error_message: `[FALLBACK] ${err?.message || "Erro inesperado ao executar reembolso MP"}`,
            updated_at: new Date().toISOString(),
          })
          .eq("id", createdRefundId)
          .eq("status", "PROCESSING")
          .is("mp_refund_id", null)
      } catch (fallbackErr) {
        SecureLogger.error("[SUPER_ADMIN_MP_REFUND] Failed to release stuck PROCESSING refund", {
          refundId: createdRefundId,
          error: fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr),
        })
      }

      if (adminUserIdForFallback) {
        await adminAuditLog({
          adminUserId: adminUserIdForFallback,
          actionType: AdminActionType.RETURN_MP_REFUND_FAILED,
          targetType: "return_request",
          metadata: {
            refundId: createdRefundId,
            error: err?.message || "Unexpected error",
          },
        })
      }
    }

    return {
      success: false,
      error: err?.message || "Erro inesperado ao executar reembolso no Mercado Pago.",
    }
  }
}
