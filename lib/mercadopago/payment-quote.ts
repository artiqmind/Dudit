import "server-only"
import { createHmac, timingSafeEqual } from "crypto"
import { getSupabaseSecretKey, getSupabaseSecretKeyCandidates } from "@/lib/supabase/secret-key"

type PaymentQuote = {
  userId: string
  partnerId: string
  maxAmount: number
  expiresAt: number
  orderId?: string
}

function getSecret() {
  const secret = getSupabaseSecretKey()
  if (!secret) throw new Error("Payment quote secret is not configured")
  return secret
}

function sign(payload: string, secret = getSecret()) {
  return createHmac("sha256", secret).update(payload).digest("base64url")
}

export function issuePaymentQuote(input: Omit<PaymentQuote, "expiresAt">, ttlSeconds = 600) {
  const payload = Buffer.from(JSON.stringify({
    ...input,
    maxAmount: Math.round(input.maxAmount * 100) / 100,
    expiresAt: Math.floor(Date.now() / 1000) + ttlSeconds,
  })).toString("base64url")
  return `${payload}.${sign(payload)}`
}

export function verifyPaymentQuote(token: string, expected: { userId: string; partnerId: string; amount: number; orderId?: string }) {
  try {
    const [payload, signature] = token.split(".")
    if (!payload || !signature) return { valid: false as const, error: "Cotação de pagamento inválida." }
    const secrets = getSupabaseSecretKeyCandidates()
    if (secrets.length === 0) throw new Error("Payment quote secret is not configured")
    const signatureBuf = Buffer.from(signature)
    const signatureMatches = secrets.some((secret) => {
      const expectedSignature = sign(payload, secret)
      return signature.length === expectedSignature.length && timingSafeEqual(signatureBuf, Buffer.from(expectedSignature))
    })
    if (!signatureMatches) {
      return { valid: false as const, error: "Cotação de pagamento inválida." }
    }
    const quote = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as PaymentQuote
    if (quote.userId !== expected.userId || quote.partnerId !== expected.partnerId) {
      return { valid: false as const, error: "Cotação de pagamento não pertence ao contexto atual." }
    }
    if ((quote.orderId || undefined) !== (expected.orderId || undefined)) {
      return { valid: false as const, error: "Cotação de pagamento não pertence a este pedido." }
    }
    if (!Number.isFinite(quote.maxAmount) || quote.maxAmount <= 0 || quote.expiresAt < Math.floor(Date.now() / 1000)) {
      return { valid: false as const, error: "Cotação de pagamento expirada." }
    }
    if (expected.amount > quote.maxAmount + 0.01) {
      return { valid: false as const, error: "O valor do pagamento excede o total autorizado." }
    }
    return { valid: true as const, quote }
  } catch {
    return { valid: false as const, error: "Cotação de pagamento inválida." }
  }
}
