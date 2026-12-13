import React from "react"
import { TruckIcon } from "@/lib/icons"

export type PaymentStatusValue =
  | "paid"
  | "partially_paid"
  | "pending"
  | "unpaid"
  | "cancelled"
  | "in_process"
  | "shipped"
  | "delivered"
  | "awaiting_pickup_payment"

export type DeliveryStatusValue =
  | "pending"
  | "not_sent"
  | "preparing"
  | "sent"
  | "delivered"
  | "pickup_available"
  | "delivery_failed"
  | "cancelled"

type BadgeVariant = "green" | "red" | "orange" | "blue" | "cyan" | "purple" | "gray"

export function getDeliveryStatusIcon(_status?: string | null): React.ReactElement<{ className?: string }> {
  const IconComp: React.ElementType = TruckIcon
  return React.createElement(IconComp, { size: 12 })
}

const PAYMENT_STATUS_META: Record<string, { label: string; variant: BadgeVariant }> = {
  paid: { label: "Pago", variant: "green" },
  pago: { label: "Pago", variant: "green" },
  approved: { label: "Aprovado", variant: "green" },
  aprovado: { label: "Aprovado", variant: "green" },
  concluido: { label: "Pago", variant: "green" },
  concluído: { label: "Pago", variant: "green" },
  partially_paid: { label: "Parcialmente Pago", variant: "orange" },
  parcialmente_pago: { label: "Parcialmente Pago", variant: "orange" },
  pending: { label: "Pendente", variant: "gray" },
  pendente: { label: "Pendente", variant: "gray" },
  unpaid: { label: "Pendente", variant: "gray" },
  cancelled: { label: "Cancelado", variant: "red" },
  cancelado: { label: "Cancelado", variant: "red" },
  in_process: { label: "Em análise", variant: "orange" },
  em_analise: { label: "Em análise", variant: "orange" },
  authorized: { label: "Autorizado", variant: "blue" },
  refunded: { label: "Reembolsado", variant: "red" },
  reembolsado: { label: "Reembolsado", variant: "red" },
  rejected: { label: "Recusado", variant: "red" },
  chargeback: { label: "Estornado", variant: "red" },
  shipped: { label: "Enviado", variant: "blue" },
  delivered: { label: "Entregue", variant: "green" },
  awaiting_pickup_payment: { label: "Aguardando pagamento na retirada", variant: "orange" },
}

const DELIVERY_STATUS_META: Record<string, { label: string; variant: BadgeVariant }> = {
  // Basic delivery (canonical set)
  pending: { label: "Não enviado", variant: "gray" },
  preparing: { label: "Em preparação", variant: "orange" },
  sent: { label: "Enviado", variant: "blue" },
  partially_delivered: { label: "Parcialmente entregue", variant: "cyan" },
  delivered: { label: "Entregue", variant: "green" },
  cancelled: { label: "Cancelada", variant: "red" },

  // Backward compatibility / synonyms
  not_sent: { label: "Não enviado", variant: "gray" },
  nao_enviado: { label: "Não enviado", variant: "gray" },
  pickup_available: { label: "Pronto para retirada", variant: "cyan" },
  delivery_failed: { label: "Falha na entrega", variant: "red" },
  em_preparacao: { label: "Em preparação", variant: "orange" },
  entregue: { label: "Entregue", variant: "green" },
  cancelada: { label: "Cancelada", variant: "red" },
  cancelado: { label: "Cancelada", variant: "red" },

  // Dudit Delivery Driver / Logistics aliases (so they NEVER show raw English strings)
  available: { label: "Em preparação", variant: "orange" },
  requested: { label: "Em preparação", variant: "orange" },
  assigned: { label: "Em preparação", variant: "orange" },
  accepted: { label: "A caminho da retirada", variant: "blue" },
  picked_up: { label: "Retirado na loja", variant: "blue" },
  in_transit: { label: "Em trânsito", variant: "blue" },
  out_for_delivery: { label: "Em rota de entrega", variant: "blue" },
}

export function getPaymentStatusMeta(status?: string | null) {
  if (!status) return { label: "Não informado", variant: "gray" as const }
  const key = String(status).toLowerCase().trim()
  return PAYMENT_STATUS_META[key] || { label: status, variant: "gray" as const }
}

