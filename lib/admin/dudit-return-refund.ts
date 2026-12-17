import { createHash, randomInt, timingSafeEqual } from "crypto"
import { roundMoney } from "@/lib/returns/calculations"

export const MP_REFUND_WINDOW_DAYS = 180
export const SUPER_ADMIN_REFUND_OTP_TTL_MINUTES = 10
export const SUPER_ADMIN_REFUND_OTP_MAX_ATTEMPTS = 5
export const SUPER_ADMIN_REFUND_CONFIRMATION_PHRASE = "REEMBOLSAR"

/**
 * Generates a cryptographically secure 6-digit numeric OTP code (100000..999999).
 */
export function generateSixDigitOtp(): string {
  return String(randomInt(100000, 1000000))
}

/**
 * Computes a salted SHA-256 hash binding an OTP code to a specific challenge ID.
 */
export function hashRefundOtpCode(challengeId: string, code: string): string {
  const normalizedCode = String(code || "").replace(/\s+/g, "").trim()
  return createHash("sha256")
    .update(`${challengeId}:${normalizedCode}`)
    .digest("hex")
}

/**
 * Constant-time verification of a submitted OTP code against the stored SHA-256 hash.
 */
export function verifyRefundOtpCode(
  challengeId: string,
  submittedCode: string,
  storedHash: string,
): boolean {
  const normalized = String(submittedCode || "").replace(/\s+/g, "").trim()
  if (!/^\d{6}$/.test(normalized) || !storedHash) return false
  const candidateHash = hashRefundOtpCode(challengeId, normalized)
  const a = Buffer.from(candidateHash, "hex")
  const b = Buffer.from(storedHash, "hex")
  if (a.length !== b.length || a.length === 0) return false
  return timingSafeEqual(a, b)
}

/**
 * Masks an email address for UI feedback (e.g., "usedudit@gmail.com" -> "us***@gmail.com").
 */
export function maskEmailForDisplay(email: string): string {
  const trimmed = String(email || "").trim()
  const atIndex = trimmed.indexOf("@")
  if (atIndex <= 0) return "***"
  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex)
  if (local.length <= 2) return `${local[0] || "*"}***${domain}`
  return `${local.slice(0, 2)}***${domain}`
}

/**
 * Computes Mercado Pago 180-day refund window eligibility from approval date.
 */
export function evaluateMercadoPagoRefundWindow(
  approvedAtIso: string | null | undefined,
  nowMs: number = Date.now(),
): {
  withinWindow: boolean
  daysElapsed: number | null
  daysRemaining: number | null
  approvedAt: string | null
} {
  if (!approvedAtIso) {
    return {
      withinWindow: true,
      daysElapsed: null,
      daysRemaining: null,
      approvedAt: null,
    }
  }
  const parsed = new Date(approvedAtIso)
  if (Number.isNaN(parsed.getTime())) {
    return {
      withinWindow: true,
      daysElapsed: null,
      daysRemaining: null,
      approvedAt: null,
    }
  }

  const elapsedMs = Math.max(0, nowMs - parsed.getTime())
  const daysElapsed = Math.floor(elapsedMs / (1000 * 60 * 60 * 24))
  const exactDays = elapsedMs / (1000 * 60 * 60 * 24)
  const withinWindow = exactDays <= MP_REFUND_WINDOW_DAYS
  const daysRemaining = Math.max(0, Math.floor(MP_REFUND_WINDOW_DAYS - exactDays))

  return {
    withinWindow,
    daysElapsed,
    daysRemaining,
    approvedAt: parsed.toISOString(),
  }
}

export interface RefundAmountValidationResult {
  valid: boolean
  normalizedAmount: number
  error?: string
}

/**
 * Validates requested refund amount against live Mercado Pago remaining refundable balance.
 */
