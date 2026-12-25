import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import { createNotification, buildIdempotencyKey } from "./notification.service"
import { buildNotificationContent } from "@/lib/notifications/templates"
import { checkIsAddonActive, recordAddonEvent } from "@/lib/services/addon.service"

const ABANDONMENT_THRESHOLD_MINUTES = 4 * 60
const NOTIFICATION_COOLDOWN_MS = 24 * 60 * 60 * 1000
const MAX_ABANDONMENT_AGE_MS = 7 * 24 * 60 * 60 * 1000
const MAX_REMINDERS_PER_CYCLE = 2
const ATTRIBUTION_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
const CLICK_FALLBACK_DEDUP_MS = 24 * 60 * 60 * 1000
const MAX_PRODUCT_NAMES = 3

interface SweepResult {
  processed: number
  notified: number
  skippedCooldown: number
  skippedMaxReminders: number
  skippedNoToken: number
  errors: number
}

interface CartItemAgg {
  user_id: string
  partner_id: string
  store_id: string | null
  item_type: string
  quantity: number
  product_id: string | null
  service_id: string | null
  variant_id: string | null
  productName: string | null
  updatedAt: string | null
}

export async function sweepAbandonedCarts(
  client: ReturnType<typeof getAdminClient> = getAdminClient(),
): Promise<SweepResult> {
  const nowMs = Date.now()
  const threshold = new Date(
    nowMs - ABANDONMENT_THRESHOLD_MINUTES * 60 * 1000,
  ).toISOString()
  const maxAgeCutoff = new Date(nowMs - MAX_ABANDONMENT_AGE_MS).toISOString()
  const cooldownCutoffMs = nowMs - NOTIFICATION_COOLDOWN_MS
  const now = new Date(nowMs).toISOString()

  const result: SweepResult = {
    processed: 0,
    notified: 0,
    skippedCooldown: 0,
    skippedMaxReminders: 0,
    skippedNoToken: 0,
    errors: 0,
  }

  const { data: cartItems, error } = await client
    .from("cart_items")
    .select(`
      user_id,
      partner_id,
      store_id,
      item_type,
      quantity,
      product_id,
      service_id,
      variant_id,
      updated_at,
      products!left(id, name, is_active, deleted_at, status, show_in_marketplace),
      services!left(id, name, is_active, deleted_at, status, show_in_marketplace)
    `)
    .lt("updated_at", threshold)
    .gte("updated_at", maxAgeCutoff)
    .eq("selected", true)

  if (error) {
    console.error("[cart-abandonment] Error fetching cart items:", error.message)
    return result
  }

  if (!cartItems || cartItems.length === 0) {
    return result
  }

  const { isCartItemUnavailable } = await import("@/lib/commerce/cart-availability")
  const activeCartItems = (cartItems as any[]).filter((item) => !isCartItemUnavailable(item))
  if (activeCartItems.length === 0) {
    return result
  }

  const cartsByUser = groupCartItemsByUser(activeCartItems)
  const userIds = Object.keys(cartsByUser)
  const [recentNotificationsByUser, profiles] = await Promise.all([
    fetchRecentAbandonmentNotifications(client, userIds, maxAgeCutoff),
    fetchUserProfiles(client, userIds),
  ])

  const addonActiveCache = new Map<string, boolean>()
  const isAddonActiveForPartner = async (partnerId: string): Promise<boolean> => {
    const cached = addonActiveCache.get(partnerId)
    if (cached !== undefined) return cached
    const active = await checkIsAddonActive(partnerId, "cart_abandonment")
    addonActiveCache.set(partnerId, active)
    return active
  }

  const entries = Object.entries(cartsByUser)
  for (const [userId, items] of entries) {
    result.processed++

    const recentNotifs = recentNotificationsByUser.get(userId) || []

    if (recentNotifs.some((ts) => ts >= cooldownCutoffMs)) {
      result.skippedCooldown++
      continue
    }

    // Agrupa os itens da sacola por parceiro e escolhe o primeiro parceiro elegível
    // (com o aplicativo ativo), ordenado pela atividade mais recente.
    const itemsByPartner = groupItemsByPartner(items)
    let eligiblePartnerId: string | null = null
    let eligibleItems: CartItemAgg[] = []

    for (const [candidatePartnerId, partnerItems] of itemsByPartner) {
      if (await isAddonActiveForPartner(candidatePartnerId)) {
        eligiblePartnerId = candidatePartnerId
        eligibleItems = partnerItems
        break
      }
    }

    if (!eligiblePartnerId || eligibleItems.length === 0) {
      continue
    }

    // Limita a quantidade total de lembretes por ciclo de abandono (desde a última atualização da sacola)
    const lastActivityMs = getLatestActivityMs(eligibleItems)
    const remindersInCurrentCycle =
      lastActivityMs !== null
        ? recentNotifs.filter((ts) => ts >= lastActivityMs).length
        : recentNotifs.length

    if (remindersInCurrentCycle >= MAX_REMINDERS_PER_CYCLE) {
      result.skippedMaxReminders++
      continue
    }

    const firstItem = eligibleItems[0]
    const partnerId = eligiblePartnerId
    const storeId = firstItem.store_id ? String(firstItem.store_id) : null
    const storeName = await resolveStoreName(client, partnerId, firstItem.store_id)

    const productNames = buildProductNames(eligibleItems)
    const itemCount = eligibleItems.length
    const totalQuantity = eligibleItems.reduce((sum, i) => sum + (i.quantity || 1), 0)

    const profile = profiles.get(userId)
    const customerName = profile?.fullName?.trim() || undefined
    const phone = profile?.phone?.trim() || undefined

    const { title, message } = buildNotificationContent("cart_abandoned", "customer", {
      storeName,
      itemCount,
      productNames,
      customerName,
    })

    const idempotencyKey = buildIdempotencyKey(
      "cart_abandoned",
      "cart",
      `user-${userId}`,
      userId,
      `sweep-${now.slice(0, 10)}`,
    )

    try {
      const { notification, created } = await createNotification({
        userId,
        type: "cart_abandoned",
        title,
        message,
        entityType: "cart",
        entityId: null,
        data: {
          itemCount,
          totalQuantity,
          storeName,
          store_id: storeId,
          productNames,
          customerName,
          customer_name: customerName,
          phone,
          partner_id: partnerId,
          audience: "customer",
        },
        idempotencyKey,
        origin: "system",
      })
      if (created) {
        result.notified++

        // Registra métrica do aplicativo
        await recordAddonEvent({
          partnerId,
          addonSlug: "cart_abandonment",
          eventType: "sent",
          entityType: "cart",
          entityId: userId,
          metadata: {
            itemCount,
            totalQuantity,
            productNames,
            customerName,
            notificationId: notification?.id,
          },
        })
      }
    } catch (err) {
      result.errors++
      console.error(
        `[cart-abandonment] Error creating notification for user ${userId}:`,
        err instanceof Error ? err.message : err,
      )
    }
  }

  return result
}