export function getDeliveryStatusMeta(status?: string | null) {
  if (!status) return { label: "Não informado", variant: "gray" as const }
  const key = String(status).toLowerCase().trim()
  return DELIVERY_STATUS_META[key] || { label: status, variant: "gray" as const }
}

export function getPaymentStatusLabel(status?: string | null) {
  return getPaymentStatusMeta(status).label
}

export function getDeliveryStatusLabel(status?: string | null) {
  return getDeliveryStatusMeta(status).label
}

const SALES_CHANNEL_LABELS: Record<string, string> = {
  booking: "Agendamento online",
  agendamento: "Agendamento",
  manual: "Agendamento manual",
  online_storefront: "Loja online",
  "loja online": "Loja online",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  presencial: "Presencial",
}

export function getSalesChannelLabel(channel?: string | null) {
  if (!channel) return "Não informado"
  const key = channel.trim().toLowerCase()
  return SALES_CHANNEL_LABELS[key] || channel
}

export function getFulfillmentModeLabel(mode?: string | null) {
  switch (mode) {
    case "delivery":
      return "Entrega"
    case "pickup":
      return "Retirada"
    case "on_site":
      return "No estabelecimento"
    case "customer_location":
      return "No endereço do cliente"
    default:
      return mode ? mode.replace(/_/g, " ") : "Não informado"
  }
}

const DELIVERY_LABELS: Record<string, string> = {
  not_sent: "Não enviado",
  pending: "Não enviado",
  preparing: "Em preparação",
  sent: "Enviado",
  delivered: "Entregue",
  pickup_available: "Pronto para entrega",
  delivery_failed: "Falha na entrega",
  cancelled: "Cancelada",
}

const PICKUP_LABELS: Record<string, string> = {
  not_sent: "Não preparado",
  pending: "Pendente",
  preparing: "Em preparação",
  sent: "Pronto para retirada",
  delivered: "Retirado",
  pickup_available: "Pronto para retirada",
  delivery_failed: "Não retirado",
  cancelled: "Cancelada",
}

export function getDeliveryStatusLabelForType(status?: string | null, deliveryType?: string | null) {
  if (!status) return "Não informado"
  const map = deliveryType === "pickup" ? PICKUP_LABELS : DELIVERY_LABELS
  return map[status] || status
}

export const DELIVERY_STATUS_OPTIONS = [
  { value: "not_sent", label: "Não enviado" },
  { value: "preparing", label: "Em preparação" },
  { value: "pickup_available", label: "Pronto para entrega" },
  { value: "sent", label: "Enviado" },
  { value: "delivered", label: "Entregue" },
  { value: "delivery_failed", label: "Falha na entrega" },
  { value: "cancelled", label: "Cancelada" },
]

export const PICKUP_STATUS_OPTIONS = [
  { value: "not_sent", label: "Não preparado" },
  { value: "preparing", label: "Em preparação" },
  { value: "pickup_available", label: "Pronto para retirada" },
  { value: "delivered", label: "Retirado" },
  { value: "delivery_failed", label: "Não retirado" },
  { value: "cancelled", label: "Cancelada" },
]

export const MIXED_STATUS_OPTIONS = [
  { value: "not_sent", label: "Não enviado/Não preparado" },
  { value: "preparing", label: "Em preparação" },
  { value: "sent", label: "Enviado/Pronto para retirada" },
  { value: "delivered", label: "Entregue/Retirado" },
  { value: "delivery_failed", label: "Falha na entrega/Não retirado" },
  { value: "cancelled", label: "Cancelada" },
]

/**
 * Com um entregador Dudit (plataforma) atribuído, o acompanhamento da entrega
 * acontece no módulo de entregas. No ERP o pedido só pode ficar em preparação
 * ou enviado.
 */
export const PLATFORM_DRIVER_STATUS_OPTIONS = [
  { value: "preparing", label: "Em preparação" },
  { value: "sent", label: "Enviado" },
]

export function isPlatformDriverStatus(status?: string | null): boolean {
  const key = String(status || "").toLowerCase().trim()
  return PLATFORM_DRIVER_STATUS_OPTIONS.some((option) => option.value === key)
}

