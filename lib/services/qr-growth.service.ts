import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import { createNotification } from "@/lib/services/notification.service"
import { getNotificationRecipientRoles } from "@/lib/notifications/audience"
import {
  QR_BOOST_COOLDOWN_DAYS,
  QR_BOOST_DURATION_DAYS,
  QR_BOOST_UNIQUE_BUYERS_TARGET,
  QR_BOOST_WINDOW_DAYS,
} from "@/lib/growth/qr-growth"

export interface QrBoostEvaluationResult {
  eligible: boolean
  granted: boolean
  uniqueBuyersCount: number
  reason?: string
}

/**
 * Evaluates whether a verified online-paid order from a QR plaque unlocks
 * the 7-day City Highlight boost for the store.
 *
 * Strict anti-fraud guarantees:
 * 1. Order MUST have `acquisition_source` starting with `qr_`.
 * 2. Order MUST have `mp_payment_id` populated (verified Mercado Pago gateway payment).
 *    Manual "mark as paid" in the ERP NEVER counts.
 * 3. Buyer MUST be an authenticated user who is NOT the store owner or a team member.
 * 4. Counts DISTINCT `buyer_id`s in the last 30 days (same customer buying twice counts once).
 * 5. Enforces a 30-day cooldown between boosts.
 */
export async function evaluateQrBoostForOrder(orderId: string): Promise<QrBoostEvaluationResult> {
  const admin = getAdminClient()

  const { data: order, error: orderErr } = await admin
    .from("orders")
    .select("id, partner_id, store_id, buyer_id, acquisition_source, mp_payment_id, situation")
    .eq("id", orderId)
    .maybeSingle()

  if (orderErr || !order) {
    return { eligible: false, granted: false, uniqueBuyersCount: 0, reason: "order_not_found" }
  }

  const source = typeof order.acquisition_source === "string" ? order.acquisition_source : ""
  if (!source.startsWith("qr_")) {
    return { eligible: false, granted: false, uniqueBuyersCount: 0, reason: "not_qr_source" }
  }

  if (!order.mp_payment_id) {
    return { eligible: false, granted: false, uniqueBuyersCount: 0, reason: "not_verified_online_payment" }
  }

  if (!order.buyer_id || !order.partner_id) {
    return { eligible: false, granted: false, uniqueBuyersCount: 0, reason: "missing_buyer_or_partner" }
  }

  // Load partner boost state & owner user_id
  const { data: partner, error: partnerErr } = await admin
    .from("partners")
    .select("id, user_id, store_name, qr_boost_until, qr_boost_last_granted_at")
    .eq("id", order.partner_id)
    .maybeSingle()

  if (partnerErr || !partner) {
    return { eligible: false, granted: false, uniqueBuyersCount: 0, reason: "partner_not_found" }
  }

  // Enforce 30-day cooldown between grants
  if (partner.qr_boost_last_granted_at) {
    const lastGrantedMs = new Date(partner.qr_boost_last_granted_at).getTime()
    const cooldownMs = QR_BOOST_COOLDOWN_DAYS * 24 * 60 * 60 * 1000
    if (Number.isFinite(lastGrantedMs) && Date.now() - lastGrantedMs < cooldownMs) {
      return { eligible: false, granted: false, uniqueBuyersCount: 0, reason: "cooldown_active" }
    }
  }

  // Exclude partner owner & active team members to prevent self-buying
  const excludedUserIds = new Set<string>()
  if (partner.user_id) excludedUserIds.add(partner.user_id)

  const { data: members } = await admin
    .from("partner_members")
    .select("user_id")
    .eq("partner_id", partner.id)

  for (const m of members || []) {
    if (m.user_id) excludedUserIds.add(m.user_id)
  }

  if (excludedUserIds.has(order.buyer_id)) {
    return { eligible: false, granted: false, uniqueBuyersCount: 0, reason: "buyer_is_store_member" }
  }

  // Count distinct verified buyers in the rolling window (after last grant if any)
  const windowStart = new Date(Date.now() - QR_BOOST_WINDOW_DAYS * 24 * 60 * 60 * 1000)
  const effectiveSince = partner.qr_boost_last_granted_at
    ? new Date(Math.max(windowStart.getTime(), new Date(partner.qr_boost_last_granted_at).getTime()))
    : windowStart

  const { data: qrOrders, error: qrOrdersErr } = await admin
    .from("orders")
    .select("buyer_id")
    .eq("partner_id", partner.id)
    .like("acquisition_source", "qr_%")
    .not("mp_payment_id", "is", null)
    .not("buyer_id", "is", null)
    .in("situation", ["paid", "delivered", "completed"])
    .gte("created_at", effectiveSince.toISOString())

  if (qrOrdersErr) {
    console.error("[qr-growth] Failed to count verified QR orders:", qrOrdersErr)
    return { eligible: false, granted: false, uniqueBuyersCount: 0, reason: "query_error" }
  }

  const distinctBuyers = new Set<string>()
  for (const row of qrOrders || []) {
    if (row.buyer_id && !excludedUserIds.has(row.buyer_id)) {
      distinctBuyers.add(row.buyer_id)
    }
  }

  const uniqueBuyersCount = distinctBuyers.size
  if (uniqueBuyersCount < QR_BOOST_UNIQUE_BUYERS_TARGET) {
    return { eligible: true, granted: false, uniqueBuyersCount, reason: "threshold_not_reached" }
  }

  const now = new Date()
  const boostUntil = new Date(now.getTime() + QR_BOOST_DURATION_DAYS * 24 * 60 * 60 * 1000)

  const { error: updateErr } = await admin
    .from("partners")
    .update({
      qr_boost_until: boostUntil.toISOString(),
      qr_boost_last_granted_at: now.toISOString(),
    })
    .eq("id", partner.id)

  if (updateErr) {
    console.error("[qr-growth] Failed to grant QR boost:", updateErr)
    return { eligible: true, granted: false, uniqueBuyersCount, reason: "update_failed" }
  }

  // Notify store management via in-app + PWA push (no email)
  try {
    const allowedRoles = new Set(getNotificationRecipientRoles("qr_boost_unlocked"))
    const recipientIds = new Set<string>()
    if (partner.user_id && allowedRoles.has("OWNER")) {
      recipientIds.add(partner.user_id)
    }
    const { data: teamRows } = await admin
      .from("partner_members")
      .select("user_id, role")
      .eq("partner_id", partner.id)

    for (const row of teamRows || []) {
      const normalizedRole = String(row.role || "").toUpperCase()
      if (row.user_id && (allowedRoles as Set<string>).has(normalizedRole)) {
        recipientIds.add(row.user_id)
      }
    }

    const cycleKey = now.toISOString().slice(0, 10)
    await Promise.all(
      Array.from(recipientIds).map((userId) =>
        createNotification({
          userId,
          type: "qr_boost_unlocked",
          title: "Destaque na cidade desbloqueado!",
          message: `Sua loja atingiu ${QR_BOOST_UNIQUE_BUYERS_TARGET} clientes diferentes pelo QR Code com pagamento online verificado e ganhou ${QR_BOOST_DURATION_DAYS} dias de destaque no marketplace.`,
          entityType: null,
          entityId: null,
          idempotencyKey: `qr_boost_unlocked:${partner.id}:${cycleKey}:${userId}`,
          origin: "system",
          data: {
            audience: "seller",
            scope: "partner",
            partner_id: partner.id,
            store_id: order.store_id ?? null,
            boost_until: boostUntil.toISOString(),
          },
        })
      )
    )
  } catch (notifErr) {
    console.error("[qr-growth] Failed to send QR boost notification:", notifErr)
  }

  return { eligible: true, granted: true, uniqueBuyersCount }
}
