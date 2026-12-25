const INACTIVE_CATALOG_STATUSES = new Set([
  "deleted",
  "arquivado",
  "archived",
  "inativo",
])

export type CartCatalogItemSnapshot = {
  is_active?: boolean | null
  deleted_at?: string | null
  status?: string | null
  show_in_marketplace?: boolean | null
}

/**
 * Returns true when a product in the cart can no longer be purchased because it
 * was soft-deleted, archived, deactivated, hidden from the marketplace, or removed.
 * Distinct from temporary out-of-stock (stock === 0 on an active product).
 */
export function isCartProductUnavailable(
  product: CartCatalogItemSnapshot | null | undefined,
): boolean {
  if (!product) return true
  if (product.is_active === false) return true
  if (product.deleted_at) return true
  if (product.show_in_marketplace === false) return true
  if (product.status && INACTIVE_CATALOG_STATUSES.has(product.status)) return true
  return false
}

/**
 * Returns true when a service in the cart can no longer be booked because it
 * was soft-deleted, archived, deactivated, hidden from the marketplace, or removed.
 */
export function isCartServiceUnavailable(
  service: CartCatalogItemSnapshot | null | undefined,
): boolean {
  if (!service) return true
  if (service.is_active === false) return true
  if (service.deleted_at) return true
  if (service.show_in_marketplace === false) return true
  if (service.status && INACTIVE_CATALOG_STATUSES.has(service.status)) return true
  return false
}

export function isCartItemUnavailable(
  item: {
    item_type?: string | null
    products?: CartCatalogItemSnapshot | null
    services?: CartCatalogItemSnapshot | null
  } | null | undefined,
): boolean {
  if (!item) return true
  const type = item.item_type || "product"
  if (type === "product") return isCartProductUnavailable(item.products)
  if (type === "service_booking") return isCartServiceUnavailable(item.services)
  return false
}
