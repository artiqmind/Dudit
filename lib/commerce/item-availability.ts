/**
 * Public availability predicates for marketplace products/services.
 *
 * A buyer may only review an item that is still published in the showcase.
 * These helpers mirror the predicates used by the cart/checkout so a product
 * that was deleted, archived, hidden or rejected by moderation cannot be
 * reviewed through the order history.
 */

const UNAVAILABLE_STATUSES = new Set([
  "deleted",
  "excluido",
  "excluído",
  "arquivado",
  "archived",
  "inativo",
  "inactive",
  "bloqueado",
  "blocked",
])

export interface MarketplaceItemAvailability {
  is_active?: boolean | null
  status?: string | null
  deleted_at?: string | null
  show_in_marketplace?: boolean | null
  moderation_status?: string | null
}

export interface ReviewableOrderItem {
  product_id?: string | null
  service_id?: string | null
  products?: MarketplaceItemAvailability | null
  services?: MarketplaceItemAvailability | null
}

/**
 * Returns true only when the item is still publicly available in the showcase.
 * Legacy rows without a `status` are considered available as long as no other
 * explicit predicate (deleted, inactive, hidden, rejected) flags them.
 */
export function isMarketplaceItemPubliclyAvailable(
  item: MarketplaceItemAvailability | null | undefined,
): boolean {
  if (!item) return false
  if (item.deleted_at) return false
  if (item.is_active === false) return false
  if (item.show_in_marketplace === false) return false
  if (item.moderation_status === "rejected") return false

  const status = typeof item.status === "string" ? item.status.trim().toLowerCase() : null
  if (status && UNAVAILABLE_STATUSES.has(status)) return false

  return true
}

/**
 * Whether an order item can still receive a review based on the availability
 * of its linked product/service.
 *
 * When the join was not selected in the query (`undefined`), we return `true`
 * and let the authoritative server action reject unavailable targets. A `null`
 * join means the row no longer exists, so it is not reviewable.
 */
export function isOrderItemReviewable(
  item: ReviewableOrderItem | null | undefined,
): boolean {
  if (!item) return false

  if (item.product_id) {
    if (item.products === undefined) return true
    return isMarketplaceItemPubliclyAvailable(item.products)
  }

  if (item.service_id) {
    if (item.services === undefined) return true
    return isMarketplaceItemPubliclyAvailable(item.services)
  }

  return false
}
