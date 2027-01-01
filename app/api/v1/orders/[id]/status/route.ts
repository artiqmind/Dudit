import { NextResponse, type NextRequest } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { authenticatePublicApiRequest } from "@/lib/services/public-api/auth"
import { dispatchOrderWebhookEvent } from "@/lib/services/public-api/webhooks"

type RouteContext = { params: Promise<{ id: string }> }

const DELIVERY_STATUS_MAP: Record<string, string> = {
  not_sent: "not_sent",
  pending: "not_sent",
  accepted: "preparing",
  confirmed: "preparing",
  preparing: "preparing",
  processing: "preparing",
  pickup_available: "pickup_available",
  ready_for_pickup: "pickup_available",
  sent: "sent",
  shipped: "sent",
  dispatched: "sent",
  delivered: "delivered",
  delivery_failed: "delivery_failed",
  cancelled: "cancelled",
  canceled: "cancelled",
}

/**
 * PATCH /api/v1/orders/:id/status
 *
 * Updates an order's delivery status (and optional tracking info) from an external ERP/hub.
 * Requires scope: orders:write
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await authenticatePublicApiRequest(request, "orders:write")
  if (!auth.ok) return auth.response

  const { id: orderId } = await context.params

  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: "invalid_json", message: "Corpo da requisição deve ser um JSON válido." },
      { status: 400 }
    )
  }

  const rawStatus = typeof body?.status === "string" ? body.status.trim().toLowerCase() : ""
  const canonicalStatus = DELIVERY_STATUS_MAP[rawStatus]
  if (!canonicalStatus) {
    return NextResponse.json(
      {
        error: "invalid_status",
        message:
          "Status inválido. Use: 'preparing' (ou 'accepted'), 'pickup_available', 'sent' (ou 'shipped'), 'delivered', 'delivery_failed' ou 'cancelled'.",
      },
      { status: 400 }
    )
  }

  const trackingCode =
    typeof body?.tracking_code === "string" && body.tracking_code.trim()
      ? body.tracking_code.trim().slice(0, 120)
      : null
  const trackingUrl =
    typeof body?.tracking_url === "string" && /^https?:\/\//i.test(body.tracking_url.trim())
      ? body.tracking_url.trim().slice(0, 400)
      : null
  const carrier =
    typeof body?.carrier === "string" && body.carrier.trim() ? body.carrier.trim().slice(0, 100) : null
  const note =
    typeof body?.note === "string" && body.note.trim() ? body.note.trim().slice(0, 300) : null

  const supabase = createAdminClient()

  const { data: existing, error: fetchErr } = await supabase
    .from("orders")
    .select("id, order_number, partner_id, situation, delivery_status, notes")
    .eq("id", orderId)
    .eq("partner_id", auth.context.partnerId)
    .maybeSingle()

  if (fetchErr) {
    return NextResponse.json({ error: "internal_error", message: "Erro ao buscar pedido." }, { status: 500 })
  }
  if (!existing) {
    return NextResponse.json({ error: "not_found", message: "Pedido não encontrado." }, { status: 404 })
  }

  const updatePayload: Record<string, unknown> = {
    delivery_status: canonicalStatus,
  }

  if (canonicalStatus === "cancelled") {
    updatePayload.situation = "cancelled"
  }

  const noteParts: string[] = []
  if (trackingCode) {
    noteParts.push(
      `Rastreio${carrier ? ` (${carrier})` : ""}: ${trackingCode}${trackingUrl ? ` — ${trackingUrl}` : ""}`
    )
  }
  if (note) noteParts.push(note)

  if (noteParts.length > 0) {
    const existingNotes = typeof existing.notes === "string" ? existing.notes.trim() : ""
    const appended = noteParts.join(" | ")
    updatePayload.notes = existingNotes ? `${existingNotes}\n[API] ${appended}` : `[API] ${appended}`
  }

  const { data: updated, error: updErr } = await supabase
    .from("orders")
    .update(updatePayload)
    .eq("id", orderId)
    .eq("partner_id", auth.context.partnerId)
    .select("id, order_number, situation, delivery_status, notes, updated_at")
    .single()

  if (updErr || !updated) {
    console.error("[api/v1/orders/:id/status] Update error:", updErr)
    return NextResponse.json({ error: "update_failed", message: updErr?.message || "Erro ao atualizar pedido." }, { status: 500 })
  }

  // Non-blocking outbound webhook notification
  void dispatchOrderWebhookEvent(orderId, "order.status_updated", {
    status: canonicalStatus,
    tracking_code: trackingCode,
    tracking_url: trackingUrl,
    carrier,
  })
  if (canonicalStatus === "cancelled") {
    void dispatchOrderWebhookEvent(orderId, "order.cancelled", { status: "cancelled" })
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        id: updated.id,
        order_number: updated.order_number,
        situation: updated.situation,
        delivery_status: updated.delivery_status,
        tracking_code: trackingCode,
        tracking_url: trackingUrl,
        carrier,
        updated_at: updated.updated_at,
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  )
}
