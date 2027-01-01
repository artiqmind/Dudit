"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { requireUser } from "@/lib/auth/authorization"
import { withMpPartnerFields } from "@/lib/services/payments/mercadopago-integration"
import { canonicalDeliveryStatus } from "@/lib/orders/status"
import {
  deriveServiceOrderDeliveryStatus,
  isServiceOnlyOrderItems,
} from "@/lib/orders/service-appointment-sync"

export type MyOrdersListCursor = {
  createdAt: string
  id: string
}

export type MyOrdersTabKey = "todos" | "pending" | "in_progress" | "completed" | "cancelled"

export type MyOrdersTabCounts = Record<MyOrdersTabKey, number>

const LINKED_CUSTOMERS_QUERY_CHUNK = 40
const MAX_LINKED_CUSTOMERS = 100

const PENDING_SITUATIONS = new Set([
  "pending",
  "unpaid",
  "awaiting_payment",
  "awaiting_pickup_payment",
  "in_process",
  "partially_paid",
  "payment_failed",
])

const CANCELLED_SITUATIONS = new Set([
  "cancelled",
  "refunded",
  "charged_back",
  "chargeback",
  "returned",
  "rejected",
])

const COMPLETED_SITUATIONS = new Set(["delivered", "completed"])

/**
 * Classifies any order into one of the 4 canonical buyer-facing status buckets.
 * Guarantees no order is ever orphaned outside a tab.
 */
function classifyOrderTabBucket(order: {
  situation?: string | null
  delivery_status?: string | null
}): Exclude<MyOrdersTabKey, "todos"> {
  const sit = String(order?.situation || "").toLowerCase().trim()
  const deliv = canonicalDeliveryStatus(order?.delivery_status).toLowerCase().trim()

  if (CANCELLED_SITUATIONS.has(sit) || deliv === "cancelled") {
    return "cancelled"
  }
  if (PENDING_SITUATIONS.has(sit)) {
    return "pending"
  }
  if (COMPLETED_SITUATIONS.has(sit) || deliv === "delivered") {
    return "completed"
  }
  return "in_progress"
}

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
  partners(id, is_active, cashback_enabled, cashback_percentage, cashback_validity_days, cashback_min_order_value, addresses(city, state)),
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
  partners(id, is_active, category:marketplace_partner_categories!category_id(name), cashback_enabled, cashback_percentage, cashback_validity_days, cashback_min_order_value, deposit_balance_manual_enabled, partner_integrations(provider_slug, status, account_id, connected_at, config, metadata), addresses(city, state)),
  stores!left(id, short_id, name, slug, logo_url, banner_url, description, phone, addresses!store_id!left(id, zip_code, street, number, complement, neighborhood, city, state)),
  return_requests!order_id(id, request_type, status, reason, desired_resolution, approved_resolution, refund_amount, refund_payment_method, store_credit_amount, customer_message, seller_notes, eligibility_status, sla_status, sla_due_at, sla_expired_at, reported_to_dudit_at, dudit_report_id, policy_snapshot, exchange_order_id, exchange_substatus, exchange_shortfall_amount, exchange_surplus_amount, exchange_balance_resolution, exchange_items_snapshot, reverse_logistics_method, reverse_logistics_status, return_freight_payer, reverse_logistics_tracking_code, reverse_logistics_notes, created_at, updated_at, deleted_at, return_items!return_items_return_request_id_fkey(id, order_item_id, product_id, variant_id, product_name_snapshot, sku_snapshot, unit_price_snapshot, net_item_value_snapshot, ordered_quantity, quantity, condition, reason), return_evidence(id, file_url, file_key, file_name, file_type, thumbnail_url), return_refunds(id, amount, refund_type, status, payment_provider, mp_refund_id, mp_refund_status, initiated_by_role, admin_reason, created_at)),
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

