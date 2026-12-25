import "server-only"

import { createHmac, randomBytes, randomUUID } from "crypto"
import { createAdminClient } from "@/lib/supabase/server"
import { encrypt, decrypt } from "@/lib/cryptoService"
import type { PublicApiWebhookEvent } from "./types"

const WEBHOOK_TIMEOUT_MS = 8_000

/**
 * Generates a webhook signing secret (whsec_...) and its encrypted representation.
 */
export function generateWebhookSecret(): { rawSecret: string; encrypted: string } {
  const rawSecret = `whsec_${randomBytes(24).toString("hex")}`
  const encrypted = encrypt(rawSecret, "public_api_webhook")
  return { rawSecret, encrypted }
}

/**
 * Computes HMAC-SHA256 signature header value for outbound webhook deliveries.
 */
export function signWebhookPayload(secret: string, timestamp: string, rawBody: string): string {
  const digest = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex")
  return `sha256=${digest}`
}

/**
 * Validates a webhook URL and blocks SSRF targets (localhost, private/link-local/metadata IPs).
 */
export function validateWebhookUrl(rawUrl: string): { valid: true; url: string } | { valid: false; error: string } {
  const trimmed = rawUrl.trim()
  if (trimmed.length < 8 || trimmed.length > 500) {
    return { valid: false, error: "URL do webhook deve ter entre 8 e 500 caracteres." }
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return { valid: false, error: "URL do webhook inválida." }
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, error: "URL do webhook deve usar HTTPS." }
  }

  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") {
    return { valid: false, error: "Em produção, a URL do webhook deve usar HTTPS." }
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.startsWith("127.") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("fe80:")
  ) {
    return { valid: false, error: "Endereços locais ou privados não são permitidos para webhooks." }
  }

  return { valid: true, url: parsed.toString() }
}

async function deliverSingleWebhook(params: {
  webhookId: string
  url: string
  secretEncrypted: string
  event: string
  data: Record<string, unknown>
}): Promise<{ ok: boolean; statusCode: number | null; error?: string }> {
  const urlCheck = validateWebhookUrl(params.url)
  if (!urlCheck.valid) {
    return { ok: false, statusCode: null, error: urlCheck.error }
  }

  let secret: string
  try {
    secret = decrypt(params.secretEncrypted, "public_api_webhook")
  } catch {
    return { ok: false, statusCode: null, error: "Falha ao descriptografar segredo do webhook." }
  }

  const deliveryId = randomUUID()
  const timestamp = String(Math.floor(Date.now() / 1000))
  const rawBody = JSON.stringify({
    id: deliveryId,
    event: params.event,
    created_at: new Date().toISOString(),
    data: params.data,
  })
  const signature = signWebhookPayload(secret, timestamp, rawBody)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS)

  let statusCode: number | null = null
  let errorMsg: string | null = null
  let ok = false

  try {
    const res = await fetch(urlCheck.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Dudit-Webhooks/1.0",
        "X-Dudit-Event": params.event,
        "X-Dudit-Delivery": deliveryId,
        "X-Dudit-Timestamp": timestamp,
        "X-Dudit-Signature": signature,
      },
      body: rawBody,
      signal: controller.signal,
    })
    statusCode = res.status
    ok = res.ok
    if (!ok) {
      errorMsg = `HTTP ${res.status}`
    }
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : "Erro de rede ao enviar webhook"
  } finally {
    clearTimeout(timer)
  }

  const supabase = createAdminClient()
  try {
    const { data: current } = await supabase
      .from("partner_webhooks")
      .select("consecutive_failures")
      .eq("id", params.webhookId)
      .maybeSingle()

    const nextFailures = ok ? 0 : Number(current?.consecutive_failures || 0) + 1

    await supabase
      .from("partner_webhooks")
      .update({
        last_triggered_at: new Date().toISOString(),
        last_status_code: statusCode,
        last_error: errorMsg ? errorMsg.slice(0, 250) : null,
        consecutive_failures: nextFailures,
      })
      .eq("id", params.webhookId)
  } catch {
    // Non-fatal telemetry update
  }

  return { ok, statusCode, error: errorMsg ?? undefined }
}

