import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import { createNotification, createNotificationsForUsers } from "./notification.service"

const MAX_DRIVER_FANOUT = 50

function formatCurrencyBRL(value: number): string {
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0
  return safe.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

function normalizePlace(value?: string | null): string {
  if (!value) return ""
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
}

async function resolveStoreDisplayAndLocation(
  admin: ReturnType<typeof getAdminClient>,
  partnerId: string,
  storeId: string | null,
): Promise<{ storeName: string; city: string | null; state: string | null }> {
  const [{ data: store }, { data: partner }, { data: addressRows }] = await Promise.all([
    storeId
      ? admin.from("stores").select("id, name").eq("id", storeId).maybeSingle()
      : Promise.resolve({ data: null }),
    admin.from("partners").select("id, business_info").eq("id", partnerId).maybeSingle(),
    storeId
      ? admin
          .from("addresses")
          .select("city, state, is_default, store_id, created_at")
          .or(`store_id.eq.${storeId},partner_id.eq.${partnerId}`)
          .order("is_default", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: true })
          .limit(5)
      : admin
          .from("addresses")
          .select("city, state, is_default, store_id, created_at")
          .eq("partner_id", partnerId)
          .order("is_default", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: true })
          .limit(5),
  ])

  const businessInfo = (partner?.business_info || {}) as Record<string, unknown>
  const storeName =
    (typeof store?.name === "string" && store.name.trim()) ||
    (typeof businessInfo.nome_fantasia === "string" && businessInfo.nome_fantasia.trim()) ||
    (typeof businessInfo.razao_social === "string" && businessInfo.razao_social.trim()) ||
    "Estabelecimento"

  const addresses = (addressRows || []) as Array<{
    city?: string | null
    state?: string | null
    store_id?: string | null
  }>
  const matchedAddress =
    addresses.find((a) => storeId && a.store_id === storeId && a.city && a.state) ||
    addresses.find((a) => a.city && a.state) ||
    null

  return {
    storeName,
    city: matchedAddress?.city || null,
    state: matchedAddress?.state || null,
  }
}

async function resolveFallbackEligibleDriverIds(
  admin: ReturnType<typeof getAdminClient>,
  partnerId: string,
  storeCity: string | null,
  storeState: string | null,
): Promise<string[]> {
  const nowIso = new Date().toISOString()

  const { data: drivers } = await admin
    .from("delivery_drivers")
    .select("user_id, city, state, cooldown_until, capacity_orders")
    .eq("is_active", true)
    .eq("availability_status", "available")
    .limit(200)

  const activeDrivers = (drivers || []).filter((d: any) => {
    if (!d?.user_id) return false
    if (d.cooldown_until && String(d.cooldown_until) > nowIso) return false
    return true
  })

  if (activeDrivers.length === 0) return []

  const candidateIds = activeDrivers.map((d: any) => String(d.user_id))

  const [{ data: activeAssignments }, { data: partnerLinks }] = await Promise.all([
    admin
      .from("delivery_assignments")
      .select("driver_id")
      .in("driver_id", candidateIds)
      .in("status", ["assigned", "accepted", "picked_up", "out_for_delivery"]),
    admin
      .from("delivery_driver_partners")
      .select("driver_id, partner_id")
      .in("driver_id", candidateIds)
      .eq("is_active", true),
  ])

  const activeCountByDriver = new Map<string, number>()
  for (const row of activeAssignments || []) {
    const id = String((row as any).driver_id || "")
    if (!id) continue
    activeCountByDriver.set(id, (activeCountByDriver.get(id) || 0) + 1)
  }

  const linkedPartnersByDriver = new Map<string, Set<string>>()
  for (const row of partnerLinks || []) {
    const driverId = String((row as any).driver_id || "")
    const linkedPartnerId = String((row as any).partner_id || "")
    if (!driverId || !linkedPartnerId) continue
    if (!linkedPartnersByDriver.has(driverId)) {
      linkedPartnersByDriver.set(driverId, new Set())
    }
    linkedPartnersByDriver.get(driverId)!.add(linkedPartnerId)
  }

  const normStoreCity = normalizePlace(storeCity)
  const normStoreState = normalizePlace(storeState)

  return activeDrivers
    .filter((driver: any) => {
      const driverId = String(driver.user_id)
      const capacity = Math.max(Number(driver.capacity_orders || 1), 1)
      if ((activeCountByDriver.get(driverId) || 0) >= capacity) return false

      const restrictedPartners = linkedPartnersByDriver.get(driverId)
      if (restrictedPartners && restrictedPartners.size > 0 && !restrictedPartners.has(partnerId)) {
        return false
      }

      const normDriverCity = normalizePlace(driver.city)
      const normDriverState = normalizePlace(driver.state)
      if (normStoreCity && normStoreState && normDriverCity && normDriverState) {
        if (normDriverCity !== normStoreCity || normDriverState !== normStoreState) {
          return false
        }
      }

      return true
    })
    .map((driver: any) => String(driver.user_id))
    .slice(0, MAX_DRIVER_FANOUT)
}

