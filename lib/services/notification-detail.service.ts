import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import { getReasonLabel } from "@/lib/admin/report-reasons"
import {
  getEntityTypeLabel,
  getNotificationDetailKind,
  getPersistedNotificationUrl,
  type NotificationDetail,
  type NotificationDetailAppeal,
  type NotificationDetailEntity,
  type NotificationDetailFact,
  type NotificationDetailTone,
} from "@/lib/notifications/detail"
import type { NotificationRecord } from "@/lib/notifications/types"
import { SERVICE_ORDER_STATUS_META, isServiceOrderStatus } from "@/lib/types/service-order"
import { formatCurrency } from "@/lib/utils/formatters"
import { formatDate, formatDateTime } from "@/lib/date"

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function firstImage(images: unknown): string | null {
  if (typeof images === "string" && images.trim()) {
    return images.trim()
  }
  if (Array.isArray(images) && images.length > 0) {
    const first = images[0]
    if (typeof first === "string" && first.trim()) return first.trim()
    if (first && typeof first === "object" && typeof (first as { url?: unknown }).url === "string") {
      return (first as { url: string }).url
    }
  }
  return null
}

const TARGET_PARTNER_TABLES: Record<string, string> = {
  product: "products",
  service: "services",
  review: "reviews",
  return_request: "return_requests",
  order: "orders",
  recurring_plan: "recurring_plans",
  community_video: "community_videos",
}

async function resolveTargetPartnerId(
  admin: any,
  targetType: string,
  targetId: string,
): Promise<string | null> {
  try {
    if (targetType === "partner" || targetType === "store") {
      const { data: store } = await admin
        .from("stores")
        .select("partner_id")
        .or(`id.eq.${targetId},partner_id.eq.${targetId}`)
        .maybeSingle()
      if (store?.partner_id) return store.partner_id

      const { data: partner } = await admin
        .from("partners")
        .select("id")
        .eq("id", targetId)
        .maybeSingle()
      return partner?.id ?? null
    }

    const table = TARGET_PARTNER_TABLES[targetType]
    if (!table) return null

    const { data } = await admin.from(table).select("partner_id").eq("id", targetId).maybeSingle()
    return data?.partner_id ?? null
  } catch {
    return null
  }
}

async function canAccessPartner(admin: any, userId: string, partnerId: string | null): Promise<boolean> {
  if (!partnerId) return false

  const [{ data: owned }, { data: member }] = await Promise.all([
    admin.from("partners").select("id").eq("id", partnerId).eq("user_id", userId).maybeSingle(),
    admin.from("partner_users").select("id").eq("partner_id", partnerId).eq("user_id", userId).maybeSingle(),
  ])

  return Boolean(owned || member)
}

async function isPartnerOwner(admin: any, userId: string, partnerId: string | null): Promise<boolean> {
  if (!partnerId) return false
  const { data } = await admin
    .from("partners")
    .select("id")
    .eq("id", partnerId)
    .eq("user_id", userId)
    .maybeSingle()
  return Boolean(data)
}

async function resolveTargetEntity(
  admin: any,
  targetType: string,
  targetId: string,
): Promise<NotificationDetailEntity | null> {
  const label = getEntityTypeLabel(targetType)

  try {
    if (targetType === "product") {
      const { data } = await admin.from("products").select("name, images").eq("id", targetId).maybeSingle()
      if (data) return { type: targetType, label, name: data.name ?? null, image: firstImage(data.images) }
    }

    if (targetType === "service") {
      const { data } = await admin.from("services").select("name, images").eq("id", targetId).maybeSingle()
      if (data) return { type: targetType, label, name: data.name ?? null, image: firstImage(data.images) }
    }

    if (targetType === "recurring_plan") {
      const { data } = await admin.from("recurring_plans").select("name").eq("id", targetId).maybeSingle()
      if (data) return { type: targetType, label, name: data.name ?? null, image: null }
    }

    if (targetType === "partner" || targetType === "store") {
      const { data: store } = await admin
        .from("stores")
        .select("name")
        .or(`id.eq.${targetId},partner_id.eq.${targetId}`)
        .maybeSingle()
      if (store?.name) {
        return { type: targetType, label, name: store.name, image: null }
      }

      const { data: partner } = await admin
        .from("partners")
        .select("store_name, store_image_url")
        .eq("id", targetId)
        .maybeSingle()
      if (partner?.store_name) {
        return { type: targetType, label, name: partner.store_name, image: partner.store_image_url ?? null }
      }
    }
  } catch (err) {
    console.error("[notification-detail] target lookup failed", err instanceof Error ? err.message : err)
  }

  return { type: targetType, label, name: null, image: null }
}

