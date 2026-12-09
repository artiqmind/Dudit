import "server-only"
import { createAdminClient } from "@/lib/supabase/server"
import { getValidMercadoPagoAccessToken } from "@/lib/mercadopago/token-manager"
import { MERCADOPAGO_PROVIDER } from "@/lib/services/payments/mercadopago-integration"
import { SecureLogger } from "@/lib/secure-logger"

export async function processMercadoPagoChargebackWebhook(body: any, requestId: string) {
  const chargebackId = String(body?.data?.id || body?.id || "").trim()
  const mpUserId = body?.user_id ? String(body.user_id).trim() : null

  if (!chargebackId) {
    SecureLogger.warn("[CHARGEBACK_WEBHOOK] Missing chargeback ID", { requestId })
    return { handled: false, reason: "missing_chargeback_id" }
  }

  const admin = createAdminClient()

  // Localizar parceiro via account_id na integração Mercado Pago
  let partnerId: string | null = null
  if (mpUserId) {
    const { data: integration } = await admin
      .from("partner_integrations")
      .select("partner_id")
      .eq("provider_slug", MERCADOPAGO_PROVIDER)
      .eq("account_id", mpUserId)
      .eq("status", "connected")
      .limit(1)
      .maybeSingle()
    partnerId = integration?.partner_id || null
  }

  if (!partnerId) {
    SecureLogger.warn("[CHARGEBACK_WEBHOOK] Partner not found for MP user_id", {
      chargebackId,
      mpUserId,
      requestId,
    })
    return { handled: false, reason: "partner_not_found" }
  }

  const accessToken = await getValidMercadoPagoAccessToken(partnerId)
  if (!accessToken) {
    SecureLogger.error("[CHARGEBACK_WEBHOOK] Missing valid MP access token", {
      partnerId,
      chargebackId,
    })
    return { handled: false, reason: "missing_access_token" }
  }

  const mpRes = await fetch(
    `https://api.mercadopago.com/v1/chargebacks/${encodeURIComponent(chargebackId)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    }
  )

  if (!mpRes.ok) {
    const errText = await mpRes.text().catch(() => "")
    SecureLogger.error("[CHARGEBACK_WEBHOOK] Failed to fetch chargeback from MP", {
      chargebackId,
      status: mpRes.status,
      body: errText.slice(0, 300),
    })
    return { handled: false, reason: `mp_status_${mpRes.status}` }
  }

  const cb = await mpRes.json()
  const mpPaymentId = cb?.payments?.[0] ? String(cb.payments[0]) : (cb?.payment_id ? String(cb.payment_id) : null)

  let orderId: string | null = null
  let storeId: string | null = null
  let orderNumber: string | null = null

  if (mpPaymentId) {
    const { data: order } = await admin
      .from("orders")
      .select("id, store_id, order_number")
      .eq("partner_id", partnerId)
      .eq("mp_payment_id", mpPaymentId)
      .limit(1)
      .maybeSingle()

    if (order) {
      orderId = order.id
      storeId = order.store_id || null
      orderNumber = order.order_number || null
    }
  }

  const nowIso = new Date().toISOString()
  const { error: upsertError } = await admin
    .from("payment_chargebacks")
    .upsert(
      {
        partner_id: partnerId,
        store_id: storeId,
        order_id: orderId,
        provider: "mercadopago",
        mp_chargeback_id: chargebackId,
        mp_payment_id: mpPaymentId,
        amount: Number(cb?.amount || 0),
        currency: String(cb?.currency || "BRL"),
        status: String(cb?.coverage_applied ? "covered" : cb?.documentation_status || cb?.status || "open"),
        coverage_applied: Boolean(cb?.coverage_applied),
        documentation_required: cb?.documentation_required !== false,
        documentation_status: cb?.documentation_status || null,
        documentation_deadline: cb?.date_documentation_deadline || null,
        reason: cb?.reason || null,
        raw_payload: cb || {},
        updated_at: nowIso,
      },
      { onConflict: "provider,mp_chargeback_id" }
    )

  if (upsertError) {
    SecureLogger.error("[CHARGEBACK_WEBHOOK] Failed to persist chargeback", {
      chargebackId,
      error: upsertError.message,
    })
    throw upsertError
  }

  // Registrar evento no audit_logs para visibilidade no ERP
  await admin.from("audit_logs").insert({
    table_name: "payment_chargebacks",
    action: "CHARGEBACK_RECEIVED",
    partner_id: partnerId,
    store_id: storeId,
    entity_type: orderId ? "order" : "payment_chargeback",
    entity_id: orderId || null,
    action_type: "chargeback_received",
    change_lines: [
      `Contestação (Chargeback) #${chargebackId} recebida no Mercado Pago${orderNumber ? ` para o pedido ${orderNumber}` : ""}.`,
    ],
    source: "gateway",
    metadata: {
      mp_chargeback_id: chargebackId,
      mp_payment_id: mpPaymentId,
      amount: Number(cb?.amount || 0),
      documentation_deadline: cb?.date_documentation_deadline || null,
      coverage_applied: Boolean(cb?.coverage_applied),
    },
  })

  return { handled: true, orderId, chargebackId }
}
