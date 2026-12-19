export const RETURN_STATUSES = [
  "PENDING_REVIEW",
  "UNDER_ANALYSIS",
  "APPROVED",
  "REJECTED",
  "WAITING_CUSTOMER",
  "WAITING_ITEM_RETURN",
  "PROCESSING",
  "RESOLVED",
  "EXPIRED",
  "ESCALATED",
] as const

export type ReturnStatus = (typeof RETURN_STATUSES)[number]

export const RETURN_RESOLUTIONS = ["exchange", "refund", "store_credit", "none", "rejected"] as const
export type ReturnResolution = (typeof RETURN_RESOLUTIONS)[number]

export const RETURN_REQUEST_TYPES = ["cancellation", "return", "exchange", "refund", "store_credit"] as const
export type ReturnRequestType = (typeof RETURN_REQUEST_TYPES)[number]

export const REVERSE_LOGISTICS_METHODS = [
  "not_required",
  "in_person",
  "own_pickup",
  "carrier_label",
  "customer_shipping",
] as const
export type ReverseLogisticsMethod = (typeof REVERSE_LOGISTICS_METHODS)[number]

export const REVERSE_LOGISTICS_STATUSES = [
  "not_required",
  "pending",
  "scheduled",
  "in_transit",
  "received",
] as const
export type ReverseLogisticsStatus = (typeof REVERSE_LOGISTICS_STATUSES)[number]

export const PRODUCT_RETURN_REASON_OPTIONS = [
  { value: "not_shipped", label: "Pedido não enviado no prazo" },
  { value: "not_delivered", label: "Não recebi o pedido" },
  { value: "wrong_item", label: "Item errado" },
  { value: "defective", label: "Item com defeito" },
  { value: "damaged", label: "Item danificado" },
  { value: "different_from_description", label: "Diferente da descrição" },
  { value: "missing_parts", label: "Faltam partes" },
  { value: "arrived_late", label: "Chegou atrasado" },
  { value: "changed_mind", label: "Mudou de ideia" },
  { value: "other", label: "Outro" },
] as const

export const SERVICE_RETURN_REASON_OPTIONS = [
  { value: "service_not_performed", label: "Serviço não realizado" },
  { value: "service_incomplete", label: "Serviço incompleto" },
  { value: "service_poor_quality", label: "Serviço abaixo do esperado" },
  { value: "different_from_description", label: "Diferente do combinado" },
  { value: "service_delayed", label: "Atraso no atendimento" },
  { value: "changed_mind", label: "Mudou de ideia" },
  { value: "other", label: "Outro" },
] as const

export const CANCELLATION_RETURN_REASON_OPTIONS = [
  { value: "purchased_by_mistake", label: "Comprei por engano" },
  { value: "better_price", label: "Encontrei preço melhor" },
  { value: "delivery_delay", label: "Atraso na entrega" },
  { value: "changed_mind", label: "Mudou de ideia" },
  { value: "payment_issue", label: "Problema no pagamento" },
  { value: "other", label: "Outro" },
] as const

export const PRODUCT_RETURN_CONDITION_OPTIONS = [
  { value: "opened", label: "Aberto" },
  { value: "sealed", label: "Lacrado" },
  { value: "damaged", label: "Danificado" },
] as const

export const SERVICE_RETURN_CONDITION_OPTIONS = [
  { value: "not_performed", label: "Não realizado" },
  { value: "partially_performed", label: "Parcialmente realizado" },
  { value: "performed_with_issues", label: "Realizado com problemas" },
  { value: "performed", label: "Realizado" },
] as const

export const RETURN_CONDITIONS = [
  "sealed",
  "opened",
  "damaged",
  "not_performed",
  "partially_performed",
  "performed_with_issues",
  "performed",
] as const

export type ReturnCondition = (typeof RETURN_CONDITIONS)[number]

export const RETURN_REASONS = [
  "not_shipped",
  "not_delivered",
  "wrong_item",
  "defective",
  "damaged",
  "different_from_description",
  "missing_parts",
  "arrived_late",
  "service_not_performed",
  "service_incomplete",
  "service_poor_quality",
  "service_delayed",
  "subscription_not_delivered",
  "purchased_by_mistake",
  "better_price",
  "delivery_delay",
  "payment_issue",
  "changed_mind",
  "other",
] as const