function enforcementStatus(title: string): { label: string; tone: NotificationDetailTone } {
  const normalized = title.toLowerCase()
  if (normalized.includes("desativad")) return { label: "Desativado", tone: "red" }
  if (normalized.includes("suspens")) return { label: "Suspenso", tone: "red" }
  if (normalized.includes("reativad") || normalized.includes("restabelecid")) {
    return { label: "Reativado", tone: "green" }
  }
  return { label: "Registrado", tone: "gray" }
}

function showcaseStatus(title: string): { label: string; tone: NotificationDetailTone } {
  const normalized = title.toLowerCase()
  if (normalized.includes("desativad")) return { label: "Desativada", tone: "red" }
  if (normalized.includes("pausad")) return { label: "Pausada", tone: "orange" }
  if (normalized.includes("reativad")) return { label: "No ar", tone: "green" }
  return { label: "Atualizada", tone: "gray" }
}

function reportStatus(
  status: string | null,
  isReporter: boolean,
): { label: string; tone: NotificationDetailTone } {
  if (status === "validated") {
    return isReporter
      ? { label: "Denúncia validada", tone: "green" }
      : { label: "Denúncia procedente", tone: "red" }
  }
  if (status === "dismissed") return { label: "Denúncia descartada", tone: "gray" }
  if (status === "spam") return { label: "Marcada como spam", tone: "orange" }
  return { label: "Em análise", tone: "blue" }
}

function buildBase(notification: NotificationRecord) {
  return {
    title: notification.title,
    message: notification.message,
    createdAt: notification.created_at,
    protocol: null as string | null,
    reason: null as string | null,
    details: null as string | null,
    resolution: null as string | null,
    resolvedAt: null as string | null,
    entity: null as NotificationDetailEntity | null,
    facts: [] as NotificationDetailFact[],
    cta: null as { label: string; href: string } | null,
    appeal: null as NotificationDetailAppeal | null,
  }
}

async function buildReportDetail(
  admin: any,
  userId: string,
  notification: NotificationRecord,
): Promise<NotificationDetail | null> {
  const data = notification.data ?? {}
  const reportId = asString(data.report_id)
  if (!reportId) return null

  const { data: report } = await admin
    .from("reports")
    .select(
      "id, target_type, target_id, reason, reason_code, description, status, resolution_reason, resolved_at, reporter_user_id",
    )
    .eq("id", reportId)
    .maybeSingle()

  if (!report) return null

  const targetType = String(report.target_type || data.target_type || "")
  const targetId = String(report.target_id || data.target_id || "")

  const isReporter = report.reporter_user_id === userId
  const partnerId =
    asString(data.partner_id) || (targetId ? await resolveTargetPartnerId(admin, targetType, targetId) : null)
  const isOwnerSide = !isReporter && (await canAccessPartner(admin, userId, partnerId))

  // Só o autor da denúncia ou a loja denunciada podem ver os detalhes.
  if (!isReporter && !isOwnerSide) return null

  const entity = targetId ? await resolveTargetEntity(admin, targetType, targetId) : null

  const status = reportStatus(asString(report.status), isReporter)
  const facts: NotificationDetailFact[] = []

  const pointsApplied = asNumber(data.points_applied)
  if (pointsApplied !== null) {
    facts.push({ label: "Pontos aplicados", value: `+${pointsApplied}` })
  }
  const riskScore = asNumber(data.risk_score)
  if (riskScore !== null) {
    facts.push({ label: "Score de risco atual", value: String(riskScore) })
  }
  if (report.resolved_at) {
    facts.push({ label: "Resolvida em", value: formatDateTime(new Date(report.resolved_at)) })
  }

  return {
    kind: "report",
    ...buildBase(notification),
    statusLabel: status.label,
    statusTone: status.tone,
    reason: getReasonLabel(report.reason_code) || asString(report.reason),
    details: asString(report.description),
    resolution: asString(report.resolution_reason),
    resolvedAt: asString(report.resolved_at),
    entity,
    facts,
  }
}

