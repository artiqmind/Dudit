import { canonicalDeliveryStatus, getDeliveryStatusLabel } from "@/lib/orders/status"
import { logAuditEvent } from "@/lib/services/timeline.service"

export type ServiceOrderSyncItem = {
  service_id?: string | null
  product_id?: string | null
  line_type?: string | null
  recurring_plan_id?: string | null
}

export type ServiceOrderSyncAppointment = {
  status?: string | null
  source?: string | null
}

export type DerivedServiceDeliveryStatus = "not_sent" | "preparing" | "delivered"

const COMPLETED_APPOINTMENT_STATUSES = new Set([
  "concluído",
  "concluido",
  "completed",
])

const IN_PROGRESS_APPOINTMENT_STATUSES = new Set([
  "em andamento",
  "iniciado",
  "in progress",
  "in_progress",
])

const IGNORED_APPOINTMENT_STATUSES = new Set([
  "cancelado",
  "canceled",
  "cancelled",
  "indisponível",
  "indisponivel",
  "unavailable",
])

/**
 * Retorna true quando o pedido é composto exclusivamente por serviços
 * (mesmo critério canônico de `getOrderStageInfo` em `lib/orders/status.ts`).
 * Em pedidos mistos (produtos + serviços), o status de entrega é controlado
 * pelo fluxo do produto.
 */
export function isServiceOnlyOrderItems(
  items?: ServiceOrderSyncItem[] | null,
): boolean {
  if (!Array.isArray(items) || items.length === 0) return false

  const hasServices = items.some(
    (item) => Boolean(item.service_id) || item.line_type === "service_booking",
  )
  const hasProducts = items.some(
    (item) =>
      !item.service_id &&
      !item.recurring_plan_id &&
      item.line_type !== "service_booking" &&
      item.line_type !== "subscription",
  )

  return hasServices && !hasProducts
}

/**
 * Deriva o `orders.delivery_status` canônico de um pedido exclusivamente de
 * serviços a partir de todos os agendamentos vinculados ao pedido:
 *  - Todos os agendamentos ativos concluídos -> "delivered" (Concluído)
 *  - Algum agendamento ativo em andamento ou já concluído (enquanto outros
 *    ainda não concluíram) -> "preparing" (Em andamento)
 *  - Nenhum em andamento/concluído -> "not_sent" (Pago / Aguardando início)
 *  - Nenhum agendamento ativo -> null (não altera o pedido)
 */
export function deriveServiceOrderDeliveryStatus(
  appointments?: ServiceOrderSyncAppointment[] | null,
): DerivedServiceDeliveryStatus | null {
  if (!Array.isArray(appointments) || appointments.length === 0) return null

  const activeAppointments = appointments.filter((appt) => {
    if (!appt) return false
    if (String(appt.source || "").trim().toLowerCase() === "unavailable") {
      return false
    }
    const normalized = String(appt.status || "").trim().toLowerCase()
    return !IGNORED_APPOINTMENT_STATUSES.has(normalized)
  })

  if (activeAppointments.length === 0) return null

  let completedCount = 0
  let inProgressCount = 0

  for (const appt of activeAppointments) {
    const normalized = String(appt.status || "").trim().toLowerCase()
    if (COMPLETED_APPOINTMENT_STATUSES.has(normalized)) {
      completedCount += 1
    } else if (IN_PROGRESS_APPOINTMENT_STATUSES.has(normalized)) {
      inProgressCount += 1
    }
  }

  if (completedCount === activeAppointments.length) {
    return "delivered"
  }

  if (inProgressCount > 0 || completedCount > 0) {
    return "preparing"
  }

  return "not_sent"
}

export async function syncServiceOrderDeliveryStatusFromAppointments(params: {
  adminClient: any
  orderId: string
  partnerId?: string | null
  actorUserId?: string | null
}): Promise<{
  updated: boolean
  previousStatus?: string | null
  nextStatus?: DerivedServiceDeliveryStatus | null
}> {
  const { adminClient, orderId, partnerId, actorUserId } = params
  if (!orderId) return { updated: false }

  let orderQuery = adminClient
    .from("orders")
    .select(
      "id, partner_id, situation, delivery_status, order_items(product_id, service_id, line_type, recurring_plan_id)",
    )
    .eq("id", orderId)

  if (partnerId) {
    orderQuery = orderQuery.eq("partner_id", partnerId)
  }

  const { data: order, error: orderError } = await orderQuery.maybeSingle()
  if (orderError || !order) return { updated: false }

  const situation = String(order.situation || "").trim().toLowerCase()
  if (situation === "cancelled") {
    return { updated: false }
  }

  if (!isServiceOnlyOrderItems(order.order_items)) {
    return { updated: false }
  }

  let apptQuery = adminClient
    .from("appointments")
    .select("status, source")
    .eq("marketplace_order_id", orderId)

  if (order.partner_id) {
    apptQuery = apptQuery.eq("partner_id", order.partner_id)
  }

  const { data: linkedAppointments, error: apptError } = await apptQuery
  if (apptError || !linkedAppointments) return { updated: false }

  const nextStatus = deriveServiceOrderDeliveryStatus(linkedAppointments)
  if (!nextStatus) return { updated: false }

  const currentCanonical = canonicalDeliveryStatus(order.delivery_status)
  if (currentCanonical === nextStatus && order.delivery_status) {
    return {
      updated: false,
      previousStatus: order.delivery_status,
      nextStatus,
    }
  }

  const nowIso = new Date().toISOString()
  let updateQuery = adminClient
    .from("orders")
    .update({
      delivery_status: nextStatus,
      updated_at: nowIso,
    })
    .eq("id", orderId)

  if (order.partner_id) {
    updateQuery = updateQuery.eq("partner_id", order.partner_id)
  }

  const { error: updateError } = await updateQuery
  if (updateError) {
    console.error("[syncServiceOrderDeliveryStatusFromAppointments] update error:", {
      orderId,
      partnerId: order.partner_id,
      nextStatus,
      error: updateError.message,
    })
    return { updated: false }
  }

  if (order.partner_id && currentCanonical !== nextStatus) {
    const labelMap: Record<DerivedServiceDeliveryStatus, string> = {
      not_sent: "Aguardando início",
      preparing: "Em andamento",
      delivered: "Concluído",
    }

    try {
      await logAuditEvent({
        partnerId: order.partner_id,
        actorUserId: actorUserId ?? null,
        entityType: "order",
        entityId: orderId,
        actionType: "delivery_status",
        changeLines: [
          `Status do serviço atualizado automaticamente via agendamento: ${labelMap[nextStatus]} (${getDeliveryStatusLabel(nextStatus)}).`,
        ],
        metadata: {
          statusScope: "delivery",
          oldStatus: order.delivery_status || "not_sent",
          newStatus: nextStatus,
          source: "appointment_sync",
        },
      })
    } catch (auditErr) {
      console.error(
        "[syncServiceOrderDeliveryStatusFromAppointments] audit error:",
        auditErr,
      )
    }
  }

  return {
    updated: true,
    previousStatus: order.delivery_status,
    nextStatus,
  }
}
