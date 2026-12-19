import { roundMoney, getOrderAmountPaid } from "@/lib/returns/calculations"
import { getLegReceivedAmount } from "@/lib/payments/payment-ledger"

export type RefundLegKind = "mercadopago" | "manual"

export interface ExtractedOrderPaymentLeg {
  legKey: string
  kind: RefundLegKind
  label: string
  paymentMethod: string
  provider: string
  mpPaymentId: string | null
  paidAmount: number
  paymentKind: string | null
  financeAccountId: string | null
}

export interface AvailableOrderRefundLeg {
  legKey: string
  kind: RefundLegKind
  label: string
  paymentMethod: string
  provider: string
  mpPaymentId: string | null
  paidAmount: number
  alreadyRefundedAmount: number
  remainingRefundableAmount: number
  eligible: boolean
  ineligibleReason: string | null
  mpStatus: string | null
  mpStatusDetail: string | null
  mpPaymentMethodId: string | null
  mpPaymentTypeId: string | null
  mpDateApproved: string | null
  daysElapsed: number | null
  daysRemaining: number | null
  within180Days: boolean
  financeAccountId: string | null
}

export interface RequestedRefundLegInput {
  legKey: string
  amount: number
}

export interface LockedRefundLeg {
  legKey: string
  kind: RefundLegKind
  label: string
  paymentMethod: string
  mpPaymentId: string | null
  amount: number
  refundType: "full" | "partial"
  financeAccountId: string | null
}

export interface MultiLegValidationResult {
  valid: boolean
  error?: string
  lockedLegs: LockedRefundLeg[]
  totalAmount: number
  totalMpAmount: number
  totalManualAmount: number
  hasMpLegs: boolean
  hasManualLegs: boolean
  overallRefundType: "full" | "partial"
}

export function formatMpMethodDisplayLabel(
  method?: string | null,
  type?: string | null,
  fallback?: string | null,
): string {
  const m = String(method || "").toLowerCase()
  const t = String(type || "").toLowerCase()
  if (m === "pix" || t === "bank_transfer") return "Pix (Mercado Pago)"
  if (m.includes("bol") || m === "pec" || t === "ticket") return "Boleto (Mercado Pago)"
  if (t === "credit_card") return `Cartão de crédito${method ? ` (${method})` : ""} (Mercado Pago)`
  if (t === "debit_card") return `Cartão de débito${method ? ` (${method})` : ""} (Mercado Pago)`
  if (m === "account_money") return "Saldo Mercado Pago"
  if (m === "consumer_credits" || t === "digital_currency") return "Mercado Crédito / Parcelado (Mercado Pago)"
  if (fallback && fallback.trim()) {
    return fallback.toLowerCase().includes("mercado") ? fallback.trim() : `${fallback.trim()} (Mercado Pago)`
  }
  return method || type || "Mercado Pago"
}

/**
 * Extracts all paid legs from an order (multiple Mercado Pago legs + direct/manual legs).
 * - Deduplicates Mercado Pago legs by `mpPaymentId`.
 * - Includes `order.mp_payment_id` if not already present in `payment_breakdown`.
 * - Preserves every non-MP paid leg (Dinheiro, Pix direto, Maquininha, etc.) so sellers
 *   can choose exact refund amounts per payment method.
 */