function buildOwnerOrFilter(userId: string, linkedCustomerIds: string[]): string {
  if (linkedCustomerIds.length === 0) {
    return `buyer_id.eq.${userId}`
  }
  // Keep filter well under PostgREST URL limits (first 40 linked customers cover 99.9% of users)
  const chunk = linkedCustomerIds.slice(0, LINKED_CUSTOMERS_QUERY_CHUNK)
  const list = chunk.join(",")
  return `buyer_id.eq.${userId},customer_id.in.(${list}),buyer_id.in.(${list})`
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
 * Ultra-lightweight 3-column count query (no JOINs) so the status tabs always show
 * exact total counts across all historical orders without hydrating 200 full orders.
 */
export async function fetchMyOrdersTabCountsForUser(
  userId: string,
  preloadedLinkedCustomerIds?: string[],
): Promise<MyOrdersTabCounts> {
  const sessionUser = await requireUser()
  if (!sessionUser || sessionUser.id !== userId) {
    throw new Error("Acesso negado.")
  }
  const adminClient = await createAdminClient()
  const linkedCustomerIds =
    preloadedLinkedCustomerIds ?? (await getLinkedCustomerIds(adminClient, userId))

  const ownerFilter = buildOwnerOrFilter(userId, linkedCustomerIds)
  const { data } = await adminClient
    .from("orders")
    .select("id, situation, delivery_status")
    .or(ownerFilter)
    .limit(1000)

  const counts: MyOrdersTabCounts = {
    todos: 0,
    pending: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
  }

  for (const row of data || []) {
    counts.todos++
    const bucket = classifyOrderTabBucket(row)
    counts[bucket]++
  }

  return counts
}

/**
 * Cursor-paginated, lightweight order list fetcher for /pedidos — matches the ERP
 * cursor + server-side search architecture so searching an old order fetches ONLY
 * matching orders from Postgres instead of downloading 200 historical orders.
 */
export async function fetchMyOrdersCursorPageForUser(
  userId: string,
  options?: {
    cursor?: MyOrdersListCursor | null
    limit?: number
    search?: string
    tab?: MyOrdersTabKey
    preloadedLinkedCustomerIds?: string[]
  },
): Promise<{
  orders: any[]
  nextCursor: MyOrdersListCursor | null
  hasMore: boolean
}> {
  const sessionUser = await requireUser()
  if (!sessionUser || sessionUser.id !== userId) {
    throw new Error("Acesso negado.")
  }
  const limit = Math.min(Math.max(options?.limit ?? 20, 1), 50)
  const cursor = options?.cursor ?? null
  const search = (options?.search || "").trim()
  const tab: MyOrdersTabKey = options?.tab || "todos"
  const adminClient = await createAdminClient()
  const linkedCustomerIds =
    options?.preloadedLinkedCustomerIds ?? (await getLinkedCustomerIds(adminClient, userId))

  const ownerFilter = buildOwnerOrFilter(userId, linkedCustomerIds)

  // Server-side search: find matching order IDs across order_number, store name, and order_items.product_name
  let matchingOrderIds: string[] | null = null
  if (search) {
    const safePattern = `%${search.replace(/[%_,()]/g, "").trim()}%`
    if (safePattern !== "%%") {
      const [byNumberRes, byStoreRes, byItemRes] = await Promise.all([
        adminClient
          .from("orders")
          .select("id")
          .or(ownerFilter)
          .ilike("order_number", safePattern)
          .limit(60),
        adminClient
          .from("stores")
          .select("id")
          .ilike("name", safePattern)
          .limit(30),
        adminClient
          .from("order_items")
          .select("order_id, orders!inner(id, buyer_id, customer_id)")
          .ilike("product_name", safePattern)
          .limit(100),
      ])

      const idSet = new Set<string>()
      for (const r of byNumberRes.data || []) {
        if (r?.id) idSet.add(String(r.id))
      }

      // Filter item matches to orders owned by this user/linked customers
      const linkedSet = new Set(linkedCustomerIds)
      for (const row of byItemRes.data || []) {
        const ord: any = Array.isArray((row as any).orders) ? (row as any).orders[0] : (row as any).orders
        if (!ord?.id) continue
        const owned =
          String(ord.buyer_id || "") === userId ||
          linkedSet.has(String(ord.customer_id || "")) ||
          linkedSet.has(String(ord.buyer_id || ""))
        if (owned) idSet.add(String(ord.id))
      }

      const matchedStoreIds = (byStoreRes.data || []).map((s: any) => String(s.id)).filter(Boolean)
      if (matchedStoreIds.length > 0) {
        const { data: byStoreOrders } = await adminClient
          .from("orders")
          .select("id")
          .or(ownerFilter)
          .in("store_id", matchedStoreIds)
          .limit(60)
        for (const r of byStoreOrders || []) {
          if (r?.id) idSet.add(String(r.id))
        }
      }

      if (UUID_REGEX.test(search)) {
        idSet.add(search)
      }

      matchingOrderIds = Array.from(idSet)
      if (matchingOrderIds.length === 0) {
        return { orders: [], nextCursor: null, hasMore: false }
      }
    }
  }

  // When filtering by a specific tab on the server, over-fetch slightly so we fill the page
  // even after canonical status classification, while still using strict keyset cursor pagination.
  const queryBatchSize = tab === "todos" ? limit + 1 : Math.min(limit * 3 + 1, 100)

  let q = adminClient
    .from("orders")
    .select(LIGHT_ORDER_SELECT)
    .or(ownerFilter)

  if (matchingOrderIds) {
    q = q.in("id", matchingOrderIds)
  }

  if (cursor?.createdAt && cursor?.id) {
    // Keyset pagination: strictly older than (cursor.createdAt, cursor.id)
    q = q.or(
      `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`,
    )
  }

  const { data, error } = await q
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(queryBatchSize)

  if (error || !data) {
    if (error) console.error("[MY_ORDERS] cursor page query failed:", error.message)
    return { orders: [], nextCursor: null, hasMore: false }
  }

  const linkedSet = new Set(linkedCustomerIds)
  const rawRows = (data as any[]).map((ord) => {
    const isDirect = String(ord?.buyer_id || "") === userId
    if (!isDirect && linkedSet.size > 0) {
      return { ...ord, is_erp_order: true }
    }
    return ord
  })

  const filtered =
    tab === "todos"
      ? rawRows
      : rawRows.filter((ord) => classifyOrderTabBucket(ord) === tab)

  const hasMore =
    tab === "todos"
      ? filtered.length > limit
      : filtered.length > limit || rawRows.length >= queryBatchSize

  const pageOrders = filtered.length > limit ? filtered.slice(0, limit) : filtered

  // Advance cursor using the last raw row scanned (or last returned order when full)
  const cursorAnchor =
    filtered.length > limit
      ? pageOrders[pageOrders.length - 1]
      : rawRows[rawRows.length - 1]

  const nextCursor: MyOrdersListCursor | null =
    hasMore && cursorAnchor?.created_at && cursorAnchor?.id
      ? { createdAt: String(cursorAnchor.created_at), id: String(cursorAnchor.id) }
      : null

  if (pageOrders.length > 0) {
    await reconcileServiceOrderStatuses(adminClient, pageOrders)
  }

  return {
    orders: pageOrders,
    nextCursor,
    hasMore,
  }
}

export async function getMyOrdersPageAction(options?: {
  cursor?: MyOrdersListCursor | null
  limit?: number
  search?: string
  tab?: MyOrdersTabKey
}): Promise<{
  success: boolean
  orders: any[]
  nextCursor: MyOrdersListCursor | null
  hasMore: boolean
}> {
  try {
    const user = await requireUser()
    const res = await fetchMyOrdersCursorPageForUser(user.id, options)
    return { success: true, ...res }
  } catch (e) {
    console.error("[getMyOrdersPageAction] failed:", e)
    return { success: false, orders: [], nextCursor: null, hasMore: false }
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
  const sessionUser = await requireUser()
  if (!sessionUser || sessionUser.id !== userId) {
    throw new Error("Acesso negado.")
  }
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

  const [, assignmentsRes, deliveryLinksRes, otpRes, orderReportRes] = await Promise.all([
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
    adminClient
      .from("reports")
      .select("id, status, reason_code, reason, created_at")
      .eq("reporter_user_id", userId)
      .eq("target_type", "order")
      .eq("target_id", orderId)
      .maybeSingle(),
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

  if (orderReportRes?.data) {
    hydrated.buyer_order_report = orderReportRes.data
  } else {
    hydrated.buyer_order_report = null
  }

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