function groupCartItemsByUser(cartItems: any[]): Record<string, CartItemAgg[]> {
  const result: Record<string, CartItemAgg[]> = {}

  for (const item of cartItems) {
    const userId = String(item.user_id)
    if (!result[userId]) {
      result[userId] = []
    }

    const product = Array.isArray(item.products) ? item.products[0] : item.products
    const service = Array.isArray(item.services) ? item.services[0] : item.services

    const agg: CartItemAgg = {
      user_id: userId,
      partner_id: String(item.partner_id),
      store_id: item.store_id ? String(item.store_id) : null,
      item_type: item.item_type || "product",
      quantity: item.quantity || 1,
      product_id: item.product_id || null,
      service_id: item.service_id || null,
      variant_id: item.variant_id || null,
      productName: product?.name || service?.name || null,
      updatedAt: typeof item.updated_at === "string" ? item.updated_at : null,
    }
    result[userId].push(agg)
  }

  return result
}

function groupItemsByPartner(items: CartItemAgg[]): Array<[string, CartItemAgg[]]> {
  const byPartner = new Map<string, CartItemAgg[]>()
  for (const item of items) {
    const list = byPartner.get(item.partner_id)
    if (list) {
      list.push(item)
    } else {
      byPartner.set(item.partner_id, [item])
    }
  }
  return Array.from(byPartner.entries()).sort((a, b) => {
    const aLatest = getLatestActivityMs(a[1]) ?? 0
    const bLatest = getLatestActivityMs(b[1]) ?? 0
    return bLatest - aLatest
  })
}