/**
 * Envia notificação (PWA Push + In-App) para entregadores elegíveis quando
 * novas entregas ficam disponíveis no Portal do Entregador.
 *
 * Prioriza os entregadores selecionados pelo motor `dispatch_tick()` em
 * `delivery_offers` (respeitando raio, score, veículo e ofertas dirigidas).
 * Caso ainda não existam ofertas pendentes, faz fallback para entregadores
 * ativos/online elegíveis na mesma cidade/parceiro.
 *
 * Idempotente por (assignmentId, driverId) — pode ser chamada com segurança
 * após cada `dispatch_tick()` sem enviar alertas duplicados ao mesmo entregador.
 */
export async function notifyEligibleDriversForAvailableDeliveries(params: {
  partnerId: string
  assignmentIds: string[]
  deliveryId?: string | null
  isBonusUpdate?: boolean
  bonusAmount?: number
}): Promise<{ notified: number }> {
  const uniqueAssignmentIds = Array.from(new Set(params.assignmentIds.filter(Boolean)))
  if (!params.partnerId || uniqueAssignmentIds.length === 0) {
    return { notified: 0 }
  }

  try {
    const admin = getAdminClient()

    const { data: assignments } = await admin
      .from("delivery_assignments")
      .select("id, order_id, delivery_id, partner_id, driver_id, status, delivery_fee, bonus_amount")
      .in("id", uniqueAssignmentIds)
      .eq("partner_id", params.partnerId)
      .is("driver_id", null)
      .in("status", ["available", "requested", "assigned"])

    const openAssignments = (assignments || []) as Array<{
      id: string
      order_id: string
      delivery_id: string | null
      partner_id: string
      delivery_fee: number | null
      bonus_amount: number | null
    }>

    if (openAssignments.length === 0) {
      return { notified: 0 }
    }

    const openIds = openAssignments.map((a) => String(a.id))
    const primaryAssignment = openAssignments[0]!
    const primaryAssignmentId = String(primaryAssignment.id)

    const { data: primaryOrder } = await admin
      .from("orders")
      .select("id, store_id")
      .eq("id", primaryAssignment.order_id)
      .maybeSingle()

    const storeId = primaryOrder?.store_id ? String(primaryOrder.store_id) : null
    const { storeName, city: storeCity, state: storeState } = await resolveStoreDisplayAndLocation(
      admin,
      params.partnerId,
      storeId,
    )

    const nowIso = new Date().toISOString()
    const { data: pendingOffers } = await admin
      .from("delivery_offers")
      .select("driver_id")
      .in("assignment_id", openIds)
      .eq("status", "pending")
      .gt("expires_at", nowIso)
      .limit(MAX_DRIVER_FANOUT)

    let targetDriverIds: string[] = Array.from(
      new Set<string>(
        (pendingOffers || [])
          .map((row: any) => String(row.driver_id || ""))
          .filter(Boolean),
      ),
    ).slice(0, MAX_DRIVER_FANOUT)

    if (targetDriverIds.length === 0) {
      targetDriverIds = await resolveFallbackEligibleDriverIds(
        admin,
        params.partnerId,
        storeCity,
        storeState,
      )
    }

    if (targetDriverIds.length === 0) {
      return { notified: 0 }
    }

    const totalFee = openAssignments.reduce((acc, row) => acc + Number(row.delivery_fee || 0), 0)
    const totalBonus = openAssignments.reduce((acc, row) => acc + Number(row.bonus_amount || 0), 0)
    const effectiveBonus = params.isBonusUpdate && params.bonusAmount ? Number(params.bonusAmount) : totalBonus
    const totalPayout = totalFee + effectiveBonus
    const orderCount = openAssignments.length

    const title = params.isBonusUpdate
      ? "Bônus adicionado em entrega disponível!"
      : orderCount > 1
        ? `Nova rota disponível (${orderCount} pedidos)!`
        : "Nova entrega disponível!"

    const payoutPart =
      totalPayout > 0
        ? ` • Remuneração de ${formatCurrencyBRL(totalPayout)}${effectiveBonus > 0 ? ` (inclui bônus de ${formatCurrencyBRL(effectiveBonus)})` : ""}`
        : ""
    const message = `${storeName}${payoutPart}. Toque para ver os detalhes e aceitar.`
    const href = `/entregadores/entregas-disponiveis?view=${encodeURIComponent(primaryAssignmentId)}`
    const bonusSuffix = params.isBonusUpdate ? `:bonus:${Math.round(effectiveBonus * 100)}` : ""

    await createNotificationsForUsers(targetDriverIds, (driverId) => ({
      userId: driverId,
      type: "delivery_available",
      title,
      message,
      entityType: "delivery_assignment",
      entityId: primaryAssignmentId,
      data: {
        audience: "driver",
        scope: "partner",
        partner_id: params.partnerId,
        store_id: storeId,
        store_name: storeName,
        assignment_id: primaryAssignmentId,
        delivery_id: params.deliveryId || primaryAssignment.delivery_id || null,
        delivery_fee: totalFee,
        bonus_amount: effectiveBonus,
        order_count: orderCount,
        href,
      },
      idempotencyKey: `delivery_available:${primaryAssignmentId}:${driverId}${bonusSuffix}`,
      origin: "system",
    }))

    return { notified: targetDriverIds.length }
  } catch (err) {
    console.error("[delivery-driver-notifications] notifyEligibleDriversForAvailableDeliveries failed:", err)
    return { notified: 0 }
  }
}