export type ReturnReason = (typeof RETURN_REASONS)[number]

export type ReturnReasonCategory =
  | "buyer_remorse"
  | "size_fit"
  | "wrong_item"
  | "defective"
  | "damaged"
  | "not_as_described"
  | "missing_parts"
  | "arrived_late"
  | "not_shipped"
  | "not_delivered"
  | "service_not_performed"
  | "subscription_not_delivered"
  | "other"

export const RETURN_REASON_CATEGORY_MAP: Record<string, ReturnReasonCategory> = {
  not_shipped: "not_shipped",
  not_delivered: "not_delivered",
  service_not_performed: "service_not_performed",
  service_incomplete: "service_not_performed",
  service_poor_quality: "not_as_described",
  service_delayed: "arrived_late",
  subscription_not_delivered: "subscription_not_delivered",
  wrong_item: "wrong_item",
  defective: "defective",
  damaged: "damaged",
  different_from_description: "not_as_described",
  missing_parts: "missing_parts",
  arrived_late: "arrived_late",
  purchased_by_mistake: "buyer_remorse",
  better_price: "buyer_remorse",
  delivery_delay: "arrived_late",
  payment_issue: "other",
  changed_mind: "buyer_remorse",
  other: "other",
}

export function normalizeReturnReason(reason?: string | null): string {
  const raw = String(reason || "").trim().toLowerCase()
  if (!raw) return "other"
  if (raw === "not_shipped" || raw === "pedido não enviado no prazo" || raw === "pedido nao enviado no prazo") return "not_shipped"
  if (raw === "not_delivered" || raw === "não recebi o pedido" || raw === "nao recebi o pedido") return "not_delivered"
  if (raw === "service_not_performed" || raw === "serviço não realizado" || raw === "servico nao realizado") return "service_not_performed"
  if (raw === "service_incomplete" || raw === "serviço incompleto" || raw === "servico incompleto") return "service_incomplete"
  if (raw === "service_poor_quality" || raw === "serviço abaixo do esperado" || raw === "servico abaixo do esperado") return "service_poor_quality"
  if (raw === "service_delayed" || raw === "atraso no atendimento") return "service_delayed"
  if (raw === "subscription_not_delivered" || raw === "assinatura / benefício não entregue") return "subscription_not_delivered"
  if (raw === "wrong_item" || raw === "item errado" || raw === "recebi item errado") return "wrong_item"
  if (raw === "defective" || raw === "item com defeito" || raw === "defeito") return "defective"
  if (raw === "damaged" || raw === "item danificado") return "damaged"
  if (raw === "different_from_description" || raw === "not_as_described" || raw === "diferente da descrição" || raw === "diferente da descricao" || raw === "diferente do combinado") return "different_from_description"
  if (raw === "missing_parts" || raw === "faltam partes") return "missing_parts"
  if (raw === "arrived_late" || raw === "chegou atrasado") return "arrived_late"
  if (raw === "purchased_by_mistake" || raw === "comprei por engano") return "purchased_by_mistake"
  if (raw === "better_price" || raw === "encontrei preço melhor" || raw === "encontrei preco melhor") return "better_price"
  if (raw === "delivery_delay" || raw === "atraso na entrega") return "delivery_delay"
  if (raw === "payment_issue" || raw === "problema no pagamento" || raw === "problema com pagamento") return "payment_issue"
  if (raw === "changed_mind" || raw === "buyer_remorse" || raw === "mudou de ideia" || raw === "mudei de ideia" || raw === "arrependimento") return "changed_mind"
  if (raw === "other" || raw === "outro") return "other"
  return "other"
}