export function extractOrderPaymentLegs(order: {
  payment_breakdown?: unknown
  mp_payment_id?: string | null
  payment_provider?: string | null
  payment_method?: string | null
  finance_account_id?: string | null
  amount_paid?: number | null
  paid_amount?: number | null
  total_amount?: number | null
}): ExtractedOrderPaymentLeg[] {
  const breakdown = Array.isArray(order?.payment_breakdown) ? (order.payment_breakdown as any[]) : []
  const mpById = new Map<string, ExtractedOrderPaymentLeg>()
  const manualLegs: ExtractedOrderPaymentLeg[] = []

  const defaultFinanceAccountId = order?.finance_account_id ? String(order.finance_account_id) : null

  breakdown.forEach((entry: any, idx: number) => {
    if (!entry || typeof entry !== "object") return
    const received = roundMoney(getLegReceivedAmount(entry))
    if (received <= 0.009) return

    const rawMpId = entry.mpPaymentId ? String(entry.mpPaymentId).trim() : ""
    const entryMethod = String(entry.method || entry.paymentMethod || "").trim()
    const entryProvider = String(entry.provider || "").trim()
    const entryAccountId =
      entry.financeAccountId || entry.accountId || entry.account_id || defaultFinanceAccountId || null

    if (rawMpId) {
      const existing = mpById.get(rawMpId)
      if (existing) {
        existing.paidAmount = roundMoney(existing.paidAmount + received)
      } else {
        mpById.set(rawMpId, {
          legKey: `mp:${rawMpId}`,
          kind: "mercadopago",
          label: formatMpMethodDisplayLabel(
            entry.mpPaymentMethodId || null,
            entry.mpPaymentTypeId || null,
            entryMethod || "Mercado Pago",
          ),
          paymentMethod: entryMethod || "Mercado Pago",
          provider: "Mercado Pago",
          mpPaymentId: rawMpId,
          paidAmount: received,
          paymentKind: entry.paymentKind ? String(entry.paymentKind) : null,
          financeAccountId: entryAccountId ? String(entryAccountId) : null,
        })
      }
      return
    }

    const methodLabel = entryMethod || "Pagamento Manual"
    manualLegs.push({
      legKey: `manual:${idx}`,
      kind: "manual",
      label: methodLabel,
      paymentMethod: methodLabel,
      provider: entryProvider || "Manual",
      mpPaymentId: null,
      paidAmount: received,
      paymentKind: entry.paymentKind ? String(entry.paymentKind) : null,
      financeAccountId: entryAccountId ? String(entryAccountId) : null,
    })
  })

  // Ensure order.mp_payment_id is included if it wasn't already inside payment_breakdown
  const topLevelMpId = order?.mp_payment_id ? String(order.mp_payment_id).trim() : ""
  if (topLevelMpId && !mpById.has(topLevelMpId)) {
    const manualSum = roundMoney(manualLegs.reduce((s, l) => s + l.paidAmount, 0))
    const orderPaid = roundMoney(getOrderAmountPaid(order))
    const fallbackMpAmount = roundMoney(Math.max(0, orderPaid - manualSum)) || orderPaid

    // If a breakdown entry was labeled Mercado Pago without mpPaymentId, attach it instead of duplicating
    const unlabeledMpIdx = manualLegs.findIndex(
      (l) =>
        l.provider.toLowerCase().includes("mercado") ||
        l.paymentMethod.toLowerCase().includes("mercado"),
    )

    if (unlabeledMpIdx >= 0) {
      const [promoted] = manualLegs.splice(unlabeledMpIdx, 1)
      mpById.set(topLevelMpId, {
        legKey: `mp:${topLevelMpId}`,
        kind: "mercadopago",
        label: formatMpMethodDisplayLabel(null, null, promoted.paymentMethod),
        paymentMethod: promoted.paymentMethod || "Mercado Pago",
        provider: "Mercado Pago",
        mpPaymentId: topLevelMpId,
        paidAmount: promoted.paidAmount,
        paymentKind: promoted.paymentKind,
        financeAccountId: promoted.financeAccountId,
      })
    } else {
      mpById.set(topLevelMpId, {
        legKey: `mp:${topLevelMpId}`,
        kind: "mercadopago",
        label: formatMpMethodDisplayLabel(null, null, order?.payment_method || "Mercado Pago"),
        paymentMethod: String(order?.payment_method || "Mercado Pago"),
        provider: "Mercado Pago",
        mpPaymentId: topLevelMpId,
        paidAmount: fallbackMpAmount,
        paymentKind: null,
        financeAccountId: defaultFinanceAccountId,
      })
    }
  }

  const allLegs: ExtractedOrderPaymentLeg[] = [...mpById.values(), ...manualLegs]

  // Fallback when order has no breakdown and no mp_payment_id, but has paid amount
  if (allLegs.length === 0) {
    const orderPaid = roundMoney(getOrderAmountPaid(order))
    if (orderPaid > 0.009) {
      const methodLabel = String(order?.payment_method || "Pagamento Manual").trim() || "Pagamento Manual"
      allLegs.push({
        legKey: "manual:0",
        kind: "manual",
        label: methodLabel,
        paymentMethod: methodLabel,
        provider: String(order?.payment_provider || "Manual"),
        mpPaymentId: null,
        paidAmount: orderPaid,
        paymentKind: null,
        financeAccountId: defaultFinanceAccountId,
      })
    }
  }

  return allLegs
}

