import { NOTIFICATION_TYPES, type NotificationAudience, type NotificationType } from "./types"

export type NotificationPreferenceKey = NotificationType | `seller:${NotificationType}`
export type NotificationPreferenceChannel = "push" | "whatsapp"
export type NotificationCategoryAudience = "customer" | "seller" | "driver"

export interface NotificationPreference {
  id: string
  user_id: string
  type: NotificationPreferenceKey
  enabled: boolean
  push_enabled: boolean
  whatsapp_enabled: boolean
  created_at: string
  updated_at: string
}

export interface NotificationPreferenceInput {
  type: NotificationPreferenceKey
  enabled: boolean
  push_enabled: boolean
  whatsapp_enabled: boolean
}

export interface NotificationCategory {
  key: NotificationCategoryKey
  audience: NotificationCategoryAudience
  label: string
  description: string
  types: NotificationType[]
  channels: NotificationPreferenceChannel[]
}

export type NotificationCategoryKey =
  | "orders"
  | "appointments"
  | "reminders"
  | "platform"
  | "seller_operations"
  | "seller_management"
  | "driver_deliveries"

/**
 * Tipos que só existem para o time da loja (nunca para cliente comprador).
 * Usados para fallback retroativo com registros antigos salvos sem prefixo `seller:`.
 */
export const SELLER_ONLY_NOTIFICATION_TYPES: ReadonlySet<NotificationType> = new Set<NotificationType>([
  "low_stock",
  "replenishment_suggested",
  "revenue_limit_alert",
  "subscription_price_change_expired",
  "qr_boost_unlocked",
])

export function getPreferenceStorageKey(
  type: NotificationType,
  audience: NotificationAudience | NotificationCategoryAudience = "customer",
): NotificationPreferenceKey {
  return audience === "seller" ? `seller:${type}` : type
}

const VALID_BASE_TYPES = new Set<string>(NOTIFICATION_TYPES)

export function isValidNotificationPreferenceKey(value: string): value is NotificationPreferenceKey {
  if (VALID_BASE_TYPES.has(value)) return true
  if (value.startsWith("seller:")) {
    return VALID_BASE_TYPES.has(value.slice("seller:".length))
  }
  return false
}

export const NOTIFICATION_CATEGORIES: Record<NotificationCategoryKey, NotificationCategory> = {
  orders: {
    key: "orders",
    audience: "customer",
    label: "Pedidos e entregas",
    description: "Novo pedido, pagamento aprovado, envio, entrega, cancelamentos, reembolsos e assinaturas",
    types: [
      "order_created",
      "order_paid",
      "order_shipped",
      "order_delivered",
      "order_cancelled",
      "order_refunded",
      "subscription_created",
      "subscription_renewed",
      "subscription_price_change",
    ],
    channels: ["push", "whatsapp"],
  },
  appointments: {
    key: "appointments",
    audience: "customer",
    label: "Agendamentos",
    description: "Confirmações, lembretes de horário, remarcações e cancelamentos",
    types: [
      "appointment_created",
      "appointment_confirmed",
      "appointment_reminder",
      "appointment_rescheduled",
      "appointment_cancelled",
    ],
    channels: ["push", "whatsapp"],
  },
  reminders: {
    key: "reminders",
    audience: "customer",
    label: "Lembretes e benefícios",
    description: "Sacola abandonada, retorno de serviços, cashback recebido e créditos prestes a vencer",
    types: [
      "cart_abandoned",
      "service_return_reminder",
      "cashback_earned",
      "store_credit_expiring",
    ],
    channels: ["push", "whatsapp"],
  },
  platform: {
    key: "platform",
    audience: "customer",
    label: "Mensagens e avisos",
    description: "Novas mensagens, orçamentos e comunicados importantes da plataforma",
    types: [
      "message_received",
      "admin_announcement",
    ],
    channels: ["push"],
  },
  seller_operations: {
    key: "seller_operations",
    audience: "seller",
    label: "Vendas e agenda da loja",
    description: "Novos pedidos, pagamentos, cancelamentos e movimentações na agenda",
    types: [
      "order_created",
      "order_paid",
      "order_cancelled",
      "appointment_created",
      "appointment_cancelled",
      "appointment_rescheduled",
    ],
    channels: ["push"],
  },
  seller_management: {
    key: "seller_management",
    audience: "seller",
    label: "Estoque e gestão da loja",
    description: "Estoque baixo, sugestões de reposição, alertas fiscais e destaques da loja",
    types: [
      "low_stock",
      "replenishment_suggested",
      "revenue_limit_alert",
      "subscription_price_change_expired",
      "qr_boost_unlocked",
    ],
    channels: ["push"],
  },
  driver_deliveries: {
    key: "driver_deliveries",
    audience: "driver",
    label: "Entregas disponíveis",
    description: "Alertas de novas ofertas de entrega na sua região",
    types: [
      "delivery_available",
    ],
    channels: ["push"],
  },
}

export const CATEGORY_LABELS: Record<NotificationCategoryKey, string> = {
  orders: NOTIFICATION_CATEGORIES.orders.label,
  appointments: NOTIFICATION_CATEGORIES.appointments.label,
  reminders: NOTIFICATION_CATEGORIES.reminders.label,
  platform: NOTIFICATION_CATEGORIES.platform.label,
  seller_operations: NOTIFICATION_CATEGORIES.seller_operations.label,
  seller_management: NOTIFICATION_CATEGORIES.seller_management.label,
  driver_deliveries: NOTIFICATION_CATEGORIES.driver_deliveries.label,
}

export const CATEGORY_DESCRIPTIONS: Record<NotificationCategoryKey, string> = {
  orders: NOTIFICATION_CATEGORIES.orders.description,
  appointments: NOTIFICATION_CATEGORIES.appointments.description,
  reminders: NOTIFICATION_CATEGORIES.reminders.description,
  platform: NOTIFICATION_CATEGORIES.platform.description,
  seller_operations: NOTIFICATION_CATEGORIES.seller_operations.description,
  seller_management: NOTIFICATION_CATEGORIES.seller_management.description,
  driver_deliveries: NOTIFICATION_CATEGORIES.driver_deliveries.description,
}

export const NOTIFICATION_LABELS: Record<NotificationType, string> = {
  order_created: "Novo pedido",
  order_paid: "Pagamento aprovado",
  order_shipped: "Pedido enviado",
  order_delivered: "Pedido entregue",
  order_cancelled: "Pedido cancelado",
  order_refunded: "Reembolso realizado",
  appointment_created: "Novo agendamento",
  appointment_confirmed: "Agendamento confirmado",
  appointment_reminder: "Lembrete de agendamento",
  appointment_cancelled: "Agendamento cancelado",
  appointment_rescheduled: "Agendamento remarcado",
  subscription_created: "Nova assinatura",
  subscription_renewed: "Assinatura renovada",
  subscription_price_change: "Mudança na assinatura",
  subscription_price_change_expired: "Mudança na assinatura (prazo vencido)",
  message_received: "Nova mensagem",
  admin_announcement: "Comunicados",
  low_stock: "Estoque baixo",
  replenishment_suggested: "Sugestões de reposição",
  service_return_reminder: "Lembrete de retorno",
  cart_abandoned: "Lembretes da sacola",
  revenue_limit_alert: "Limite de faturamento",
  delivery_available: "Novas entregas disponíveis",
  cashback_earned: "Cashback recebido",
  store_credit_expiring: "Crédito prestes a vencer",
  qr_boost_unlocked: "Destaque por QR Code desbloqueado",
}