function getLatestActivityMs(items: CartItemAgg[]): number | null {
  let latest: number | null = null
  for (const item of items) {
    if (!item.updatedAt) continue
    const ms = Date.parse(item.updatedAt)
    if (!Number.isNaN(ms) && (latest === null || ms > latest)) {
      latest = ms
    }
  }
  return latest
}

function buildProductNames(items: CartItemAgg[]): string[] {
  const names: string[] = []
  for (const item of items) {
    if (item.productName && !names.includes(item.productName)) {
      names.push(item.productName)
      if (names.length >= MAX_PRODUCT_NAMES) {
        break
      }
    }
  }
  return names
}

async function resolveStoreName(
  client: ReturnType<typeof getAdminClient>,
  partnerId: string,
  storeId: string | null,
): Promise<string | undefined> {
  if (storeId) {
    const { data: store } = await client
      .from("stores")
      .select("name")
      .eq("id", storeId)
      .maybeSingle()
    if (store?.name) return store.name
  }

  const { data: hqStore } = await client
    .from("stores")
    .select("name")
    .eq("partner_id", partnerId)
    .order("is_headquarters", { ascending: false })
    .limit(1)
    .maybeSingle()

  return hqStore?.name || undefined
}

async function fetchRecentAbandonmentNotifications(
  client: ReturnType<typeof getAdminClient>,
  userIds: string[],
  sinceIso: string,
): Promise<Map<string, number[]>> {
  if (userIds.length === 0) return new Map()

  const { data, error } = await client
    .from("notifications")
    .select("user_id, created_at")
    .eq("type", "cart_abandoned")
    .in("user_id", userIds)
    .gte("created_at", sinceIso)

  if (error) {
    console.error("[cart-abandonment] Error fetching recent notifications:", error.message)
    return new Map()
  }

  const map = new Map<string, number[]>()
  for (const row of (data || []) as Array<{ user_id: string; created_at: string }>) {
    const ms = Date.parse(row.created_at)
    if (Number.isNaN(ms)) continue
    const list = map.get(row.user_id)
    if (list) {
      list.push(ms)
    } else {
      map.set(row.user_id, [ms])
    }
  }

  return map
}

async function fetchUserProfiles(
  client: ReturnType<typeof getAdminClient>,
  userIds: string[],
): Promise<Map<string, { fullName: string | null; phone: string | null }>> {
  if (userIds.length === 0) return new Map()

  try {
    const { data, error } = await client
      .from("user_profiles")
      .select("user_id, full_name, phone")
      .in("user_id", userIds)

    if (error) {
      console.error("[cart-abandonment] Error fetching user profiles:", error.message)
      return new Map()
    }

    return new Map(
      (data || []).map((row: { user_id: string; full_name: string | null; phone: string | null }) => [
        row.user_id,
        { fullName: row.full_name, phone: row.phone },
      ]),
    )
  } catch (err) {
    console.error("[cart-abandonment] Unexpected error fetching user profiles:", err)
    return new Map()
  }
}

/**
 * Registra clique/interação do cliente em uma notificação de carrinho abandonado.
 * Idempotente por lembrete enviado: múltiplos cliques ou recarregamentos da sacola
 * não duplicam a métrica.
 */
