"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/auth/authorization"
import { withMpPartnerFields } from "@/lib/services/payments/mercadopago-integration"
import { canonicalDeliveryStatus } from "@/lib/orders/status"
import {
  deriveServiceOrderDeliveryStatus,
  isServiceOnlyOrderItems,
} from "@/lib/orders/service-appointment-sync"

const LINKED_CUSTOMERS_QUERY_CHUNK = 40
const MAX_LINKED_CUSTOMERS = 100

/**
 * Lightweight projection for the /pedidos list cards.
 * Intentionally omits return_items, return_evidence, return_policy_snapshot,
 * partner_integrations, delivery_assignments, delivery_otp, and R2 signed URLs
 * — all of which are only needed when opening a single order's detail view.
 */
const LIGHT_ORDER_SELECT = `
  id, order_number, situation, delivery_status, total_amount, amount_paid, paid_amount,
  delivery_fee, discount_amount, payment_method_discount_amount, payment_method_extra_amount,
  checkout_fulfillment, created_at, updated_at, payment_method, delivery_type,
  partner_id, store_id, buyer_id, mp_payment_id, payment_expires_at,
  order_source, recurring_subscription_id,
  partners(id, is_active, addresses(city, state)),
  stores!left(id, short_id, name, slug, logo_url, addresses!store_id!left(city, state)),
  return_requests!order_id(id),
  order_shipments(id, status, kind, created_at),
  order_items(id, product_id, product_name, product_price, quantity, subtotal, line_type, fulfillment_mode, service_id, recurring_plan_id,
    product_variants(variant_name, variant_options),
    products(id, short_id, name, images, video_thumbnail, unit, is_active, status, deleted_at, show_in_marketplace, moderation_status),
    services(id, short_id, name, images, is_active, status, deleted_at, show_in_marketplace, moderation_status),
    recurring_plans(id, short_id, name))
`

/**
 * Full projection used only for a single order detail view.
 */
const FULL_ORDER_SELECT = `
  id, order_number, situation, delivery_status, total_amount, amount_paid, paid_amount, subtotal_original, discount_total, shipping_total,
  delivery_fee, discount_amount, campaign_discount_amount, promotions_applied, store_credit_amount, payment_method_discount_amount, payment_method_extra_amount, payment_breakdown, checkout_fulfillment, created_at, updated_at, payment_method,
  payment_provider, delivery_type, delivery_address, delivery_breakdown, customer_name,
  partner_id, store_id, buyer_id, customer_id, mp_payment_id, return_policy_snapshot, payment_expires_at,
  mp_date_approved, notes, order_source, exchange_parent_order_id, exchange_return_request_id, recurring_subscription_id,
  nfe_number, nfe_series, nfe_access_key, nfe_issued_at,
  buyer_confirmed_delivery_at, driver_confirmed_delivery_at, delivery_confirmation_source,
  partners(id, is_active, deposit_balance_manual_enabled, partner_integrations(provider_slug, status, account_id, connected_at, config, metadata), addresses(city, state)),
  stores!left(id, short_id, name, slug, logo_url, banner_url, description, phone, addresses!store_id!left(id, zip_code, street, number, complement, neighborhood, city, state)),
  return_requests!order_id(id, request_type, status, reason, desired_resolution, approved_resolution, refund_amount, refund_payment_method, store_credit_amount, customer_message, seller_notes, eligibility_status, sla_status, sla_due_at, sla_expired_at, reported_to_dudit_at, dudit_report_id, policy_snapshot, exchange_order_id, exchange_substatus, exchange_shortfall_amount, exchange_surplus_amount, exchange_balance_resolution, exchange_items_snapshot, reverse_logistics_method, reverse_logistics_status, return_freight_payer, reverse_logistics_tracking_code, reverse_logistics_notes, created_at, updated_at, deleted_at, return_items!return_items_return_request_id_fkey(id, order_item_id, product_id, variant_id, product_name_snapshot, sku_snapshot, unit_price_snapshot, net_item_value_snapshot, ordered_quantity, quantity, condition, reason), return_evidence(id, file_url, file_key, file_name, file_type, thumbnail_url)),
  order_shipments(id, status, tracking_number, tracking_url, kind, carrier, provider_slug, service_code, service_name, price, external_label_id, created_at, updated_at, paid_at, delivered_at, cancelled_at),
  order_items(id, product_id, product_name, product_price, quantity, subtotal, line_type, fulfillment_mode, service_id, recurring_plan_id,
    product_variants(variant_name, variant_options),
    products(id, short_id, name, images, video_thumbnail, unit, is_active, status, deleted_at, show_in_marketplace, moderation_status),
    services(id, short_id, name, images, is_active, status, deleted_at, show_in_marketplace, moderation_status),
    recurring_plans(id, short_id, name))
`

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function getLinkedCustomerIds(adminClient: any, userId: string): Promise<string[]> {
  const { data, error } = await adminClient
    .from("customers")
    .select("id")
    .or(`user_id.eq.${userId},marketplace_user_id.eq.${userId}`)
    .limit(MAX_LINKED_CUSTOMERS)

  if (error || !data) return []
  return Array.from(
    new Set(data.map((c: any) => (c?.id ? String(c.id) : null)).filter(Boolean)),
  ) as string[]
}