/**
 * Notifica um entregador específico quando uma entrega é atribuída diretamente a ele.
 */
export async function notifyDriverOfDirectAssignment(params: {
  partnerId: string
  driverId: string
  assignmentId: string
  deliveryId?: string | null
  orderCount?: number
  deliveryFee?: number
  storeId?: string | null
}): Promise<void> {
  if (!params.partnerId || !params.driverId || !params.assignmentId) return

  try {
    const admin = getAdminClient()
    const { storeName } = await resolveStoreDisplayAndLocation(
      admin,
      params.partnerId,
      params.storeId ?? null,
    )

    const orderCount = Math.max(Number(params.orderCount || 1), 1)
    const fee = Number(params.deliveryFee || 0)
    const feePart = fee > 0 ? ` • Taxa de ${formatCurrencyBRL(fee)}` : ""
    const title =
      orderCount > 1
        ? `Nova rota atribuída (${orderCount} pedidos)!`
        : "Nova entrega atribuída a você!"
    const message = `${storeName}${feePart}. Acesse Minhas Entregas para acompanhar.`
    const href = `/entregadores/entregas?view=${encodeURIComponent(params.assignmentId)}`

    await createNotification({
      userId: params.driverId,
      type: "delivery_available",
      title,
      message,
      entityType: "delivery_assignment",
      entityId: params.assignmentId,
      data: {
        audience: "driver",
        scope: "partner",
        partner_id: params.partnerId,
        store_id: params.storeId ?? null,
        store_name: storeName,
        assignment_id: params.assignmentId,
        delivery_id: params.deliveryId || null,
        delivery_fee: fee,
        order_count: orderCount,
        href,
      },
      idempotencyKey: `delivery_assigned:${params.assignmentId}:${params.driverId}`,
      origin: "system",
    })
  } catch (err) {
    console.error("[delivery-driver-notifications] notifyDriverOfDirectAssignment failed:", err)
  }
}
