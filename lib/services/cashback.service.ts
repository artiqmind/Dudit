import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import { createNotification } from "@/lib/services/notification.service"

export interface GrantCashbackResult {
  granted: boolean
  amount: number
  creditId?: string
  reason?: string
}

const MIN_CASHBACK_AMOUNT = 0.5
const EXPIRING_REMINDER_WINDOW_DAYS = 5

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/**
 * Grants automatic store cashback as a `store_credits` balance when an order
 * is paid and delivered/completed.
 *
 * - Idempotent per `orderId` (checks `metadata->>'source' = 'cashback'` and `metadata->>'order_id'`).
 * - Excludes delivery fee and any portion paid with store credit (prevents infinite loops).
 * - Sends an in-app + PWA push notification to the buyer (no email).
 */
export async function grantOrderCashback(orderId: string): Promise<GrantCashbackResult> {
  const admin = getAdminClient()

  const { data: order, error: orderErr } = await admin
    .from("orders")
    .select(
      "id, order_number, partner_id, store_id, customer_id, buyer_id, total_amount, delivery_fee, store_credit_amount, situation, delivery_status"
    )
    .eq("id", orderId)
    .maybeSingle()

  if (orderErr || !order) {
    return { granted: false, amount: 0, reason: "order_not_found" }
  }

  if (!order.partner_id || !order.buyer_id) {
    return { granted: false, amount: 0, reason: "missing_partner_or_buyer" }
  }

  const paidSituations = new Set(["paid", "delivered", "completed"])
  if (!paidSituations.has(String(order.situation || "").toLowerCase())) {
    return { granted: false, amount: 0, reason: "order_not_paid" }
  }

  if (String(order.situation || "").toLowerCase() === "cancelled") {
    return { granted: false, amount: 0, reason: "order_cancelled" }
  }

  const { data: partner, error: partnerErr } = await admin
    .from("partners")
    .select(
      "id, store_name, slug, cashback_enabled, cashback_percentage, cashback_validity_days, cashback_min_order_value"
    )
    .eq("id", order.partner_id)
    .maybeSingle()

  if (partnerErr || !partner) {
    return { granted: false, amount: 0, reason: "partner_not_found" }
  }

  const percentage = Number(partner.cashback_percentage || 0)
  if (!partner.cashback_enabled || percentage <= 0) {
    return { granted: false, amount: 0, reason: "cashback_disabled" }
  }

  const eligibleBase = Math.max(
    0,
    Number(order.total_amount || 0) -
      Number(order.delivery_fee || 0) -
      Number(order.store_credit_amount || 0)
  )

  const minOrderValue = Number(partner.cashback_min_order_value || 0)
  if (eligibleBase < minOrderValue) {
    return { granted: false, amount: 0, reason: "below_min_order_value" }
  }

  const cashbackAmount = Math.round(eligibleBase * (percentage / 100) * 100) / 100
  if (cashbackAmount < MIN_CASHBACK_AMOUNT) {
    return { granted: false, amount: 0, reason: "below_min_cashback_amount" }
  }

  // Idempotency check: never grant twice for the same order
  const { data: existingCredit } = await admin
    .from("store_credits")
    .select("id")
    .eq("partner_id", order.partner_id)
    .contains("metadata", { source: "cashback", order_id: order.id })
    .maybeSingle()

  if (existingCredit) {
    return { granted: false, amount: 0, creditId: existingCredit.id, reason: "already_granted" }
  }

  const validityDays = Math.max(1, Math.min(365, Number(partner.cashback_validity_days || 30)))
  const expiresAt = new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000)

  // Resolve store slug for notification deep link
  let storeSlug: string | null = partner.slug || null
  let storeName: string = partner.store_name || "a loja"
  if (order.store_id) {
    const { data: storeRow } = await admin
      .from("stores")
      .select("slug, name")
      .eq("id", order.store_id)
      .maybeSingle()
    if (storeRow?.slug) storeSlug = storeRow.slug
    if (storeRow?.name) storeName = storeRow.name
  }

  const { data: inserted, error: insertErr } = await admin
    .from("store_credits")
    .insert({
      partner_id: order.partner_id,
      ...(order.store_id ? { store_id: order.store_id } : {}),
      customer_id: order.customer_id || null,
      customer_user_id: order.buyer_id,
      return_request_id: null,
      amount: cashbackAmount,
      remaining_amount: cashbackAmount,
      status: "ACTIVE",
      expires_at: expiresAt.toISOString(),
      metadata: {
        source: "cashback",
        order_id: order.id,
        order_number: order.order_number || null,
        percentage,
        validity_days: validityDays,
      },
    })
    .select("id")
    .single()

  if (insertErr || !inserted) {
    console.error("[cashback] Failed to insert store_credit:", insertErr)
    return { granted: false, amount: 0, reason: "insert_failed" }
  }

  // Sync cached balance on public.customers if linked
  if (order.customer_id) {
    try {
      const { data: activeCredits } = await admin
        .from("store_credits")
        .select("remaining_amount")
        .eq("customer_id", order.customer_id)
        .eq("status", "ACTIVE")
        .gt("remaining_amount", 0)

      const totalBalance = (activeCredits || []).reduce(
        (acc: number, row: { remaining_amount?: number | string | null }) =>
          acc + Number(row.remaining_amount || 0),
        0
      )

      await admin
        .from("customers")
        .update({
          store_credit: Math.round(totalBalance * 100) / 100,
          updated_at: new Date().toISOString(),
        })
        .eq("id", order.customer_id)
    } catch (syncErr) {
      console.error("[cashback] Failed to sync customer store_credit cache:", syncErr)
    }
  }

  // Send PWA / in-app notification (no email)
  try {
    await createNotification({
      userId: order.buyer_id,
      type: "cashback_earned",
      title: `Você ganhou ${formatBrl(cashbackAmount)} de cashback!`,
      message: `${storeName} creditou ${formatBrl(cashbackAmount)} (${percentage}% de volta) na sua conta. Use na próxima compra em até ${validityDays} dias.`,
      entityType: "order",
      entityId: order.id,
      idempotencyKey: `cashback_earned:${order.id}`,
      origin: "system",
      data: {
        audience: "customer",
        scope: "partner",
        partner_id: order.partner_id,
        store_id: order.store_id ?? null,
        store_name: storeName,
        store_slug: storeSlug,
        cashback_amount: cashbackAmount,
        expires_at: expiresAt.toISOString(),
      },
    })
  } catch (notifErr) {
    console.error("[cashback] Failed to send cashback notification:", notifErr)
  }

  return { granted: true, amount: cashbackAmount, creditId: inserted.id }
}

