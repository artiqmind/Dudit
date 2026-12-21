import { NextResponse } from "next/server"
import { getAdminClient } from "@/lib/supabase/admin"
import {
  buildMelhorEnvioTrackingUrl,
  verifyMelhorEnvioWebhookSignature,
} from "@/lib/services/shipping/melhorenvio"
import {
  MELHOR_ENVIO_PROVIDER,
  resolveMelhorEnvioOAuthAppCredentials,
} from "@/lib/services/shipping/melhorenvio-integration"
import { applySuperFreteShipmentStatus } from "@/lib/services/shipping/superfrete-status-sync"
import { checkRateLimitForAPI } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { captureError } from "@/lib/monitoring/sentry"
import { enqueueBackgroundJob, isQStashReadyForInternalJobs } from "@/lib/queue/dispatch"

function deriveStatusFromEvent(event: string, rawStatus?: string | null): string {
  if (rawStatus && typeof rawStatus === "string" && rawStatus.trim()) {
    return rawStatus.trim().toLowerCase()
  }
  const normalized = String(event || "").toLowerCase()
  if (normalized === "order.created" || normalized === "order.pending") return "pending"
  if (normalized === "order.released" || normalized === "order.generated") return "released"
  if (normalized === "order.posted") return "posted"
  if (normalized === "order.delivered") return "delivered"
  if (normalized === "order.canceled" || normalized === "order.cancelled" || normalized === "order.expired") {
    return "cancelled"
  }
  if (normalized === "order.undelivered") return "failed"
  return ""
}

export async function GET() {
  return NextResponse.json({ ok: true, provider: MELHOR_ENVIO_PROVIDER }, { status: 200 })
}

export async function POST(req: Request) {
  const rateLimitResult = await checkRateLimitForAPI(
    RateLimitCategory.WEBHOOK,
    "melhor-envio-webhook",
  )
  if (rateLimitResult.limited) {
    return NextResponse.json(rateLimitResult.body, { status: rateLimitResult.status })
  }

  const signature = req.headers.get("X-ME-Signature") || req.headers.get("x-me-signature") || ""
  if (!signature) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await req.text()

  const envSecrets = [
    process.env.MELHOR_ENVIO_CLIENT_SECRET?.trim(),
    process.env.MELHOR_ENVIO_SANDBOX_CLIENT_SECRET?.trim(),
  ].filter((s): s is string => Boolean(s))

  const globalSignatureValid = envSecrets.some((secret) =>
    verifyMelhorEnvioWebhookSignature(body, signature, secret),
  )

  // Requisição de teste / ping enviada pelo Melhor Envio ao cadastrar o webhook
  if (!body.trim()) {
    if (envSecrets.length > 0 && !globalSignatureValid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    return NextResponse.json({ received: true, test: true }, { status: 200 })
  }

  let parsed: any
  try {
    parsed = JSON.parse(body)
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const event = parsed?.event
  const data = parsed?.data || {}
  const externalOrderId = data?.id ? String(data.id) : ""

  // O Melhor Envio dispara um POST de validação ao cadastrar o webhook (muitas vezes sem data.id)
  if (!event || !externalOrderId) {
    if (envSecrets.length > 0 && !globalSignatureValid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    return NextResponse.json({ received: true, test: true }, { status: 200 })
  }

  try {
    const supabase = getAdminClient()

    const { data: shipments } = await supabase
      .from("order_shipments")
      .select(
        "id, order_id, partner_id, integration_id, provider_slug, kind, return_request_id, status, tracking_number, tracking_url, payload",
      )
      .eq("provider_slug", MELHOR_ENVIO_PROVIDER)
      .eq("external_label_id", externalOrderId)

    if (!shipments || shipments.length === 0) {
      // Se não há etiqueta local correspondente, ainda rejeitamos se as envs globais
      // estiverem configuradas e a assinatura não bater (proteção contra spoofing).
      if (envSecrets.length > 0 && !globalSignatureValid) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      }
      return NextResponse.json({ received: true }, { status: 200 })
    }

    const trackingCode = data.tracking || data.self_tracking || null
    const serviceNameOrId = data?.service?.name || data?.service?.id || data?.service_id || null
    const trackingUrl =
      data.tracking_url ||
      (trackingCode ? buildMelhorEnvioTrackingUrl(serviceNameOrId, trackingCode) : null)

    const status = deriveStatusFromEvent(event, data.status)

    for (const shipment of shipments) {
      let signatureValid = globalSignatureValid

      if (!signatureValid) {
        const { data: integration } = await supabase
          .from("partner_integrations")
          .select("credentials, config")
          .eq("partner_id", shipment.partner_id)
          .eq("provider_slug", MELHOR_ENVIO_PROVIDER)
          .maybeSingle()

        const { clientSecret } = resolveMelhorEnvioOAuthAppCredentials(integration as any)
        if (clientSecret) {
          signatureValid = verifyMelhorEnvioWebhookSignature(body, signature, clientSecret)
        }
      }

      if (!signatureValid) {
        captureError(new Error("Melhor Envio webhook signature verification failed"), {
          module: "shipping",
          action: "melhor_envio_webhook_signature_invalid",
          partnerId: shipment.partner_id,
        })
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      }

      const shipmentData = {
        status,
        event,
        tracking: trackingCode,
        trackingUrl,
        paidAt: data.paid_at,
        createdAt: data.created_at,
        generatedAt: data.generated_at,
        postedAt: data.posted_at,
        deliveredAt: data.delivered_at,
        canceledAt: data.canceled_at || data.expired_at,
      }

      if (isQStashReadyForInternalJobs()) {
        const queued = await enqueueBackgroundJob({
          path: "/api/internal/jobs/process-webhook",
          body: {
            provider: "shipping",
            shippingProvider: "melhor_envio",
            shipmentId: shipment.id,
            data: shipmentData,
          },
          retries: 4,
          requireCronSecret: true,
          deduplicationId: `shipping:me:${shipment.id}:${event}:${status}`,
        })
        if (queued.dispatched && queued.transport === "qstash") {
          continue
        }
      }

      await applySuperFreteShipmentStatus({
        supabase,
        shipment,
        data: shipmentData,
        source: "webhook",
      })
    }

    return NextResponse.json({ success: true })
  } catch (err: any) {
    captureError(err, {
      module: "shipping",
      action: "melhor_envio_webhook_process",
    })
    console.error("[MelhorEnvio Webhook] Error processing webhook:", err)
    return NextResponse.json(
      { error: "Internal server error" },
      { status: err?.status && err.status >= 400 && err.status < 500 ? err.status : 500 },
    )
  }
}
