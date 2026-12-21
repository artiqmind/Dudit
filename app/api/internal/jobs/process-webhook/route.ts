import { NextResponse } from "next/server"
import { getAdminClient } from "@/lib/supabase/admin"
import { validateCronRequest, cronLogger } from "@/lib/internal-cron"
import { captureError } from "@/lib/monitoring/sentry"
import { processBlingWebhook, BLING_PROVIDER } from "@/lib/services/integrations/bling/bling-integration"
import { processTinyWebhook, TINY_PROVIDER } from "@/lib/services/integrations/tiny/tiny-integration"
import { applySuperFreteShipmentStatus } from "@/lib/services/shipping/superfrete-status-sync"

const JOB_NAME = "process-webhook"
export const maxDuration = 120

type BlingJobPayload = {
  provider: "bling"
  partnerId: string
  payload: unknown
}

type TinyJobPayload = {
  provider: "tiny"
  partnerId: string
  integrationId?: string
  payload: unknown
}

type ShippingJobPayload = {
  provider: "shipping"
  shippingProvider: "melhor_envio" | "superfrete"
  shipmentId: string
  data: {
    status?: string | null
    event?: string | null
    tracking?: string | null
    trackingUrl?: string | null
    paidAt?: string | null
    createdAt?: string | null
    generatedAt?: string | null
    postedAt?: string | null
    deliveredAt?: string | null
    canceledAt?: string | null
  }
}

type WebhookJobPayload = BlingJobPayload | TinyJobPayload | ShippingJobPayload

/**
 * POST /api/internal/jobs/process-webhook
 *
 * QStash-backed async worker for external provider webhooks (Bling, Tiny,
 * Melhor Envio, SuperFrete). Public webhook routes validate signatures and
 * ACK 200 immediately, then enqueue jobs here for durable retries + DLQ.
 */
export async function POST(req: Request) {
  const authResult = validateCronRequest(req, JOB_NAME)
  if (!authResult.ok) {
    return authResult.error
  }

  let body: WebhookJobPayload
  try {
    body = (await req.json()) as WebhookJobPayload
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 })
  }

  const startTime = Date.now()

  try {
    if (body?.provider === "bling") {
      if (!body.partnerId) {
        return NextResponse.json({ success: false, error: "Missing partnerId" }, { status: 400 })
      }
      const result = await processBlingWebhook(body.partnerId, body.payload)
      cronLogger.success(JOB_NAME, { provider: BLING_PROVIDER, event: result.event, affectedCount: result.affectedCount }, Date.now() - startTime)
      return NextResponse.json({
        success: true,
        provider: BLING_PROVIDER,
        event: result.event,
        affectedCount: result.affectedCount,
      })
    }

    if (body?.provider === "tiny") {
      if (!body.partnerId) {
        return NextResponse.json({ success: false, error: "Missing partnerId" }, { status: 400 })
      }
      const result = await processTinyWebhook(body.partnerId, body.payload)

      if (body.integrationId) {
        try {
          const supabase = getAdminClient()
          const { data: current } = await supabase
            .from("partner_integrations")
            .select("metadata")
            .eq("id", body.integrationId)
            .maybeSingle()

          await supabase
            .from("partner_integrations")
            .update({
              metadata: {
                ...((current?.metadata as Record<string, unknown>) || {}),
                last_webhook_at: new Date().toISOString(),
                last_webhook_event: result.event || "processed",
              },
              updated_at: new Date().toISOString(),
            })
            .eq("id", body.integrationId)
        } catch {
          // Non-critical metadata update
        }
      }

      cronLogger.success(JOB_NAME, { provider: TINY_PROVIDER, event: result.event, affectedCount: result.affectedCount }, Date.now() - startTime)
      return NextResponse.json({
        success: true,
        provider: TINY_PROVIDER,
        event: result.event,
        affectedCount: result.affectedCount,
      })
    }

    if (body?.provider === "shipping") {
      if (!body.shipmentId || !body.data) {
        return NextResponse.json({ success: false, error: "Missing shipmentId or data" }, { status: 400 })
      }

      const supabase = getAdminClient()
      const { data: shipment, error: fetchError } = await supabase
        .from("order_shipments")
        .select(
          "id, order_id, partner_id, integration_id, provider_slug, kind, return_request_id, status, tracking_number, tracking_url, payload",
        )
        .eq("id", body.shipmentId)
        .maybeSingle()

      if (fetchError) {
        throw new Error(`Failed to fetch shipment ${body.shipmentId}: ${fetchError.message}`)
      }

      if (!shipment) {
        // Shipment no longer exists — return 200 so QStash does not retry forever
        return NextResponse.json({ success: true, skipped: true, reason: "shipment_not_found" })
      }

      await applySuperFreteShipmentStatus({
        supabase,
        shipment,
        data: body.data,
        source: "webhook",
      })

      cronLogger.success(
        JOB_NAME,
        { provider: body.shippingProvider, shipmentId: body.shipmentId, event: body.data.event },
        Date.now() - startTime,
      )
      return NextResponse.json({
        success: true,
        provider: body.shippingProvider,
        shipmentId: body.shipmentId,
      })
    }

    return NextResponse.json({ success: false, error: "Unsupported webhook provider" }, { status: 400 })
  } catch (err: any) {
    captureError(err, {
      module: "webhooks",
      action: "qstash_process_webhook",
      metadata: {
        provider: (body as any)?.provider,
        shippingProvider: (body as any)?.shippingProvider,
        partnerId: (body as any)?.partnerId,
        shipmentId: (body as any)?.shipmentId,
      },
    })
    cronLogger.error(JOB_NAME, "Failed to process queued webhook", {
      provider: (body as any)?.provider,
      error: err?.message || String(err),
    })
    return NextResponse.json(
      { success: false, error: err?.message || "Internal webhook worker error" },
      { status: 500 },
    )
  }
}