export function validateSuperAdminRefundAmount(params: {
  refundType: "full" | "partial"
  requestedAmount: number
  remainingRefundableAmount: number
}): RefundAmountValidationResult {
  const remaining = roundMoney(params.remainingRefundableAmount)
  const requested = roundMoney(params.requestedAmount)

  if (!Number.isFinite(remaining) || remaining <= 0) {
    return {
      valid: false,
      normalizedAmount: 0,
      error: "Este pagamento já foi totalmente reembolsado no Mercado Pago (saldo estornável zerado).",
    }
  }

  if (params.refundType === "full") {
    return {
      valid: true,
      normalizedAmount: remaining,
    }
  }

  if (!Number.isFinite(requested) || requested <= 0) {
    return {
      valid: false,
      normalizedAmount: 0,
      error: "Informe um valor de reembolso maior que R$ 0,00.",
    }
  }

  if (requested > remaining + 0.009) {
    return {
      valid: false,
      normalizedAmount: 0,
      error: `O valor informado (${requested.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}) excede o saldo disponível para estorno no Mercado Pago (${remaining.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}).`,
    }
  }

  return {
    valid: true,
    normalizedAmount: Math.min(requested, remaining),
  }
}

/**
 * Builds the exact JSON payload for POST /v1/payments/{id}/refunds.
 * - Full refund with no prior partial refunds: empty body `{}` (official MP full refund)
 * - Partial refund or remaining refund after prior partial: `{ amount: XX.XX }`
 */
export function buildMercadoPagoRefundPayload(params: {
  refundType: "full" | "partial"
  amount: number
  mpTransactionAmount: number
  mpAlreadyRefundedAmount: number
}): Record<string, number> {
  const cleanAmount = roundMoney(params.amount)
  const alreadyRefunded = roundMoney(params.mpAlreadyRefundedAmount)
  const totalTx = roundMoney(params.mpTransactionAmount)

  const isPureFullRefund =
    params.refundType === "full" &&
    alreadyRefunded <= 0.009 &&
    totalTx > 0 &&
    Math.abs(cleanAmount - totalTx) < 0.01

  if (isPureFullRefund) {
    return {}
  }

  return { amount: Number(cleanAmount.toFixed(2)) }
}

/**
 * Translates common Mercado Pago Refund API errors into clear Portuguese messages.
 */
export function humanizeMercadoPagoRefundError(
  statusCode: number,
  mpPayload: Record<string, any> | null | undefined,
): string {
  const rawMessage = String(mpPayload?.message || mpPayload?.error || "").trim()
  const lower = rawMessage.toLowerCase()
  const causeCodes: string[] = Array.isArray(mpPayload?.cause)
    ? mpPayload.cause.map((c: any) => String(c?.code || c?.description || "")).filter(Boolean)
    : []
  const causeText = causeCodes.join(" | ").toLowerCase()
  const combined = `${lower} ${causeText}`

  if (statusCode === 401 || statusCode === 403 || combined.includes("unauthorized") || combined.includes("invalid_token")) {
    return "Autorização do Mercado Pago do vendedor inválida ou revogada. Não é possível executar o reembolso sem o OAuth ativo da loja."
  }
  if (combined.includes("insufficient") || combined.includes("not enough money") || combined.includes("balance") || combined.includes("2073")) {
    return "Saldo insuficiente na conta Mercado Pago do vendedor para cobrir este reembolso no momento."
  }
  if (combined.includes("180") || combined.includes("expired") || combined.includes("time") || combined.includes("window")) {
    return "O prazo máximo de 180 dias do Mercado Pago para reembolsar este pagamento foi excedido."
  }
  if (combined.includes("already refunded") || combined.includes("amount exceeds") || combined.includes("greater than") || combined.includes("2060")) {
    return "O valor solicitado excede o saldo disponível para reembolso ou o pagamento já foi estornado no Mercado Pago."
  }
  if (statusCode === 404 || combined.includes("not found")) {
    return "Pagamento não encontrado na conta Mercado Pago do vendedor."
  }

  if (rawMessage) {
    return `Mercado Pago recusou o reembolso (HTTP ${statusCode}): ${rawMessage}`
  }

  return `Falha ao processar reembolso no Mercado Pago (HTTP ${statusCode}).`
}