export async function recordCartAbandonmentClick(
  params: {
    userId: string
    partnerId?: string | null
    notificationId?: string | null
  },
  client: ReturnType<typeof getAdminClient> = getAdminClient(),
): Promise<boolean> {
  if (!params.userId) return false

  try {
    const windowStart = new Date(Date.now() - ATTRIBUTION_WINDOW_MS).toISOString()

    let sentQuery = client
      .from("partner_addon_events")
      .select("id, partner_id, metadata, created_at")
      .eq("addon_slug", "cart_abandonment")
      .eq("event_type", "sent")
      .eq("entity_id", params.userId)
      .gte("created_at", windowStart)

    if (params.partnerId) {
      sentQuery = sentQuery.eq("partner_id", params.partnerId)
    }

    const { data: sentRows } = await sentQuery
      .order("created_at", { ascending: false })
      .limit(1)
    const sentEvent = Array.isArray(sentRows) ? sentRows[0] : null
    const resolvedPartnerId = (sentEvent?.partner_id as string | undefined) || params.partnerId || null

    if (!resolvedPartnerId) return false

    const dedupSince =
      (sentEvent?.created_at as string | undefined) ||
      new Date(Date.now() - CLICK_FALLBACK_DEDUP_MS).toISOString()

    const { data: existingClicks } = await client
      .from("partner_addon_events")
      .select("id")
      .eq("partner_id", resolvedPartnerId)
      .eq("addon_slug", "cart_abandonment")
      .eq("event_type", "clicked")
      .eq("entity_id", params.userId)
      .gte("created_at", dedupSince)
      .limit(1)

    if (existingClicks && existingClicks.length > 0) {
      return false
    }

    const sentMeta = (sentEvent?.metadata as Record<string, unknown> | undefined) || {}

    await recordAddonEvent({
      partnerId: resolvedPartnerId,
      addonSlug: "cart_abandonment",
      eventType: "clicked",
      entityType: "cart",
      entityId: params.userId,
      metadata: {
        customerName: sentMeta.customerName || undefined,
        itemCount: sentMeta.itemCount || undefined,
        notificationId: params.notificationId || undefined,
        sentEventId: sentEvent?.id || undefined,
      },
    })

    return true
  } catch (err) {
    console.warn("[cart-abandonment] Erro ao registrar clique:", err)
    return false
  }
}

/**
 * Registra conversão (venda recuperada) quando um pedido do marketplace é pago
 * (online ou manualmente no ERP) e o comprador recebeu lembrete de carrinho abandonado
 * dessa loja dentro da janela de atribuição (7 dias).
 * Idempotente por orderId.
 */
export async function recordCartAbandonmentConversion(
  params: {
    partnerId: string
    buyerId: string
    orderId: string
    amount: number
    customerName?: string | null
    orderCreatedAt?: string | null
    itemCount?: number | null
  },
  client: ReturnType<typeof getAdminClient> = getAdminClient(),
): Promise<boolean> {
  if (!params.partnerId || !params.buyerId || !params.orderId) return false

  try {
    const { data: existingConversions } = await client
      .from("partner_addon_events")
      .select("id")
      .eq("partner_id", params.partnerId)
      .eq("addon_slug", "cart_abandonment")
      .eq("event_type", "converted")
      .eq("entity_type", "order")
      .eq("entity_id", params.orderId)
      .limit(1)

    if (existingConversions && existingConversions.length > 0) {
      return false
    }

    const parsedOrderDate = params.orderCreatedAt ? new Date(params.orderCreatedAt) : null
    const referenceMs =
      parsedOrderDate && !Number.isNaN(parsedOrderDate.getTime())
        ? parsedOrderDate.getTime()
        : Date.now()
    const referenceIso = new Date(referenceMs).toISOString()
    const windowStartIso = new Date(referenceMs - ATTRIBUTION_WINDOW_MS).toISOString()

    const { data: sentRows } = await client
      .from("partner_addon_events")
      .select("id, metadata, created_at")
      .eq("partner_id", params.partnerId)
      .eq("addon_slug", "cart_abandonment")
      .eq("event_type", "sent")
      .eq("entity_id", params.buyerId)
      .gte("created_at", windowStartIso)
      .lte("created_at", referenceIso)
      .order("created_at", { ascending: false })
      .limit(1)

    const sentEvent = Array.isArray(sentRows) ? sentRows[0] : null
    if (!sentEvent) return false

    const sentMeta = (sentEvent.metadata as Record<string, unknown> | undefined) || {}
    const safeAmount = Number.isFinite(params.amount) ? Math.max(0, Number(params.amount)) : 0

    await recordAddonEvent({
      partnerId: params.partnerId,
      addonSlug: "cart_abandonment",
      eventType: "converted",
      entityType: "order",
      entityId: params.orderId,
      metadata: {
        orderId: params.orderId,
        buyerId: params.buyerId,
        amount: safeAmount,
        customerName: params.customerName || sentMeta.customerName || undefined,
        itemCount: params.itemCount || sentMeta.itemCount || 1,
        sentEventId: sentEvent.id,
      },
    })

    return true
  } catch (err) {
    console.warn("[cart-abandonment] Erro ao registrar conversão:", err)
    return false
  }
}
