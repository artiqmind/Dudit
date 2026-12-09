import { describe, expect, it } from "vitest"
import { isMarketplaceItemPubliclyAvailable, isOrderItemReviewable } from "./item-availability"

describe("item availability for reviews", () => {
  const available = {
    id: "item-1",
    status: "ativo",
    is_active: true,
    deleted_at: null,
    show_in_marketplace: true,
    moderation_status: "approved",
  }

  it("allows items still published in the showcase", () => {
    expect(isMarketplaceItemPubliclyAvailable(available)).toBe(true)
    expect(isMarketplaceItemPubliclyAvailable({ ...available, status: null, is_active: null })).toBe(true)
  })

  it("blocks deleted, hidden or unavailable items", () => {
    expect(isMarketplaceItemPubliclyAvailable(null)).toBe(false)
    expect(isMarketplaceItemPubliclyAvailable({ ...available, deleted_at: "2026-01-01T00:00:00Z" })).toBe(false)
    expect(isMarketplaceItemPubliclyAvailable({ ...available, is_active: false })).toBe(false)
    expect(isMarketplaceItemPubliclyAvailable({ ...available, show_in_marketplace: false })).toBe(false)
    expect(isMarketplaceItemPubliclyAvailable({ ...available, moderation_status: "rejected" })).toBe(false)
    expect(isMarketplaceItemPubliclyAvailable({ ...available, status: "arquivado" })).toBe(false)
    expect(isMarketplaceItemPubliclyAvailable({ ...available, status: "deleted" })).toBe(false)
    expect(isMarketplaceItemPubliclyAvailable({ ...available, status: "excluido" })).toBe(false)
  })

  it("uses the joined product/service availability for order items", () => {
    expect(isOrderItemReviewable({ product_id: "p1", products: available })).toBe(true)
    expect(isOrderItemReviewable({ product_id: "p1", products: { ...available, show_in_marketplace: false } })).toBe(false)
    expect(isOrderItemReviewable({ product_id: "p1", products: null })).toBe(false)
    expect(isOrderItemReviewable({ service_id: "s1", services: available })).toBe(true)
    expect(isOrderItemReviewable({ service_id: "s1", services: { ...available, deleted_at: "2026-01-01T00:00:00Z" } })).toBe(false)
  })

  it("keeps items reviewable when the join was not fetched (server decides)", () => {
    expect(isOrderItemReviewable({ product_id: "p1" })).toBe(true)
    expect(isOrderItemReviewable({ service_id: "s1" })).toBe(true)
  })

  it("ignores items without a product or service", () => {
    expect(isOrderItemReviewable({ product_id: null, service_id: null })).toBe(false)
    expect(isOrderItemReviewable(null)).toBe(false)
  })
})
