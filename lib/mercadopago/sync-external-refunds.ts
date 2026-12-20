import { roundMoney } from "@/lib/returns/calculations"
import { shouldCancelOrderAfterRefund } from "@/lib/payments/seller-order-refund"
import { SecureLogger } from "@/lib/secure-logger"

export interface MpApiRefundRecord {
  id: string
  amount: number
  status: string
  date_created: string | null
  source: string | null
}

/**
 * Fetches all refunds for a Mercado Pago payment via GET /v1/payments/{id}/refunds.
 * Includes `X-Render-In-Process-Refunds: true` so asynchronous Pix refunds in
 * `in_process` state are returned immediately (even before `transaction_amount_refunded` updates).
 */
export async function fetchMercadoPagoPaymentRefunds(
  mpPaymentId: string,
  accessToken: string,
): Promise<MpApiRefundRecord[]> {
  const cleanId = String(mpPaymentId || "").trim()
  if (!cleanId || !accessToken) return []

  try {
    const res = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(cleanId)}/refunds`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json",
          "X-Render-In-Process-Refunds": "true",
        },
        signal: AbortSignal.timeout(10_000),
      },
    )

    if (!res.ok) return []
    const parsed = await res.json().catch(() => null)
    if (!Array.isArray(parsed)) return []

    return parsed
      .map((item: any) => ({
        id: item?.id != null ? String(item.id).trim() : "",
        amount: roundMoney(item?.amount ?? 0),
        status: String(item?.status || "").toLowerCase(),
        date_created: item?.date_created ? String(item.date_created) : null,
        source: item?.source?.name ? String(item.source.name) : null,
      }))
      .filter((r) => Boolean(r.id) && r.amount > 0)
  } catch (err) {
    SecureLogger.warn("[MP_REFUND_SYNC] Failed to fetch /v1/payments/{id}/refunds", {
      mpPaymentId: cleanId,
      error: err instanceof Error ? err.message : String(err),
    })
    return []
  }
}

/**
 * Computes the effective already-refunded amount on a Mercado Pago payment by taking
 * the maximum between `payment.transaction_amount_refunded` and the sum of active
 * (`approved`, `in_process`, `pending`) refunds returned by `/v1/payments/{id}/refunds`.
 */
export function computeEffectiveMpRefundedAmount(params: {
  transactionAmountRefunded: number | null | undefined
  mpRefunds: MpApiRefundRecord[]
  transactionAmount?: number | null | undefined
}): number {
  const fromPaymentField = roundMoney(Math.max(0, Number(params.transactionAmountRefunded || 0)))
  const fromRefundsList = roundMoney(
    (params.mpRefunds || [])
      .filter((r) => ["approved", "in_process", "pending"].includes(String(r.status || "").toLowerCase()))
      .reduce((sum, r) => sum + Math.max(0, Number(r.amount || 0)), 0),
  )

  const combined = roundMoney(Math.max(fromPaymentField, fromRefundsList))
  const txCap = roundMoney(Number(params.transactionAmount || 0))
  if (txCap > 0) {
    return roundMoney(Math.min(combined, txCap))
  }
  return combined
}

function formatBRL(value: number): string {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
}

export interface SyncExternalMpRefundsParams {
  supabase: any
  partnerId: string
  storeId: string | null
  storeName?: string | null
  orderId: string
  orderNumber: string
  customerId?: string | null
  buyerUserId?: string | null
  customerName?: string | null
  mpPaymentId: string
  mpTransactionAmount: number
  mpRefunds: MpApiRefundRecord[]
  totalOrderPaid?: number
  logOrderHistory?: boolean
  notifyCustomer?: boolean
}

export interface SyncExternalMpRefundsResult {
  syncedCount: number
  updatedCount: number
  shouldCancelOrder: boolean
}

/**
 * Idempotently syncs external refunds (created directly in the Mercado Pago app/panel)
 * into `return_refunds`, updates any `PROCESSING` refund that has transitioned to `APPROVED`,
 * logs newly discovered external refunds to the order timeline, and evaluates whether
 * 100% of the order's paid total has now been refunded.
 */
export async function syncExternalMercadoPagoRefunds(
  params: SyncExternalMpRefundsParams,
): Promise<SyncExternalMpRefundsResult> {
  const { supabase, partnerId, orderId, mpPaymentId, mpRefunds } = params
  const activeMpRefunds = (mpRefunds || []).filter((r) =>
    ["approved", "in_process", "pending"].includes(String(r.status || "").toLowerCase()),
  )

  if (activeMpRefunds.length === 0) {
    return { syncedCount: 0, updatedCount: 0, shouldCancelOrder: false }
  }

  const { data: existingRows } = await supabase
    .from("return_refunds")
    .select("id, mp_refund_id, status, amount, mp_payment_id")
    .eq("order_id", orderId)
    .eq("partner_id", partnerId)

  const existingByMpRefundId = new Map<string, any>()
  for (const row of existingRows || []) {
    if (row?.mp_refund_id) {
      existingByMpRefundId.set(String(row.mp_refund_id).trim(), row)
    }
  }

  let syncedCount = 0
  let updatedCount = 0
  const nowIso = new Date().toISOString()

  for (const mpRef of activeMpRefunds) {
    const isApproved = mpRef.status === "approved"
    const nextLocalStatus = isApproved ? "APPROVED" : "PROCESSING"
    const existing = existingByMpRefundId.get(mpRef.id)

    if (existing) {
      // Transition PROCESSING -> APPROVED when MP finishes settling an async Pix refund
      if (isApproved && String(existing.status || "").toUpperCase() === "PROCESSING") {
        const { error: updErr } = await supabase
          .from("return_refunds")
          .update({
            status: "APPROVED",
            mp_refund_status: mpRef.status,
            error_message: null,
            updated_at: nowIso,
          })
          .eq("id", existing.id)
          .eq("status", "PROCESSING")
        if (!updErr) updatedCount += 1
      }
      continue
    }

    // External refund performed directly in Mercado Pago app/panel -> insert idempotently
    const refundType: "full" | "partial" =
      params.mpTransactionAmount > 0 && mpRef.amount >= params.mpTransactionAmount - 0.01
        ? "full"
        : "partial"

    const { data: inserted, error: insErr } = await supabase
      .from("return_refunds")
      .insert({
        return_request_id: null,
        partner_id: partnerId,
        order_id: orderId,
        customer_id: params.customerId || null,
        store_id: params.storeId || null,
        amount: mpRef.amount,
        refund_type: refundType,
        status: nextLocalStatus,
        payment_provider: "Mercado Pago",
        payment_method: "Mercado Pago (Externo)",
        mp_payment_id: mpPaymentId,
        mp_refund_id: mpRef.id,
        mp_refund_status: mpRef.status,
        idempotency_key: `mp-external-refund:${mpRef.id}`,
        initiated_by_role: "seller",
        admin_reason: "Reembolso realizado diretamente no Mercado Pago",
        error_message: isApproved
          ? null
          : "Reembolso externo em processamento assíncrono no Mercado Pago (Pix/Banco Central).",
        created_at: mpRef.date_created || nowIso,
        updated_at: nowIso,
      })
      .select("id")
      .maybeSingle()

    if (insErr) {
      // 23505 = concurrent insert by webhook + preflight; safe to ignore
      if (insErr.code !== "23505") {
        SecureLogger.warn("[MP_REFUND_SYNC] Failed to insert external MP refund", {
          orderId,
          mpRefundId: mpRef.id,
          error: insErr.message,
        })
      }
      continue
    }

    if (inserted?.id) {
      syncedCount += 1
      existingByMpRefundId.set(mpRef.id, {
        id: inserted.id,
        mp_refund_id: mpRef.id,
        status: nextLocalStatus,
        amount: mpRef.amount,
        mp_payment_id: mpPaymentId,
      })

      if (params.logOrderHistory !== false) {
        try {
          const { logAuditEvent } = await import("@/lib/services/timeline.service")
          const typeLabel = refundType === "full" ? "integral" : "parcial"
          await logAuditEvent({
            partnerId,
            storeId: params.storeId,
            storeName: params.storeName || undefined,
            actorUserId: null,
            actorName: "Mercado Pago",
            entityType: "order",
            entityId: orderId,
            actionType: "refunded",
            changeLines: [
              `Reembolso ${typeLabel} de ${formatBRL(mpRef.amount)} detectado diretamente no Mercado Pago.`,
              isApproved
                ? "Status no Mercado Pago: aprovado e estornado."
                : "Status no Mercado Pago: em processamento (Pix/Banco Central).",
              `ID do reembolso Mercado Pago: ${mpRef.id}.`,
            ],
            source: "system",
            metadata: {
              external_mp_refund: true,
              refund_id: inserted.id,
              refund_type: refundType,
              refund_amount: mpRef.amount,
              mpPaymentId,
              mpRefundId: mpRef.id,
              mp_status: mpRef.status,
            },
          })
        } catch (auditErr) {
          SecureLogger.warn("[MP_REFUND_SYNC] Failed to log external refund to timeline", {
            orderId,
            mpRefundId: mpRef.id,
            error: auditErr instanceof Error ? auditErr.message : String(auditErr),
          })
        }
      }

      if (params.notifyCustomer && params.buyerUserId) {
        try {
          const { createNotification } = await import("@/lib/services/notification.service")
          const typeLabel = refundType === "full" ? "integral" : "parcial"
          await createNotification({
            userId: params.buyerUserId,
            type: "order_refunded",
            title: `Reembolso realizado — Pedido #${params.orderNumber}`,
            message: isApproved
              ? `Um reembolso ${typeLabel} de ${formatBRL(mpRef.amount)} via Mercado Pago foi confirmado no pedido #${params.orderNumber}.`
              : `Um reembolso ${typeLabel} de ${formatBRL(mpRef.amount)} via Mercado Pago está em processamento no pedido #${params.orderNumber}.`,
            entityType: "order",
            entityId: orderId,
            data: {
              audience: "customer",
              partner_id: partnerId,
              store_id: params.storeId,
              store_name: params.storeName || undefined,
              order_number: params.orderNumber,
              orderNumber: params.orderNumber,
              customerName: params.customerName || undefined,
              storeName: params.storeName || undefined,
              amount: formatBRL(mpRef.amount),
              mp_refund_id: mpRef.id,
            },
            idempotencyKey: `mp-external-refund-customer:${mpRef.id}:${params.buyerUserId}`,
            origin: "system",
          })
        } catch {
          // non-blocking
        }
      }
    }
  }

  // Evaluate whether total refunded across ALL methods (MP + manual) now covers 100% of paid total
  let shouldCancelOrder = false
  if (typeof params.totalOrderPaid === "number" && params.totalOrderPaid > 0) {
    const { data: allRefundsNow } = await supabase
      .from("return_refunds")
      .select("amount, status")
      .eq("order_id", orderId)
      .eq("partner_id", partnerId)
      .in("status", ["APPROVED", "PROCESSING", "MANUAL"])

    const totalRefundedAcrossOrder = roundMoney(
      (allRefundsNow || []).reduce((sum: number, r: any) => sum + Number(r?.amount || 0), 0),
    )

    shouldCancelOrder = shouldCancelOrderAfterRefund({
      totalOrderPaid: params.totalOrderPaid,
      totalRefundedAcrossOrderAfter: totalRefundedAcrossOrder,
    })
  }

  return { syncedCount, updatedCount, shouldCancelOrder }
}