/**
 * Dispatches an event to all active webhooks subscribed by the partner.
 * Never throws (safe for fire-and-forget usage in order flows).
 */
export async function dispatchPartnerWebhook(
  partnerId: string,
  event: PublicApiWebhookEvent,
  data: Record<string, unknown>
): Promise<void> {
  try {
    const supabase = createAdminClient()
    const { data: webhooks } = await supabase
      .from("partner_webhooks")
      .select("id, url, secret_encrypted, events")
      .eq("partner_id", partnerId)
      .eq("is_active", true)

    const targets = (webhooks || []).filter(
      (wh: any) => Array.isArray(wh.events) && wh.events.includes(event)
    )
    if (targets.length === 0) return

    await Promise.allSettled(
      targets.map((wh: any) =>
        deliverSingleWebhook({
          webhookId: wh.id,
          url: wh.url,
          secretEncrypted: wh.secret_encrypted,
          event,
          data,
        })
      )
    )
  } catch (err) {
    console.error(`[public-api] Failed to dispatch webhook ${event} for partner ${partnerId}:`, err)
  }
}

/**
 * Loads an order summary and dispatches a webhook event to the order's partner.
 */
export async function dispatchOrderWebhookEvent(
  orderId: string,
  event: PublicApiWebhookEvent,
  extra?: Record<string, unknown>
): Promise<void> {
  try {
    const supabase = createAdminClient()
    const { data: order } = await supabase
      .from("orders")
      .select(`
        id,
        partner_id,
        order_number,
        total_amount,
        paid_amount,
        situation,
        delivery_status,
        delivery_type,
        payment_method,
        customer_name,
        created_at,
        order_items (
          id,
          product_id,
          variant_id,
          product_name,
          product_price,
          quantity,
          subtotal,
          products ( sku, gtin ),
          product_variants ( sku, variant_name )
        )
      `)
      .eq("id", orderId)
      .maybeSingle()

    if (!order?.partner_id) return

    const items = ((order as any).order_items || []).map((it: any) => {
      const prod = Array.isArray(it.products) ? it.products[0] : it.products
      const variant = Array.isArray(it.product_variants) ? it.product_variants[0] : it.product_variants
      return {
        id: it.id,
        product_id: it.product_id,
        variant_id: it.variant_id,
        name: it.product_name,
        variant_name: variant?.variant_name ?? null,
        sku: variant?.sku ?? prod?.sku ?? null,
        gtin: prod?.gtin ?? null,
        quantity: Number(it.quantity || 0),
        unit_price: Number(it.product_price || 0),
        subtotal: Number(it.subtotal || 0),
      }
    })

    await dispatchPartnerWebhook(order.partner_id, event, {
      order_id: order.id,
      order_number: order.order_number,
      situation: order.situation,
      delivery_status: order.delivery_status,
      delivery_type: order.delivery_type,
      payment_method: order.payment_method,
      customer_name: order.customer_name,
      total_amount: Number(order.total_amount || 0),
      paid_amount: Number(order.paid_amount || 0),
      created_at: order.created_at,
      items,
      ...extra,
    })
  } catch (err) {
    console.error(`[public-api] Failed to dispatch order webhook ${event} for order ${orderId}:`, err)
  }
}

/**
 * Fires a synchronous test event to a specific webhook endpoint.
 */
export async function sendTestPartnerWebhook(
  partnerId: string,
  webhookId: string
): Promise<{ ok: boolean; statusCode: number | null; error?: string }> {
  const supabase = createAdminClient()
  const { data: wh } = await supabase
    .from("partner_webhooks")
    .select("id, url, secret_encrypted")
    .eq("id", webhookId)
    .eq("partner_id", partnerId)
    .maybeSingle()

  if (!wh) {
    return { ok: false, statusCode: null, error: "Webhook não encontrado." }
  }

  return deliverSingleWebhook({
    webhookId: wh.id,
    url: wh.url,
    secretEncrypted: wh.secret_encrypted,
    event: "webhook.test",
    data: {
      message: "Evento de teste da API pública da Dudit.",
      partner_id: partnerId,
    },
  })
}
