import { describe, it, expect, vi, beforeEach } from "vitest"

vi.mock("server-only", () => ({}))

const mockInvalidateProductsBatchCache = vi.fn().mockResolvedValue(undefined)
vi.mock("@/lib/cache/invalidation", () => ({
  invalidateProductsBatchCache: (...args: unknown[]) => mockInvalidateProductsBatchCache(...args),
}))

// In-memory Supabase mock for inventory sync tests
const mockProductsData: any[] = []
const mockVariantsData: any[] = []
const productUpdates: Array<{ id: string; patch: Record<string, unknown> }> = []
const variantUpdates: Array<{ id: string; patch: Record<string, unknown> }> = []

vi.mock("@/lib/supabase/server", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "products") {
        return {
          select: () => ({
            eq: () => ({
              is: async () => ({ data: mockProductsData, error: null }),
            }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: (_col: string, id: string) => ({
              eq: async () => {
                productUpdates.push({ id, patch })
                return { error: null }
              },
            }),
          }),
        }
      }
      if (table === "product_variants") {
        return {
          select: () => ({
            in: async () => ({ data: mockVariantsData, error: null }),
          }),
          update: (patch: Record<string, unknown>) => ({
            eq: (_col: string, id: string) => ({
              eq: async () => {
                variantUpdates.push({ id, patch })
                return { error: null }
              },
            }),
          }),
        }
      }
      return {}
    },
  }),
}))

import {
  generatePartnerApiKey,
  hashApiKey,
  extractApiKeyFromRequest,
} from "./auth"
import { signWebhookPayload, validateWebhookUrl } from "./webhooks"
import { syncPartnerInventoryBatch } from "./inventory-sync"

describe("Public API Auth helpers", () => {
  it("generates unique ddt_live_ keys with deterministic SHA-256 hash", () => {
    const a = generatePartnerApiKey()
    const b = generatePartnerApiKey()

    expect(a.rawKey.startsWith("ddt_live_")).toBe(true)
    expect(a.keyPrefix).toBe(a.rawKey.slice(0, 17))
    expect(a.keyHash).toBe(hashApiKey(a.rawKey))
    expect(a.keyHash).toHaveLength(64)
    expect(a.rawKey).not.toBe(b.rawKey)
  })

  it("extracts API key from Authorization Bearer or X-API-Key headers", () => {
    const reqBearer = new Request("https://dudit.com.br/api/v1/products", {
      headers: { Authorization: "Bearer ddt_live_1234567890" },
    })
    expect(extractApiKeyFromRequest(reqBearer)).toBe("ddt_live_1234567890")

    const reqHeader = new Request("https://dudit.com.br/api/v1/products", {
      headers: { "X-API-Key": "ddt_live_abcdefghij" },
    })
    expect(extractApiKeyFromRequest(reqHeader)).toBe("ddt_live_abcdefghij")

    const reqNone = new Request("https://dudit.com.br/api/v1/products")
    expect(extractApiKeyFromRequest(reqNone)).toBeNull()
  })
})

describe("Public API Webhook helpers", () => {
  it("signs webhook payload deterministically with HMAC-SHA256", () => {
    const sig1 = signWebhookPayload("whsec_test", "1700000000", '{"event":"order.created"}')
    const sig2 = signWebhookPayload("whsec_test", "1700000000", '{"event":"order.created"}')
    const sigOther = signWebhookPayload("whsec_other", "1700000000", '{"event":"order.created"}')

    expect(sig1.startsWith("sha256=")).toBe(true)
    expect(sig1).toBe(sig2)
    expect(sig1).not.toBe(sigOther)
  })

  it("blocks localhost and private network URLs (SSRF protection)", () => {
    expect(validateWebhookUrl("https://erp.minhaloja.com.br/webhooks/dudit").valid).toBe(true)
    expect(validateWebhookUrl("https://localhost:3000/hook").valid).toBe(false)
    expect(validateWebhookUrl("http://127.0.0.1/hook").valid).toBe(false)
    expect(validateWebhookUrl("https://169.254.169.254/latest/meta-data").valid).toBe(false)
    expect(validateWebhookUrl("https://192.168.1.50/hook").valid).toBe(false)
    expect(validateWebhookUrl("https://10.0.0.1/hook").valid).toBe(false)
    expect(validateWebhookUrl("ftp://erp.minhaloja.com.br/hook").valid).toBe(false)
  })
})

describe("Public API Inventory Batch Sync", () => {
  beforeEach(() => {
    mockProductsData.length = 0
    mockVariantsData.length = 0
    productUpdates.length = 0
    variantUpdates.length = 0
    mockInvalidateProductsBatchCache.mockClear()

    mockProductsData.push(
      {
        id: "prod-1",
        sku: "SKU-001",
        gtin: "7891234567890",
        price: 50,
        promotional_price: null,
        stock_quantity: 10,
      },
      {
        id: "prod-2",
        sku: "CAMISA-BASE",
        gtin: null,
        price: 100,
        promotional_price: null,
        stock_quantity: 8,
      }
    )

    mockVariantsData.push(
      { id: "var-1", product_id: "prod-2", sku: "CAMISA-P", price_adjustment: 100, stock_quantity: 3 },
      { id: "var-2", product_id: "prod-2", sku: "CAMISA-M", price_adjustment: 100, stock_quantity: 5 }
    )
  })

  it("matches by SKU, EAN/GTIN, and variant SKU; recalculates parent stock and invalidates cache", async () => {
    const res = await syncPartnerInventoryBatch("partner-1", [
      // Update product by EAN (stock only)
      { ean: "7891234567890", stock_quantity: 25 },
      // Update variant by SKU (stock + price)
      { sku: "CAMISA-P", stock_quantity: 10, price: 119.9 },
      // Unchanged item
      { sku: "SKU-001", stock_quantity: 25 },
      // Not found
      { sku: "INEXISTENTE", stock_quantity: 1 },
      // Invalid negative stock
      { sku: "SKU-001", stock_quantity: -5 },
    ])

    expect(res.total).toBe(5)
    expect(res.updated).toBe(2)
    expect(res.unchanged).toBe(1)
    expect(res.not_found).toBe(1)
    expect(res.errors).toBe(1)

    // Product 1 updated stock only (price untouched)
    expect(productUpdates).toContainEqual({
      id: "prod-1",
      patch: { stock_quantity: 25 },
    })

    // Variant 1 updated stock + price_adjustment
    expect(variantUpdates).toContainEqual({
      id: "var-1",
      patch: { stock_quantity: 10, price_adjustment: 119.9 },
    })

    // Parent product 2 stock recalculated: 10 (var-1) + 5 (var-2) = 15
    expect(productUpdates).toContainEqual({
      id: "prod-2",
      patch: { stock_quantity: 15 },
    })

    expect(mockInvalidateProductsBatchCache).toHaveBeenCalledTimes(1)
    expect(mockInvalidateProductsBatchCache).toHaveBeenCalledWith(
      expect.arrayContaining(["prod-1", "prod-2"]),
      "partner-1"
    )
  })
})