async function reconcileServiceOrderStatuses(adminClient: any, orders: any[]): Promise<void> {
  try {
    const serviceOnlyOrders = orders.filter(
      (o: any) =>
        o?.id &&
        String(o.situation || "").toLowerCase() !== "cancelled" &&
        isServiceOnlyOrderItems(o.order_items),
    )
    if (serviceOnlyOrders.length === 0) return

    const serviceOrderIds = serviceOnlyOrders.map((o: any) => String(o.id))
    const { data: linkedAppointments } = await adminClient
      .from("appointments")
      .select("marketplace_order_id, status, source")
      .in("marketplace_order_id", serviceOrderIds)

    if (!Array.isArray(linkedAppointments) || linkedAppointments.length === 0) return

    const apptsByOrderId = new Map<string, Array<{ status?: string | null; source?: string | null }>>()
    for (const appt of linkedAppointments) {
      const oid = appt?.marketplace_order_id ? String(appt.marketplace_order_id) : null
      if (!oid) continue
      const list = apptsByOrderId.get(oid) || []
      list.push(appt)
      apptsByOrderId.set(oid, list)
    }

    const updatesToPersist: Array<{ id: string; nextStatus: string }> = []
    for (const ord of serviceOnlyOrders) {
      const derived = deriveServiceOrderDeliveryStatus(apptsByOrderId.get(String(ord.id)))
      if (!derived) continue
      const currentCanonical = canonicalDeliveryStatus(ord.delivery_status)
      if (currentCanonical !== derived || !ord.delivery_status) {
        ord.delivery_status = derived
        updatesToPersist.push({ id: String(ord.id), nextStatus: derived })
      }
    }

    if (updatesToPersist.length > 0) {
      // Persist in background so SSR/pagination response never waits on DB writes
      void Promise.all(
        updatesToPersist.map(({ id, nextStatus }) =>
          adminClient.from("orders").update({ delivery_status: nextStatus }).eq("id", id),
        ),
      ).catch(() => {})
    }
  } catch (e) {
    console.error("[MY_ORDERS] Error reconciling service order statuses:", e)
  }
}

/**
 * Fetches a fast, lightweight page of orders for the authenticated buyer.
 * Used both by SSR (app/pedidos/page.tsx) and client-side "load more" / pagination.
 */
export async function fetchMyOrdersLightPageForUser(
  userId: string,
  options?: { offset?: number; limit?: number },
): Promise<{ orders: any[]; hasMore: boolean; nextOffset: number }> {
  const limit = Math.min(Math.max(options?.limit ?? 20, 1), 50)
  const offset = Math.max(options?.offset ?? 0, 0)
  const adminClient = await createAdminClient()

  // Fetch buyer orders and linked ERP customer IDs in parallel
  const fetchWindow = offset + limit + 1
  const [directOrdersRes, linkedCustomerIds] = await Promise.all([
    adminClient
      .from("orders")
      .select(LIGHT_ORDER_SELECT)
      .eq("buyer_id", userId)
      .order("created_at", { ascending: false })
      .range(0, fetchWindow - 1),
    getLinkedCustomerIds(adminClient, userId),
  ])

  let mergedOrders: any[] = directOrdersRes.data || []

  if (linkedCustomerIds.length > 0) {
    const idChunks: string[][] = []
    for (let i = 0; i < linkedCustomerIds.length; i += LINKED_CUSTOMERS_QUERY_CHUNK) {
      idChunks.push(linkedCustomerIds.slice(i, i + LINKED_CUSTOMERS_QUERY_CHUNK))
    }

    const linkedResults = await Promise.all(
      idChunks.map((ids) => {
        const idList = ids.join(",")
        return adminClient
          .from("orders")
          .select(LIGHT_ORDER_SELECT)
          .or(`customer_id.in.(${idList}),buyer_id.in.(${idList})`)
          .order("created_at", { ascending: false })
          .range(0, fetchWindow - 1)
      }),
    )

    const mergedById = new Map<string, any>()
    for (const ord of mergedOrders) {
      if (ord?.id) mergedById.set(String(ord.id), ord)
    }
    for (const res of linkedResults) {
      if (res.error) continue
      for (const ord of res.data || []) {
        if (!ord?.id || mergedById.has(String(ord.id))) continue
        mergedById.set(String(ord.id), { ...ord, is_erp_order: true })
      }
    }

    mergedOrders = Array.from(mergedById.values()).sort((a: any, b: any) =>
      String(b?.created_at || "").localeCompare(String(a?.created_at || "")),
    )
  }

  const sliced = mergedOrders.slice(offset, offset + limit + 1)
  const hasMore = sliced.length > limit
  const pageOrders = hasMore ? sliced.slice(0, limit) : sliced

  if (pageOrders.length > 0) {
    await reconcileServiceOrderStatuses(adminClient, pageOrders)
  }

  return {
    orders: pageOrders,
    hasMore,
    nextOffset: offset + pageOrders.length,
  }
}