async function buildShowcaseDetail(
  admin: any,
  userId: string,
  notification: NotificationRecord,
): Promise<NotificationDetail> {
  const data = notification.data ?? {}
  const status = showcaseStatus(notification.title)
  const storeId = asString(data.store_id)
  const partnerId = asString(data.partner_id)
  const caseId = asString(data.case_id)
  const facts: NotificationDetailFact[] = []

  const storeName = asString(data.store_name)
  if (storeName) facts.push({ label: storeId ? "Loja" : "Organização", value: storeName })

  if (storeId) {
    const { data: store } = await admin
      .from("stores")
      .select("name, partner_id, showcase_suspended_until, showcase_suspended_reason")
      .eq("id", storeId)
      .maybeSingle()

    const hasAccess = store?.partner_id
      ? await canAccessPartner(admin, userId, store.partner_id)
      : await canAccessPartner(admin, userId, partnerId)

    if (hasAccess && store?.showcase_suspended_until) {
      facts.push({
        label: "Vitrine suspensa até",
        value: formatDateTime(new Date(store.showcase_suspended_until)),
      })
    }
  } else if (partnerId) {
    const { data: partner } = await admin
      .from("partners")
      .select("showcase_suspended_until")
      .eq("id", partnerId)
      .maybeSingle()

    const hasAccess = await canAccessPartner(admin, userId, partnerId)
    if (hasAccess && partner?.showcase_suspended_until) {
      facts.push({
        label: "Vitrines suspensas até",
        value: formatDateTime(new Date(partner.showcase_suspended_until)),
      })
    }
  }

  if (caseId) facts.push({ label: "Protocolo", value: caseId })

  return {
    kind: "showcase",
    ...buildBase(notification),
    statusLabel: status.label,
    statusTone: status.tone,
    protocol: caseId,
    reason: asString(data.reason) || notification.message,
    facts,
    cta: { label: "Ver minha vitrine", href: "/erp/configuracoes?tab=vitrine" },
  }
}

function buildRiskDetail(notification: NotificationRecord): NotificationDetail {
  const data = notification.data ?? {}
  const oldScore = asNumber(data.old_score)
  const newScore = asNumber(data.new_score)
  const facts: NotificationDetailFact[] = []

  if (oldScore !== null) facts.push({ label: "Score anterior", value: String(oldScore) })
  if (newScore !== null) facts.push({ label: "Score atual", value: String(newScore) })
  if (oldScore !== null && newScore !== null) {
    const delta = newScore - oldScore
    facts.push({ label: "Variação", value: `${delta > 0 ? "+" : ""}${delta} pontos` })
  }

  const storeName = asString(data.store_name)
  if (storeName) facts.push({ label: "Loja", value: storeName })

  const isIncrease = oldScore !== null && newScore !== null && newScore > oldScore

  return {
    kind: "risk",
    ...buildBase(notification),
    statusLabel: isIncrease ? "Score aumentado" : "Score ajustado",
    statusTone: isIncrease ? "red" : "green",
    reason: asString(data.reason) || notification.message,
    facts,
  }
}

async function buildEnforcementAppeal(
  admin: any,
  userId: string,
  notification: NotificationRecord,
): Promise<NotificationDetailAppeal | null> {
  const data = notification.data ?? {}
  const caseId = asString(data.case_id)
  if (!caseId) return null

  const reason = asString(data.reason)
  const url = getPersistedNotificationUrl(notification)
  const storeId = asString(data.store_id)
  const partnerId = asString(data.partner_id)

  if (storeId) {
    const { data: store } = await admin
      .from("stores")
      .select("id, name, partner_id")
      .eq("id", storeId)
      .maybeSingle()
    if (!store) return null
    const owner = await isPartnerOwner(admin, userId, store.partner_id)
    if (!owner) return null
    return {
      caseId,
      entityId: storeId,
      entityName: store.name || asString(data.store_name) || "Loja",
      entityType: "store",
      reason,
    }
  }

  if (partnerId) {
    const owner = await isPartnerOwner(admin, userId, partnerId)
    if (!owner) return null
    const isErp = url === "/select-erp" && notification.title.toLowerCase().includes("erp")
    return {
      caseId,
      entityId: partnerId,
      entityName:
        asString(data.store_name) || asString(data.partner_name) || "Organização",
      entityType: isErp ? "erp" : "partner",
      reason,
    }
  }

  if (notification.entity_id && notification.entity_id === userId) {
    return {
      caseId,
      entityId: userId,
      entityName: "Minha conta",
      entityType: "user",
      reason,
    }
  }

  return null
}

async function buildEnforcementDetail(
  admin: any,
  userId: string,
  notification: NotificationRecord,
): Promise<NotificationDetail> {
  const data = notification.data ?? {}
  const status = enforcementStatus(notification.title)
  const caseId = asString(data.case_id)
  const facts: NotificationDetailFact[] = []

  const storeName = asString(data.store_name)
  if (storeName) facts.push({ label: "Loja", value: storeName })

  const partnerName = asString(data.partner_name)
  if (partnerName) facts.push({ label: "Organização", value: partnerName })

  if (caseId) facts.push({ label: "Protocolo", value: caseId })

  const appeal = await buildEnforcementAppeal(admin, userId, notification)

  return {
    kind: "enforcement",
    ...buildBase(notification),
    statusLabel: status.label,
    statusTone: status.tone,
    protocol: caseId,
    reason: asString(data.reason) || notification.message,
    facts,
    appeal,
  }
}