export function getReturnReasonLabel(reason?: string | null): string {
  const normalized = normalizeReturnReason(reason)
  switch (normalized) {
    case "not_shipped": return "Pedido não enviado no prazo"
    case "not_delivered": return "Não recebi o pedido"
    case "service_not_performed": return "Serviço não realizado"
    case "service_incomplete": return "Serviço incompleto"
    case "service_poor_quality": return "Serviço abaixo do esperado"
    case "service_delayed": return "Atraso no atendimento"
    case "subscription_not_delivered": return "Assinatura / benefício não entregue"
    case "wrong_item": return "Item errado"
    case "defective": return "Item com defeito"
    case "damaged": return "Item danificado"
    case "different_from_description": return "Diferente da descrição"
    case "missing_parts": return "Faltam partes"
    case "arrived_late": return "Chegou atrasado"
    case "purchased_by_mistake": return "Comprei por engano"
    case "better_price": return "Encontrei preço melhor"
    case "delivery_delay": return "Atraso na entrega"
    case "payment_issue": return "Problema no pagamento"
    case "changed_mind": return "Mudou de ideia"
    default: return "Outro"
  }
}

export function normalizeReturnCondition(condition?: string | null, isService?: boolean): ReturnCondition {
  const raw = String(condition || "").trim().toLowerCase()
  if (raw === "sealed" || raw === "lacrado") return "sealed"
  if (raw === "damaged" || raw === "danificado") return "damaged"
  if (raw === "opened" || raw === "aberto") return isService ? "not_performed" : "opened"
  if (raw === "not_performed" || raw === "não realizado" || raw === "nao realizado") return "not_performed"
  if (raw === "partially_performed" || raw === "parcialmente realizado") return "partially_performed"
  if (raw === "performed_with_issues" || raw === "realizado com problemas") return "performed_with_issues"
  if (raw === "performed" || raw === "realizado") return "performed"
  return isService ? "not_performed" : "opened"
}

export function getReturnConditionLabel(condition?: string | null, isService?: boolean): string {
  const normalized = normalizeReturnCondition(condition, isService)
  switch (normalized) {
    case "sealed": return "Lacrado"
    case "damaged": return "Danificado"
    case "opened": return "Aberto"
    case "not_performed": return "Não realizado"
    case "partially_performed": return "Parcialmente realizado"
    case "performed_with_issues": return "Realizado com problemas"
    case "performed": return "Realizado"
    default: return isService ? "Não realizado" : "Aberto"
  }
}

export type ReturnEvidenceInput = {
  file_url: string
  file_key?: string | null
  file_name?: string | null
  file_type?: string | null
  file_size?: number | null
  thumbnail_url?: string | null
  metadata?: Record<string, unknown>
}

export type ReturnItemInput = {
  order_item_id: string
  quantity: number
  reason?: string | null
  condition?: ReturnCondition | null
  sku?: string | null
  metadata?: Record<string, unknown>
}

export type ReturnStockReceiptItem = {
  id: string
  returnItemId: string
  quantity: number
  productId?: string | null
  variantId?: string | null
  productName?: string | null
  sku?: string | null
}

export type ReturnStockReceipt = {
  id: string
  returnRequestId: string
  storeId?: string | null
  movementId?: string | null
  stockMode: "in" | "reservation_release" | string
  receivedBy?: string | null
  notes?: string | null
  createdAt: string
  items: ReturnStockReceiptItem[]
}

