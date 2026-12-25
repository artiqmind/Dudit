import { describe, it, expect } from "vitest"
import {
  isCartItemUnavailable,
  isCartProductUnavailable,
  isCartServiceUnavailable,
} from "./cart-availability"

describe("cart-availability", () => {
  describe("isCartProductUnavailable", () => {
    it("returns false for an active, visible product", () => {
      expect(
        isCartProductUnavailable({
          is_active: true,
          deleted_at: null,
          status: "ativo",
          show_in_marketplace: true,
        }),
      ).toBe(false)
    })

    it("returns true for soft-deleted product", () => {
      expect(
        isCartProductUnavailable({
          is_active: false,
          deleted_at: "2026-12-25T10:00:00.000Z",
          status: "deleted",
          show_in_marketplace: false,
        }),
      ).toBe(true)
    })

    it("returns true when deleted_at is set even if other flags are omitted", () => {
      expect(
        isCartProductUnavailable({
          is_active: true,
          deleted_at: "2026-12-25T10:00:00.000Z",
        }),
      ).toBe(true)
    })

    it("returns true when hidden from marketplace", () => {
      expect(
        isCartProductUnavailable({
          is_active: true,
          deleted_at: null,
          status: "ativo",
          show_in_marketplace: false,
        }),
      ).toBe(true)
    })

    it("returns true for archived or inactive statuses", () => {
      expect(isCartProductUnavailable({ status: "arquivado" })).toBe(true)
      expect(isCartProductUnavailable({ status: "archived" })).toBe(true)
      expect(isCartProductUnavailable({ status: "inativo" })).toBe(true)
      expect(isCartProductUnavailable({ is_active: false })).toBe(true)
    })

    it("returns true when product row is null or undefined", () => {
      expect(isCartProductUnavailable(null)).toBe(true)
      expect(isCartProductUnavailable(undefined)).toBe(true)
    })
  })

  describe("isCartServiceUnavailable", () => {
    it("returns false for an active, visible service", () => {
      expect(
        isCartServiceUnavailable({
          is_active: true,
          deleted_at: null,
          status: "ativo",
          show_in_marketplace: true,
        }),
      ).toBe(false)
    })

    it("returns true for soft-deleted or hidden service", () => {
      expect(isCartServiceUnavailable({ deleted_at: "2026-12-25T10:00:00.000Z" })).toBe(true)
      expect(isCartServiceUnavailable({ show_in_marketplace: false })).toBe(true)
      expect(isCartServiceUnavailable({ status: "deleted" })).toBe(true)
      expect(isCartServiceUnavailable(null)).toBe(true)
    })
  })

  describe("isCartItemUnavailable", () => {
    it("evaluates products when item_type is product or omitted", () => {
      expect(
        isCartItemUnavailable({
          item_type: "product",
          products: { is_active: true, deleted_at: null, status: "ativo", show_in_marketplace: true },
        }),
      ).toBe(false)
      expect(
        isCartItemUnavailable({
          products: { deleted_at: "2026-12-25T10:00:00.000Z" },
        }),
      ).toBe(true)
    })

    it("evaluates services when item_type is service_booking", () => {
      expect(
        isCartItemUnavailable({
          item_type: "service_booking",
          services: { is_active: true, deleted_at: null, status: "ativo", show_in_marketplace: true },
        }),
      ).toBe(false)
      expect(
        isCartItemUnavailable({
          item_type: "service_booking",
          services: { status: "deleted", deleted_at: "2026-12-25T10:00:00.000Z" },
        }),
      ).toBe(true)
    })
  })
})
