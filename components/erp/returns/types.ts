import type { ReturnRequestListItem, ReturnCondition } from "@/lib/returns/types"

export interface ReturnItem {
  id: string
  orderItemId?: string
  productId: string
  serviceId?: string | null
  lineType?: string | null
  variantId?: string | null
  productName: string
  sku?: string | null
  image?: string | null
  unit?: string | null
  price: number
  netItemValue?: number
  quantity: number
  orderedQuantity?: number
  stockReturnPlannedQty?: number
  stockReturnReceivedQty?: number
  stockReturnPlannedAt?: string | null
  stockReturnLastReceivedAt?: string | null
  reason: string
  condition: ReturnCondition | "aberto" | "lacrado" | "danificado"
}

export type ReturnRequest = Omit<ReturnRequestListItem, "items"> & {
  orderNumber: string
  customerName: string
  customerAddress?: string
  customerPhone?: string
  orderStatus?: string
  deliveryStatus?: string
  deliveryType?: string
  createdAt: string
  refundType?: "full" | "partial" | "none" | "pix" | "credit_card" | "store_credit" | "other"
  creditType?: "full" | "partial"
  refundValue: number
  storeCreditValue: number
  orderTotal?: number
  orderPaidAmount?: number
  returnDate?: string
  items: any[]
  returnEvents?: ReturnEvent[]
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
  /** Nome da loja/vendedor (usado apenas no painel admin). */
  storeName?: string | null
  reportedToDuditAt?: string | null
  duditReportId?: string | null
  stockReceipts?: import("@/lib/returns/types").ReturnStockReceipt[]
}

export interface ReturnEvent {
  id: string
  return_request_id: string
  previous_status: string | null
  new_status: string | null
  changed_by: string | null
  actor_name?: string
  notes: string | null
  created_at: string
  change_lines?: string[]
  metadata?: Record<string, any>
  event_type?: string
  source?: string | null
}