/**
 * Computes already-refunded amounts per manual leg from existing `return_refunds` rows.
 * Only counts rows with status in ('MANUAL', 'APPROVED') and no `mp_payment_id`.
 * Matches by exact `legKey` tag in `idempotency_key` first, then falls back to `payment_method`.
 */
export function allocateExistingManualRefundsToLegs(
  manualLegs: ExtractedOrderPaymentLeg[],
  existingRefunds: Array<{
    status: string
    amount: number
    mp_payment_id: string | null
    payment_method?: string | null
    idempotency_key?: string | null
  }>,
): Map<string, number> {
  const refundedByLeg = new Map<string, number>()
  for (const leg of manualLegs) {
    refundedByLeg.set(leg.legKey, 0)
  }

  const settledManualRows = existingRefunds.filter((r) => {
    const st = String(r.status || "").toUpperCase()
    const methodLower = String(r.payment_method || "").toLowerCase()
    const isMpLabeled = methodLower.includes("mercado")
    return !r.mp_payment_id && !isMpLabeled && (st === "MANUAL" || st === "APPROVED")
  })

  for (const row of settledManualRows) {
    let remainingRowAmount = roundMoney(row.amount)
    if (remainingRowAmount <= 0) continue

    // 1. Try exact legKey encoded in idempotency_key (e.g. "seller-manual-refund:<challengeId>:manual:1")
    const idem = String(row.idempotency_key || "")
    const matchedByKey = manualLegs.find((l) => idem.endsWith(`:${l.legKey}`))
    if (matchedByKey) {
      const prev = refundedByLeg.get(matchedByKey.legKey) || 0
      refundedByLeg.set(matchedByKey.legKey, roundMoney(prev + remainingRowAmount))
      continue
    }

    // 2. Fallback: allocate to legs with matching payment_method
    const rowMethod = String(row.payment_method || "").trim().toLowerCase()
    const matchingMethodLegs = manualLegs.filter(
      (l) => l.paymentMethod.trim().toLowerCase() === rowMethod,
    )
    const candidates = matchingMethodLegs.length > 0 ? matchingMethodLegs : manualLegs

    for (const leg of candidates) {
      if (remainingRowAmount <= 0.009) break
      const prev = refundedByLeg.get(leg.legKey) || 0
      const capacity = roundMoney(Math.max(0, leg.paidAmount - prev))
      if (capacity <= 0) continue
      const alloc = roundMoney(Math.min(capacity, remainingRowAmount))
      refundedByLeg.set(leg.legKey, roundMoney(prev + alloc))
      remainingRowAmount = roundMoney(remainingRowAmount - alloc)
    }
  }

  return refundedByLeg
}

/**
 * Validates a seller's requested per-leg refund amounts against live available legs.
 */