/**
 * Canonical delivery status used for filtering/grouping.
 * Maps legacy "pending" and empty values to "not_sent".
 */
export function canonicalDeliveryStatus(status?: string | null): string {
  const value = String(status || "").trim() || "not_sent"
  return value === "pending" ? "not_sent" : value
}

export type OrderStageTone = "green" | "orange" | "blue" | "red" | "gray"

export type OrderStageInfo = { label: string; tone: OrderStageTone }

type OrderStageItem = {
  service_id?: string | null
  product_id?: string | null
  line_type?: string | null
  recurring_plan_id?: string | null
}

type OrderStageInput = {
  situation?: string | null
  delivery_status?: string | null
  delivery_type?: string | null
  order_items?: OrderStageItem[] | null
}

const STAGE_TONE_CLASS: Record<OrderStageTone, string> = {
  green: "text-brand-green",
  orange: "text-brand-orange",
  blue: "text-brand-blue",
  red: "text-brand-red",
  gray: "text-gray-500 dark:text-dark-body",
}

export function getOrderStageTextColorClass(tone: OrderStageTone): string {
  return STAGE_TONE_CLASS[tone] || STAGE_TONE_CLASS.gray
}

/**
 * Etapa atual do pedido no fluxo canônico (compartilhado entre ERP e
 * "Meus Pedidos"). Retorna null quando a situação não é de pedido pago — nesses
 * casos o chamador mantém o rótulo de pagamento padrão.
 *
 * Fluxos:
 *  - Serviços: Pago → Em andamento → Concluído
 *  - Produtos (retirada): Pago → Em andamento → Pronto para retirada → Retirado
 *  - Produtos (entrega): Pago → Em andamento → Enviado → Pedido entregue
 *  - Produtos + serviços: Pago → Em progresso → Finalizado → Concluído
 */
export function getOrderStageInfo(order: OrderStageInput): OrderStageInfo | null {
  const situation = String(order.situation || "").toLowerCase().trim()
  if (situation !== "paid") return null

  const items = Array.isArray(order.order_items) ? order.order_items : []
  if (items.length === 0) return null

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
  if (!hasServices && !hasProducts) return null

  const status = canonicalDeliveryStatus(order.delivery_status)
  const isPickup = String(order.delivery_type || "").toLowerCase() === "pickup"
  const isPreparing = ["preparing", "sent", "delivered", "pickup_available", "delivery_failed"].includes(status)
  const isSent = ["sent", "delivered", "pickup_available", "delivery_failed"].includes(status)
  const isDelivered = status === "delivered"

  if (hasServices && hasProducts) {
    if (isDelivered) return { label: "Concluído", tone: "green" }
    if (isSent) return { label: "Finalizado", tone: "blue" }
    if (isPreparing) return { label: "Em andamento", tone: "orange" }
    return { label: "Pago", tone: "green" }
  }

  if (hasServices) {
    if (isDelivered) return { label: "Concluído", tone: "green" }
    if (isPreparing) return { label: "Em andamento", tone: "orange" }
    return { label: "Pago", tone: "green" }
  }

  // Produtos apenas
  if (isPickup) {
    if (isDelivered) return { label: "Retirado", tone: "green" }
    if (status === "pickup_available" || isSent) return { label: "Pronto para retirada", tone: "blue" }
    if (isPreparing) return { label: "Em andamento", tone: "orange" }
    return { label: "Pago", tone: "green" }
  }

  if (isDelivered) return { label: "Pedido entregue", tone: "green" }
  if (status === "pickup_available") return { label: "Pronto para entrega", tone: "blue" }
  if (isSent) return { label: "Enviado", tone: "blue" }
  if (isPreparing) return { label: "Em andamento", tone: "orange" }
  return { label: "Pago", tone: "green" }
}

export const DELIVERY_STATUS_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: "not_sent", label: "Não enviado" },
  { value: "preparing", label: "Em preparação" },
  { value: "sent", label: "Enviado" },
  { value: "pickup_available", label: "Pronto para retirada" },
  { value: "delivered", label: "Entregue" },
  { value: "delivery_failed", label: "Falha na entrega" },
  { value: "cancelled", label: "Cancelada" },
]