async function buildServiceOrderDetail(
  admin: any,
  userId: string,
  notification: NotificationRecord,
): Promise<NotificationDetail> {
  const data = notification.data ?? {}
  const orderId = notification.entity_id
  const facts: NotificationDetailFact[] = []
  let statusLabel: string | null = null
  let statusTone: NotificationDetailTone = "blue"
  let entity: NotificationDetailEntity | null = null

  if (orderId) {
    const { data: order } = await admin
      .from("service_orders")
      .select("id, order_number, title, status, total_amount, expected_completion_date, assigned_user_id, partner_id")
      .eq("id", orderId)
      .maybeSingle()

    if (order) {
      const hasAccess =
        order.assigned_user_id === userId || (await canAccessPartner(admin, userId, order.partner_id))
      if (!hasAccess) return buildServiceOrderFallback(notification, data)

      const statusValue: unknown = order.status
      const status = isServiceOrderStatus(statusValue) ? SERVICE_ORDER_STATUS_META[statusValue] : null
      statusLabel = status?.label ?? null
      statusTone = status?.variant ?? "blue"

      entity = {
        type: "service_order",
        label: "Ordem de serviço",
        name: asString(order.title) || notification.message,
        image: null,
      }

      const orderNumber = asString(order.order_number) || asString(data.orderNumber)
      if (orderNumber) facts.push({ label: "Número da OS", value: `#${orderNumber}` })
      if (statusLabel) facts.push({ label: "Status", value: statusLabel })
      if (order.total_amount !== null && order.total_amount !== undefined) {
        facts.push({ label: "Valor", value: formatCurrency(order.total_amount) })
      }
      if (order.expected_completion_date) {
        facts.push({
          label: "Previsão de conclusão",
          value: formatDate(order.expected_completion_date),
        })
      }
    }
  }

  return {
    kind: "service_order",
    ...buildBase(notification),
    statusLabel,
    statusTone,
    entity,
    facts,
    cta: orderId
      ? { label: "Abrir ordem de serviço", href: `/erp/ordens-de-servico?view=${encodeURIComponent(orderId)}` }
      : null,
  }
}

function buildServiceOrderFallback(
  notification: NotificationRecord,
  data: Record<string, unknown>,
): NotificationDetail {
  const facts: NotificationDetailFact[] = []
  const orderNumber = asString(data.orderNumber)
  const rawStatus = asString(data.status)
  const status = isServiceOrderStatus(rawStatus) ? SERVICE_ORDER_STATUS_META[rawStatus] : null

  if (orderNumber) facts.push({ label: "Número da OS", value: `#${orderNumber}` })
  if (status) facts.push({ label: "Status", value: status.label })

  const orderId = notification.entity_id

  return {
    kind: "service_order",
    ...buildBase(notification),
    statusLabel: status?.label ?? null,
    statusTone: status?.variant ?? "blue",
    facts,
    cta: orderId
      ? { label: "Abrir ordem de serviço", href: `/erp/ordens-de-servico?view=${encodeURIComponent(orderId)}` }
      : null,
  }
}

function buildAppealDetail(notification: NotificationRecord): NotificationDetail {
  const data = notification.data ?? {}
  const caseId = asString(data.case_id)
  const facts: NotificationDetailFact[] = []

  if (asString(data.entity_name)) facts.push({ label: "Registro", value: String(data.entity_name) })
  if (caseId) facts.push({ label: "Protocolo", value: caseId })

  return {
    kind: "appeal",
    ...buildBase(notification),
    statusLabel: "Em análise",
    statusTone: "blue",
    protocol: caseId,
    details: notification.message,
    facts,
  }
}

/**
 * Monta o conteúdo do modal de detalhes a partir de uma notificação do próprio
 * usuário. Retorna null quando a notificação não pertence ao usuário, não é de
 * um tipo com modal ou o registro referenciado não pode ser exposto.
 */
export async function buildNotificationDetail(params: {
  userId: string
  notificationId: string
}): Promise<NotificationDetail | null> {
  const admin = getAdminClient()

  const { data: notification, error } = await admin
    .from("notifications")
    .select("*")
    .eq("id", params.notificationId)
    .eq("user_id", params.userId)
    .maybeSingle()

  if (error || !notification) return null

  const record = notification as NotificationRecord
  const kind = getNotificationDetailKind({
    type: record.type,
    entity_type: record.entity_type,
    entity_id: record.entity_id,
    data: record.data,
  })

  if (!kind) return null

  try {
    switch (kind) {
      case "report":
        return await buildReportDetail(admin, params.userId, record)
      case "showcase":
        return await buildShowcaseDetail(admin, params.userId, record)
      case "risk":
        return buildRiskDetail(record)
      case "enforcement":
        return await buildEnforcementDetail(admin, params.userId, record)
      case "service_order":
        return await buildServiceOrderDetail(admin, params.userId, record)
      case "appeal":
        return buildAppealDetail(record)
      default:
        return null
    }
  } catch (err) {
    console.error(
      "[notification-detail] failed to build detail",
      err instanceof Error ? err.message : err,
    )
    return null
  }
}