export type ReturnRequestListItem = {
  id: string
  partnerId: string
  orderId: string
  orderNumber: string
  customerId: string
  customerName: string
  customerEmail?: string
  customerPhone?: string
  customerAddress?: string
  customerAvatarUrl?: string | null
  customerAddresses?: any[]
  orderStatus?: string
  deliveryStatus?: string
  deliveryType?: string
  createdAt: string
  updatedAt: string
  source: "erp" | "marketplace" | "moderation"
  requestType?: ReturnRequestType
  desiredResolution: ReturnResolution
  approvedResolution?: ReturnResolution | null
  reason: string
  status: ReturnStatus
  refundValue: number
  storeCreditValue: number
  evidenceImages: string[]
  observations?: string
  customerMessage?: string
  sellerNotes?: string
  expiresAt?: string | null
  eligibilityStatus?: string | null
  eligibilityDetails?: Record<string, unknown> | null
  policySnapshot?: Record<string, unknown> | null
  slaDueAt?: string | null
  slaStatus?: string | null
  slaExpiredAt?: string | null
  reportedToDuditAt?: string | null
  duditReportId?: string | null
  paymentProvider?: string
  mpPaymentId?: string | null
  orderTotal?: number
  orderPaidAmount?: number
  refundPaymentMethod?: string
  refundType?: "full" | "partial" | "none" | "store_credit" | string | null
  exchangeOrderId?: string | null
  exchangeOrderNumber?: string | null
  exchangeOrderDeliveryStatus?: string | null
  exchangeOrderDeliveryType?: string | null
  exchangeSubstatus?: string | null
  exchangeShortfallAmount?: number
  exchangeSurplusAmount?: number
  exchangeItemsSnapshot?: Array<{
    product_id: string
    variant_id?: string | null
    quantity: number
    unit_price: number
    product_name?: string | null
    sku?: string | null
    image?: string | null
  }> | null
  exchangeBalanceResolution?: "store_credit" | "refund" | null
  reverseLogisticsMethod?: ReverseLogisticsMethod | null
  reverseLogisticsStatus?: ReverseLogisticsStatus | null
  returnFreightPayer?: "customer" | "seller" | "case_by_case" | null
  reverseLogisticsTrackingCode?: string | null
  reverseLogisticsNotes?: string | null
  items: Array<{
    id: string
    orderItemId: string
    productId?: string | null
    serviceId?: string | null
    lineType?: string | null
    variantId?: string | null
    productName: string
    sku?: string | null
    image?: string | null
    price: number
    netItemValue?: number
    quantity: number
    orderedQuantity: number
    stockReturnPlannedQty?: number
    stockReturnReceivedQty?: number
    stockReturnPlannedAt?: string | null
    stockReturnLastReceivedAt?: string | null
    reason?: string | null
    condition?: string | null
  }>
  stockReceipts?: ReturnStockReceipt[]
}

export function getReturnStatusLabel(status: string) {
  switch (status) {
    case "PENDING_REVIEW": return "Pendente"
    case "UNDER_ANALYSIS": return "Em análise"
    case "APPROVED": return "Aprovada"
    case "REJECTED": return "Recusada"
    case "WAITING_CUSTOMER": return "Aguardando cliente"
    case "WAITING_ITEM_RETURN": return "Aguardando cliente"
    case "PROCESSING": return "Aprovada"
    case "RESOLVED": return "Concluida"
    case "EXPIRED": return "Concluida"
    case "ESCALATED": return "Em análise"
    default: return status || "Pendente"
  }
}

export function getReturnResolutionLabel(resolution: string) {
  switch (resolution) {
    case "exchange": return "Troca"
    case "refund": return "Reembolso"
    case "store_credit": return "Vale-compra"
    case "none": return "Sem resolução"
    case "rejected": return "Recusado"
    default: return resolution || "-"
  }
}

export function getReverseLogisticsMethodLabel(method?: string | null): string {
  switch (method) {
    case "not_required": return "Não precisa devolver"
    case "in_person": return "Devolução presencial na loja"
    case "own_pickup": return "Coleta própria / motoboy"
    case "carrier_label": return "Transportadora / Correios (Etiqueta)"
    case "customer_shipping": return "Envio por conta do cliente"
    default: return "Não definido"
  }
}

export function getReverseLogisticsStatusLabel(status?: string | null): string {
  switch (status) {
    case "not_required": return "Não aplicável"
    case "pending": return "Aguardando devolução"
    case "scheduled": return "Coleta / entrega agendada"
    case "in_transit": return "Em trânsito"
    case "received": return "Recebido na loja"
    default: return "Não definido"
  }
}

export function getReverseLogisticsCustomerDescription(method?: string | null): string | null {
  switch (method) {
    case "not_required":
      return "Não é necessário devolver o produto fisicamente."
    case "in_person":
      return "Leve o produto diretamente até a loja para concluir a devolução."
    case "own_pickup":
      return "A loja enviará um motoboy/coleta própria para retirar o produto no seu endereço."
    case "carrier_label":
      return "A devolução será feita via transportadora/Correios com etiqueta fornecida pela loja."
    case "customer_shipping":
      return "Envie o produto pelos Correios ou transportadora de sua preferência para o endereço da loja."
    default:
      return null
  }
}
