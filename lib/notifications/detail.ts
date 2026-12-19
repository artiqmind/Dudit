/**
 * Detalhes de notificação: quais notificações não têm uma tela de destino real
 * e devem abrir um modal com o conteúdo completo.
 *
 * Regra: só entra aqui o que hoje cai em "/" (ou numa página genérica de
 * configurações que não mostra o motivo/protocolo). Notificações que já têm
 * destino útil (pedido, orçamento, produto, assinatura, etc.) continuam sendo
 * links normais.
 */

export type NotificationDetailKind =
  | "report"
  | "showcase"
  | "risk"
  | "enforcement"
  | "service_order"
  | "appeal"

export type NotificationDetailTone = "green" | "red" | "orange" | "gray" | "blue" | "purple" | "cyan"

export interface NotificationDetailFact {
  label: string
  value: string
}

export interface NotificationDetailEntity {
  /** Ex.: product, service, store, review, return_request... */
  type: string
  /** Rótulo legível do tipo: "Produto", "Loja", ... */
  label: string
  name: string | null
  image: string | null
}

export interface NotificationDetailAppeal {
  caseId: string
  entityId: string
  entityName: string
  entityType: "store" | "partner" | "erp" | "user"
  reason: string | null
}

export interface NotificationDetail {
  kind: NotificationDetailKind
  title: string
  message: string
  createdAt: string
  statusLabel: string | null
  statusTone: NotificationDetailTone
  protocol: string | null
  reason: string | null
  details: string | null
  resolution: string | null
  resolvedAt: string | null
  entity: NotificationDetailEntity | null
  facts: NotificationDetailFact[]
  cta: { label: string; href: string } | null
  appeal: NotificationDetailAppeal | null
}

export const NOTIFICATION_DETAIL_KIND_LABELS: Record<NotificationDetailKind, string> = {
  report: "Detalhes da denúncia",
  showcase: "Vitrine",
  risk: "Score de risco",
  enforcement: "Moderação da conta",
  service_order: "Ordem de serviço",
  appeal: "Recurso",
}

interface DetailSource {
  type: string
  entity_type: string | null
  entity_id?: string | null
  data?: Record<string, unknown> | null
}

/** URL gravada na criação (data.href) ou o fallback data.url. */
export function getPersistedNotificationUrl(notification: DetailSource): string | null {
  const data = notification.data ?? {}
  const href = typeof data.href === "string" ? data.href : null
  if (href && href.startsWith("/")) return href
  const url = typeof data.url === "string" ? data.url : null
  if (url && url.startsWith("/")) return url
  return null
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null
}

/**
 * Retorna o tipo de modal de detalhes ou null quando a notificação deve
 * continuar navegando para o destino normal.
 */
export function getNotificationDetailKind(notification: DetailSource): NotificationDetailKind | null {
  const data = notification.data ?? {}
  const type = String(notification.type)

  // Ordens de serviço: entity_type não mapeado em navigation.ts -> cai em "/".
  if (type === "service_order_assigned" || type === "service_order_status_changed") return "service_order"
  if (notification.entity_type === "service_order") return "service_order"

  // "Recurso Registrado" (enforcement-appeal) é inserido sem data/entidade.
  if (type === "warning") return "appeal"

  // Resultado de denúncia (autor e loja denunciada).
  if (str(data.report_id)) return "report"

  // Ajuste de score de risco (loja, parceiro ou usuário).
  if (typeof data.old_score === "number" || typeof data.new_score === "number") return "risk"

  const url = getPersistedNotificationUrl(notification)
  const caseId = str(data.case_id)

  // Vitrine (ativação/desativação): sempre aponta para as configurações. A
  // reativação não gera protocolo, então o destino é o marcador.
  if (url?.startsWith("/erp/configuracoes")) return "showcase"

  // Suspensão/ban/ERP sempre carregam protocolo (exceto reativações).
  if (caseId) return "enforcement"

  // Reativação de acesso ao ERP / organização / loja.
  if (url === "/select-erp") return "enforcement"

  // Reativação de conta de usuário (sem protocolo e com destino "/").
  if (data.event === "account_reactivated") return "enforcement"

  return null
}

export function isNotificationDetailNotification(notification: DetailSource): boolean {
  return getNotificationDetailKind(notification) !== null
}

const ENTITY_TYPE_LABELS: Record<string, string> = {
  product: "Produto",
  service: "Serviço",
  partner: "Loja",
  store: "Loja",
  review: "Avaliação",
  return_request: "Devolução",
  order: "Pedido",
  recurring_plan: "Assinatura",
  community_video: "Vídeo da comunidade",
  user: "Conta",
}

export function getEntityTypeLabel(type: string | null | undefined): string {
  if (!type) return "Item"
  return ENTITY_TYPE_LABELS[type] || "Item"
}