export function validateMultiLegRefundPlan(params: {
  requestedLegs: RequestedRefundLegInput[]
  availableLegs: AvailableOrderRefundLeg[]
}): MultiLegValidationResult {
  const availableMap = new Map(params.availableLegs.map((l) => [l.legKey, l]))
  const seenKeys = new Set<string>()
  const lockedLegs: LockedRefundLeg[] = []

  for (const req of params.requestedLegs) {
    const cleanAmount = roundMoney(req.amount)
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) continue

    if (seenKeys.has(req.legKey)) {
      return {
        valid: false,
        error: "Meio de pagamento duplicado na solicitação de reembolso.",
        lockedLegs: [],
        totalAmount: 0,
        totalMpAmount: 0,
        totalManualAmount: 0,
        hasMpLegs: false,
        hasManualLegs: false,
        overallRefundType: "partial",
      }
    }
    seenKeys.add(req.legKey)

    const leg = availableMap.get(req.legKey)
    if (!leg) {
      return {
        valid: false,
        error: "Um dos meios de pagamento informados não pertence a este pedido.",
        lockedLegs: [],
        totalAmount: 0,
        totalMpAmount: 0,
        totalManualAmount: 0,
        hasMpLegs: false,
        hasManualLegs: false,
        overallRefundType: "partial",
      }
    }

    if (!leg.eligible) {
      return {
        valid: false,
        error:
          leg.ineligibleReason ||
          `O meio de pagamento "${leg.label}" não está elegível para reembolso.`,
        lockedLegs: [],
        totalAmount: 0,
        totalMpAmount: 0,
        totalManualAmount: 0,
        hasMpLegs: false,
        hasManualLegs: false,
        overallRefundType: "partial",
      }
    }

    if (cleanAmount > leg.remainingRefundableAmount + 0.009) {
      return {
        valid: false,
        error: `O valor informado para "${leg.label}" (${cleanAmount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}) excede o saldo disponível (${leg.remainingRefundableAmount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}).`,
        lockedLegs: [],
        totalAmount: 0,
        totalMpAmount: 0,
        totalManualAmount: 0,
        hasMpLegs: false,
        hasManualLegs: false,
        overallRefundType: "partial",
      }
    }

    const normalizedLegAmount = roundMoney(Math.min(cleanAmount, leg.remainingRefundableAmount))
    const legRefundType: "full" | "partial" =
      normalizedLegAmount >= leg.remainingRefundableAmount - 0.009 ? "full" : "partial"

    lockedLegs.push({
      legKey: leg.legKey,
      kind: leg.kind,
      label: leg.label,
      paymentMethod: leg.paymentMethod,
      mpPaymentId: leg.mpPaymentId,
      amount: normalizedLegAmount,
      refundType: legRefundType,
      financeAccountId: leg.financeAccountId,
    })
  }

  if (lockedLegs.length === 0) {
    return {
      valid: false,
      error: "Informe um valor maior que R$ 0,00 em pelo menos um meio de pagamento.",
      lockedLegs: [],
      totalAmount: 0,
      totalMpAmount: 0,
      totalManualAmount: 0,
      hasMpLegs: false,
      hasManualLegs: false,
      overallRefundType: "partial",
    }
  }

  const totalAmount = roundMoney(lockedLegs.reduce((s, l) => s + l.amount, 0))
  const totalMpAmount = roundMoney(
    lockedLegs.filter((l) => l.kind === "mercadopago").reduce((s, l) => s + l.amount, 0),
  )
  const totalManualAmount = roundMoney(
    lockedLegs.filter((l) => l.kind === "manual").reduce((s, l) => s + l.amount, 0),
  )
  const totalAvailableRemaining = roundMoney(
    params.availableLegs.reduce((s, l) => s + (l.eligible ? l.remainingRefundableAmount : 0), 0),
  )

  const overallRefundType: "full" | "partial" =
    totalAvailableRemaining > 0 && totalAmount >= totalAvailableRemaining - 0.01
      ? "full"
      : "partial"

  return {
    valid: true,
    lockedLegs,
    totalAmount,
    totalMpAmount,
    totalManualAmount,
    hasMpLegs: totalMpAmount > 0,
    hasManualLegs: totalManualAmount > 0,
    overallRefundType,
  }
}

/**
 * Determines whether an order should be automatically marked as `cancelled` after a refund.
 * Only returns `true` when the total refunded across ALL payment methods on the order
 * (Mercado Pago + manual/direct) covers 100% of the total paid amount of the order.
 */
export function shouldCancelOrderAfterRefund(params: {
  totalOrderPaid: number
  totalRefundedAcrossOrderAfter: number
}): boolean {
  const paid = roundMoney(params.totalOrderPaid)
  const refunded = roundMoney(params.totalRefundedAcrossOrderAfter)
  if (!Number.isFinite(paid) || paid <= 0) return false
  return refunded >= paid - 0.01
}