export async function getMoreMyOrdersAction(options?: {
  offset?: number
  limit?: number
}): Promise<{ success: boolean; orders: any[]; hasMore: boolean; nextOffset: number }> {
  try {
    const user = await requireUser()
    const res = await fetchMyOrdersLightPageForUser(user.id, options)
    return { success: true, ...res }
  } catch (e) {
    console.error("[getMoreMyOrdersAction] failed:", e)
    return { success: false, orders: [], hasMore: false, nextOffset: options?.offset ?? 0 }
  }
}

/**
 * Hydrates a SINGLE order with full details (delivery driver, OTP, return items/evidence + R2 signed URLs, MP fields).
 * Fast (~60-120ms) because it only runs for 1 order on demand instead of 200 orders on list load.
 */
export async function fetchMyOrderDetailForUser(
  userId: string,
  orderIdOrNumber: string,
): Promise<any | null> {
  if (!orderIdOrNumber) return null
  const adminClient = await createAdminClient()

  let query = adminClient.from("orders").select(FULL_ORDER_SELECT)
  if (UUID_REGEX.test(orderIdOrNumber)) {
    query = query.eq("id", orderIdOrNumber)
  } else {
    query = query.eq("order_number", orderIdOrNumber)
  }

  const [{ data: order, error }, linkedCustomerIds] = await Promise.all([
    query.maybeSingle(),
    getLinkedCustomerIds(adminClient, userId),
  ])

  if (error || !order) return null

  // Ownership check: either direct marketplace buyer or linked ERP customer
  const isDirectBuyer = String((order as any).buyer_id || "") === userId
  const linkedSet = new Set(linkedCustomerIds)
  const isLinkedErpOrder =
    !isDirectBuyer &&
    (linkedSet.has(String((order as any).customer_id || "")) ||
      linkedSet.has(String((order as any).buyer_id || "")))

  if (!isDirectBuyer && !isLinkedErpOrder) {
    return null
  }

  const hydrated: any = isLinkedErpOrder ? { ...order, is_erp_order: true } : { ...order }
  if (hydrated.partners) {
    hydrated.partners = withMpPartnerFields(hydrated.partners)
  }

  const orderId = String(hydrated.id)

  // Run service status reconciliation, delivery assignment, legacy delivery, OTP, and R2 evidence signing in parallel
  const TERMINAL_SITUATIONS = new Set(["cancelled", "refunded", "completed", "pending", "payment_failed"])
  const TERMINAL_DELIVERY_STATUSES = new Set(["delivered", "completed", "cancelled", "delivery_failed"])
  const sit = String(hydrated.situation || "").toLowerCase()
  const deliv = String(hydrated.delivery_status || "").toLowerCase()
  const isOtpEligible =
    hydrated.delivery_type !== "pickup" &&
    !TERMINAL_SITUATIONS.has(sit) &&
    !TERMINAL_DELIVERY_STATUSES.has(deliv)

  const evidenceToSign: Array<{ ev: any; key: string }> = []
  for (const rr of hydrated.return_requests || []) {
    for (const ev of rr.return_evidence || []) {
      if (!ev.file_url && ev.file_key && typeof ev.file_key === "string" && !ev.file_key.includes("..")) {
        evidenceToSign.push({ ev, key: ev.file_key })
      }
    }
  }

  const [, assignmentsRes, deliveryLinksRes, otpRes] = await Promise.all([
    reconcileServiceOrderStatuses(adminClient, [hydrated]),
    adminClient
      .from("delivery_assignments")
      .select("id, order_id, driver_id, status, assigned_at, accepted_at, picked_up_at, out_for_delivery_at, completed_at, failure_reason")
      .eq("order_id", orderId)
      .in("status", ["assigned", "accepted", "picked_up", "out_for_delivery", "delivered"])
      .order("assigned_at", { ascending: false })
      .limit(1),
    adminClient
      .from("delivery_orders")
      .select("order_id, delivery_id, deliveries(id, delivery_person_id, status, estimated_duration_minutes, distance_km)")
      .eq("order_id", orderId)
      .limit(1),
    isOtpEligible
      ? import("@/lib/services/delivery-otp.service")
          .then(({ getCustomerDeliveryOtp }) =>
            getCustomerDeliveryOtp({ orderId, userId, adminClient, orderData: hydrated }),
          )
          .catch(() => null)
      : Promise.resolve(null),
    evidenceToSign.length > 0
      ? import("@/lib/r2/server")
          .then(({ generateSignedDownloadUrl }) =>
            Promise.all(
              evidenceToSign.map(async ({ ev, key }) => {
                try {
                  ev.signed_url = await generateSignedDownloadUrl(key)
                } catch {}
              }),
            ),
          )
          .catch(() => null)
      : Promise.resolve(null),
  ])

  if (otpRes?.success && otpRes.data?.requiresOtp) {
    hydrated.delivery_otp = otpRes.data
  }

  // Hydrate driver details for this single order if assigned
  const assignment = assignmentsRes?.data?.[0]
  const legacyLink = deliveryLinksRes?.data?.[0] as any
  const legacyDel = legacyLink?.deliveries

  if (assignment?.driver_id) {
    const driverId = String(assignment.driver_id)
    const [{ data: profile }, { data: driverRow }, { count: totalDeliveries }] = await Promise.all([
      adminClient.from("user_profiles").select("user_id, full_name, phone").eq("user_id", driverId).maybeSingle(),
      adminClient.from("delivery_drivers").select("user_id, vehicle_type, city").eq("user_id", driverId).maybeSingle(),
      adminClient
        .from("delivery_assignments")
        .select("id", { count: "exact", head: true })
        .eq("driver_id", driverId)
        .eq("status", "delivered"),
    ])

    const vehicleType =
      driverRow?.vehicle_type === "moto" ? "Moto" : driverRow?.vehicle_type === "carro" ? "Carro" : null

    hydrated.delivery_driver = {
      id: driverId,
      name: profile?.full_name || "Entregador Dudit",
      phone: profile?.phone || null,
      avatarUrl: null,
      vehicleType,
      totalDeliveries: totalDeliveries || 0,
      status: assignment.status,
      isPlatformDriver: true,
      assigned_at: assignment.assigned_at || null,
      accepted_at: assignment.accepted_at || null,
      picked_up_at: assignment.picked_up_at || null,
      out_for_delivery_at: assignment.out_for_delivery_at || null,
      completed_at: assignment.completed_at || null,
      failure_reason: assignment.failure_reason || null,
      estimatedHours: null,
      distanceKm: null,
    }
  } else if (legacyDel?.delivery_person_id) {
    const driverId = String(legacyDel.delivery_person_id)
    let estimatedHours: number | null = null
    if (legacyDel?.estimated_duration_minutes != null) {
      const mins = Number(legacyDel.estimated_duration_minutes)
      if (!Number.isNaN(mins)) {
        estimatedHours = Math.round((mins / 60) * 2) / 2
      }
    }
    const distanceKm = legacyDel?.distance_km != null ? Number(legacyDel.distance_km) : null

    hydrated.delivery_driver = {
      id: driverId,
      name: "Entregador da loja",
      phone: null,
      avatarUrl: null,
      vehicleType: null,
      totalDeliveries: 0,
      status: legacyDel.status,
      isPlatformDriver: false,
      assigned_at: null,
      accepted_at: null,
      picked_up_at: null,
      out_for_delivery_at: null,
      completed_at: null,
      failure_reason: null,
      estimatedHours,
      distanceKm,
    }
  }

  return hydrated
}

export async function getMyOrderDetailAction(
  orderIdOrNumber: string,
): Promise<{ success: boolean; order: any | null }> {
  try {
    const user = await requireUser()
    const order = await fetchMyOrderDetailForUser(user.id, orderIdOrNumber)
    return { success: Boolean(order), order }
  } catch (e) {
    console.error("[getMyOrderDetailAction] failed:", e)
    return { success: false, order: null }
  }
}
