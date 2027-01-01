export const PUBLIC_API_SCOPES = [
  "inventory:write",
  "products:read",
  "products:write",
  "orders:read",
  "orders:write",
] as const

export type PublicApiScope = (typeof PUBLIC_API_SCOPES)[number]

export const PUBLIC_API_WEBHOOK_EVENTS = [
  "order.created",
  "order.status_updated",
  "order.cancelled",
] as const

export type PublicApiWebhookEvent = (typeof PUBLIC_API_WEBHOOK_EVENTS)[number]

export interface PartnerApiKeyView {
  id: string
  name: string
  key_prefix: string
  scopes: PublicApiScope[]
  is_active: boolean
  last_used_at: string | null
  revoked_at: string | null
  created_at: string
}

export interface PartnerWebhookView {
  id: string
  url: string
  events: PublicApiWebhookEvent[]
  is_active: boolean
  last_triggered_at: string | null
  last_status_code: number | null
  last_error: string | null
  consecutive_failures: number
  created_at: string
}

export interface InventoryBatchItemInput {
  product_id?: string | null
  variant_id?: string | null
  sku?: string | null
  gtin?: string | null
  ean?: string | null
  stock_quantity?: number | null
  price?: number | null
  promotional_price?: number | null
}

export interface InventoryBatchItemResult {
  index: number
  identifier: string
  status: "updated" | "unchanged" | "not_found" | "error"
  target_type?: "product" | "variant"
  product_id?: string
  variant_id?: string
  sku?: string | null
  gtin?: string | null
  changes?: {
    stock_quantity?: number
    price?: number
    promotional_price?: number | null
  }
  error?: string
}

export interface InventoryBatchSyncResult {
  total: number
  updated: number
  unchanged: number
  not_found: number
  errors: number
  results: InventoryBatchItemResult[]
}