/**
 * Sweeps active `store_credits` expiring within the next 5 days and notifies
 * buyers via in-app + PWA push (never email), once per credit row.
 */
export async function sweepExpiringStoreCredits(limit = 100): Promise<number> {
  const admin = getAdminClient()
  const now = new Date()
  const cutoff = new Date(now.getTime() + EXPIRING_REMINDER_WINDOW_DAYS * 24 * 60 * 60 * 1000)

  const { data: credits, error } = await admin
    .from("store_credits")
    .select("id, partner_id, store_id, customer_user_id, remaining_amount, expires_at")
    .eq("status", "ACTIVE")
    .gt("remaining_amount", 0)
    .not("customer_user_id", "is", null)
    .not("expires_at", "is", null)
    .is("expiry_reminder_sent_at", null)
    .gt("expires_at", now.toISOString())
    .lte("expires_at", cutoff.toISOString())
    .order("expires_at", { ascending: true })
    .limit(limit)

  if (error || !credits || credits.length === 0) {
    return 0
  }

  const partnerIds = Array.from(
    new Set(
      credits
        .map((c: { partner_id?: string | null }) => c.partner_id)
        .filter((id: string | null | undefined): id is string => Boolean(id))
    )
  )
  const { data: partners } = await admin
    .from("partners")
    .select("id, store_name, slug")
    .in("id", partnerIds)

  const partnerMap = new Map<string, { name: string; slug: string | null }>()
  for (const p of partners || []) {
    partnerMap.set(p.id, { name: p.store_name || "a loja", slug: p.slug || null })
  }

  let notified = 0
  const sentAtIso = now.toISOString()

  for (const credit of credits) {
    if (!credit.customer_user_id || !credit.expires_at) continue

    const daysLeft = Math.max(
      1,
      Math.ceil((new Date(credit.expires_at).getTime() - now.getTime()) / (24 * 60 * 60 * 1000))
    )
    const remaining = Number(credit.remaining_amount || 0)
    const storeInfo = partnerMap.get(credit.partner_id) || { name: "a loja", slug: null }

    try {
      const res = await createNotification({
        userId: credit.customer_user_id,
        type: "store_credit_expiring",
        title: `Seu crédito de ${formatBrl(remaining)} vence em breve`,
        message: `Você tem ${formatBrl(remaining)} de crédito em ${storeInfo.name} que vence em ${daysLeft} ${daysLeft === 1 ? "dia" : "dias"}. Aproveite antes de expirar!`,
        entityType: null,
        entityId: null,
        idempotencyKey: `store_credit_expiring:${credit.id}`,
        origin: "system",
        data: {
          audience: "customer",
          scope: "partner",
          partner_id: credit.partner_id,
          store_id: credit.store_id ?? null,
          store_name: storeInfo.name,
          store_slug: storeInfo.slug,
          credit_id: credit.id,
          remaining_amount: remaining,
          expires_at: credit.expires_at,
        },
      })

      await admin
        .from("store_credits")
        .update({ expiry_reminder_sent_at: sentAtIso })
        .eq("id", credit.id)

      if (res.created) notified += 1
    } catch (err) {
      console.error(`[cashback] Failed to send expiring reminder for credit ${credit.id}:`, err)
    }
  }

  return notified
}
