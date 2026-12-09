import { describe, it, expect, vi, beforeEach } from "vitest"
import { buildNotificationContent, buildWhatsappMessage } from "@/lib/notifications/templates"
import { getNotificationHref } from "@/lib/notifications/navigation"

const mockRecordAddonEvent = vi.fn()
const mockCheckIsAddonActive = vi.fn().mockResolvedValue(true)
const mockCreateNotification = vi.fn()

vi.mock("server-only", () => ({}))
vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: vi.fn(),
}))
vi.mock("@/lib/services/addon.service", () => ({
  checkIsAddonActive: (...args: any[]) => mockCheckIsAddonActive(...args),
  recordAddonEvent: (...args: any[]) => mockRecordAddonEvent(...args),
}))
vi.mock("@/lib/services/notification.service", () => ({
  createNotification: (...args: any[]) => mockCreateNotification(...args),
  buildIdempotencyKey: (...parts: string[]) => parts.join(":"),
}))

import {
  sweepAbandonedCarts,
  recordCartAbandonmentClick,
  recordCartAbandonmentConversion,
} from "@/lib/services/cart-abandonment.service"

function createMockSupabase(responses: Array<{ data: any[] }>) {
  let callIndex = 0
  const makeChain = () => {
    const chain: any = {
      select: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => Promise.resolve(responses[callIndex++] ?? { data: [] })),
    }
    return chain
  }
  return {
    from: vi.fn(() => makeChain()),
  } as any
}

describe("Cart Abandonment Templates", () => {
  describe("buildNotificationContent - cart_abandoned", () => {
    it("builds notification with a single product and store name", () => {
      const result = buildNotificationContent("cart_abandoned", "customer", {
        storeName: "Dudit Store",
        itemCount: 1,
        productNames: ["Camiseta Dudit"],
      })

      expect(result.title).toBe("🛍️ Esqueceu algo na sacola?")
      expect(result.message).toBe("Você deixou Camiseta Dudit na sua sacola em Dudit Store. Volte para finalizar sua compra!")
    })

    it("builds notification with 2 products", () => {
      const result = buildNotificationContent("cart_abandoned", "customer", {
        storeName: "Loja Exemplo",
        itemCount: 2,
        productNames: ["Camiseta", "Boné"],
      })

      expect(result.title).toBe("🛍️ Esqueceu algo na sacola?")
      expect(result.message).toBe("Você deixou Camiseta e Boné na sua sacola em Loja Exemplo. Volte para finalizar sua compra!")
    })

    it("builds notification with 3 products", () => {
      const result = buildNotificationContent("cart_abandoned", "customer", {
        storeName: "Loja Exemplo",
        itemCount: 3,
        productNames: ["Camiseta", "Boné", "Meia"],
      })

      expect(result.title).toBe("🛍️ Esqueceu algo na sacola?")
      expect(result.message).toBe("Você deixou Camiseta, Boné e Meia na sua sacola em Loja Exemplo. Volte para finalizar sua compra!")
    })

    it("builds notification with more than 3 products", () => {
      const result = buildNotificationContent("cart_abandoned", "customer", {
        storeName: "Loja Exemplo",
        itemCount: 5,
        productNames: ["Camiseta", "Boné", "Meia"],
      })

      expect(result.title).toBe("🛍️ Esqueceu algo na sacola?")
      expect(result.message).toBe("Você deixou Camiseta e mais 4 itens na sua sacola em Loja Exemplo. Volte para finalizar sua compra!")
    })

    it("falls back to generic store when storeName is not provided", () => {
      const result = buildNotificationContent("cart_abandoned", "customer", {
        itemCount: 1,
        productNames: ["Tênis Esportivo"],
      })

      expect(result.title).toBe("🛍️ Esqueceu algo na sacola?")
      expect(result.message).toBe("Você deixou Tênis Esportivo na sua sacola na nossa loja. Volte para finalizar sua compra!")
    })

    it("builds notification when product names are empty but itemCount is present", () => {
      const result = buildNotificationContent("cart_abandoned", "customer", {
        storeName: "Dudit",
        itemCount: 2,
      })

      expect(result.title).toBe("🛍️ Esqueceu algo na sacola?")
      expect(result.message).toBe("Você deixou 2 itens na sua sacola em Dudit. Volte para finalizar sua compra!")
    })

    it("builds notification when context is empty", () => {
      const result = buildNotificationContent("cart_abandoned", "customer", {})

      expect(result.title).toBe("🛍️ Esqueceu algo na sacola?")
      expect(result.message).toBe("Você deixou itens na sua sacola na nossa loja. Volte para finalizar sua compra!")
    })
  })

  describe("buildWhatsappMessage - cart_abandoned", () => {
    it("builds friendly WhatsApp message with store name and customer", () => {
      const msg = buildWhatsappMessage("cart_abandoned", {
        customer_name: "Maria",
        store_name: "Loja Moda",
      })

      expect(msg).toContain("🛍️ *Esqueceu algo na sacola?*")
      expect(msg).toContain("Olá, Maria! Você deixou itens na sua sacola em Loja Moda.")
      expect(msg).toContain("Volte e finalize sua compra enquanto ainda estão disponíveis! ✨")
    })

    it("builds friendly WhatsApp message with fallbacks when store and customer are missing", () => {
      const msg = buildWhatsappMessage("cart_abandoned", {})

      expect(msg).toContain("🛍️ *Esqueceu algo na sacola?*")
      expect(msg).toContain("Olá, cliente! Você deixou itens na sua sacola na nossa loja.")
      expect(msg).toContain("Volte e finalize sua compra enquanto ainda estão disponíveis! ✨")
    })
  })
})

describe("Cart Abandonment Navigation & Metrics Tracking", () => {
  beforeEach(() => {
    mockRecordAddonEvent.mockReset()
  })

  it("appends cart_abandoned tracking params to notification href", () => {
    expect(
      getNotificationHref({
        type: "cart_abandoned",
        entityType: "cart",
        entityId: null,
        data: { partner_id: "partner-1" },
        audience: "customer",
      }),
    ).toBe("/sacola?from=cart_abandoned&partner=partner-1")

    expect(
      getNotificationHref({
        type: "cart_abandoned",
        entityType: "cart",
        entityId: null,
        data: {},
        audience: "customer",
      }),
    ).toBe("/sacola?from=cart_abandoned")
  })

  it("records a clicked event when a recent sent event exists and no click was recorded yet", async () => {
    const mockClient = createMockSupabase([
      {
        data: [
          {
            id: "sent-1",
            partner_id: "partner-1",
            metadata: { customerName: "Maria", itemCount: 2 },
            created_at: "2026-11-27T10:00:00.000Z",
          },
        ],
      },
      { data: [] },
    ])

    const recorded = await recordCartAbandonmentClick(
      { userId: "user-1", partnerId: "partner-1", notificationId: "notif-1" },
      mockClient,
    )

    expect(recorded).toBe(true)
    expect(mockRecordAddonEvent).toHaveBeenCalledTimes(1)
    expect(mockRecordAddonEvent).toHaveBeenCalledWith({
      partnerId: "partner-1",
      addonSlug: "cart_abandonment",
      eventType: "clicked",
      entityType: "cart",
      entityId: "user-1",
      metadata: {
        customerName: "Maria",
        itemCount: 2,
        notificationId: "notif-1",
        sentEventId: "sent-1",
      },
    })
  })

  it("deduplicates repeated clicks for the same sent reminder", async () => {
    const mockClient = createMockSupabase([
      {
        data: [
          {
            id: "sent-1",
            partner_id: "partner-1",
            metadata: { customerName: "Maria", itemCount: 2 },
            created_at: "2026-11-27T10:00:00.000Z",
          },
        ],
      },
      { data: [{ id: "click-1" }] },
    ])

    const recorded = await recordCartAbandonmentClick(
      { userId: "user-1", partnerId: "partner-1" },
      mockClient,
    )

    expect(recorded).toBe(false)
    expect(mockRecordAddonEvent).not.toHaveBeenCalled()
  })

  it("records a converted event with revenue when a paid order matches a recent sent reminder", async () => {
    const mockClient = createMockSupabase([
      { data: [] },
      {
        data: [
          {
            id: "sent-1",
            metadata: { customerName: "Maria", itemCount: 3 },
            created_at: "2026-11-27T10:00:00.000Z",
          },
        ],
      },
    ])

    const recorded = await recordCartAbandonmentConversion(
      {
        partnerId: "partner-1",
        buyerId: "user-1",
        orderId: "order-1",
        amount: 149.9,
        customerName: "Maria Silva",
        orderCreatedAt: "2026-11-27T12:00:00.000Z",
      },
      mockClient,
    )

    expect(recorded).toBe(true)
    expect(mockRecordAddonEvent).toHaveBeenCalledTimes(1)
    expect(mockRecordAddonEvent).toHaveBeenCalledWith({
      partnerId: "partner-1",
      addonSlug: "cart_abandonment",
      eventType: "converted",
      entityType: "order",
      entityId: "order-1",
      metadata: {
        orderId: "order-1",
        buyerId: "user-1",
        amount: 149.9,
        customerName: "Maria Silva",
        itemCount: 3,
        sentEventId: "sent-1",
      },
    })
  })

  it("deduplicates conversion if the order was already recorded as converted", async () => {
    const mockClient = createMockSupabase([{ data: [{ id: "conv-1" }] }])

    const recorded = await recordCartAbandonmentConversion(
      {
        partnerId: "partner-1",
        buyerId: "user-1",
        orderId: "order-1",
        amount: 149.9,
      },
      mockClient,
    )

    expect(recorded).toBe(false)
    expect(mockRecordAddonEvent).not.toHaveBeenCalled()
  })

  it("does not record conversion when no sent reminder exists in the attribution window", async () => {
    const mockClient = createMockSupabase([{ data: [] }, { data: [] }])

    const recorded = await recordCartAbandonmentConversion(
      {
        partnerId: "partner-1",
        buyerId: "user-1",
        orderId: "order-2",
        amount: 99.0,
      },
      mockClient,
    )

    expect(recorded).toBe(false)
    expect(mockRecordAddonEvent).not.toHaveBeenCalled()
  })
})

function createSweepMockSupabase(opts: {
  cartItems: any[]
  recentNotifications?: Array<{ user_id: string; created_at: string }>
  profiles?: Array<{ user_id: string; full_name: string | null; phone: string | null }>
  storeName?: string
}) {
  return {
    from: vi.fn((table: string) => {
      if (table === "cart_items") {
        const chain: any = {
          select: vi.fn(() => chain),
          lt: vi.fn(() => chain),
          gte: vi.fn(() => chain),
          eq: vi.fn(() => Promise.resolve({ data: opts.cartItems, error: null })),
        }
        return chain
      }
      if (table === "notifications") {
        const chain: any = {
          select: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          in: vi.fn(() => chain),
          gte: vi.fn(() => Promise.resolve({ data: opts.recentNotifications ?? [], error: null })),
        }
        return chain
      }
      if (table === "user_profiles") {
        const chain: any = {
          select: vi.fn(() => chain),
          in: vi.fn(() => Promise.resolve({ data: opts.profiles ?? [], error: null })),
        }
        return chain
      }
      if (table === "stores") {
        const chain: any = {
          select: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          order: vi.fn(() => chain),
          limit: vi.fn(() => chain),
          maybeSingle: vi.fn(() =>
            Promise.resolve({ data: opts.storeName ? { name: opts.storeName } : null, error: null }),
          ),
        }
        return chain
      }
      throw new Error(`Unexpected table ${table}`)
    }),
  } as any
}

describe("sweepAbandonedCarts frequency & limits", () => {
  beforeEach(() => {
    mockRecordAddonEvent.mockReset()
    mockCheckIsAddonActive.mockReset().mockResolvedValue(true)
    mockCreateNotification.mockReset().mockResolvedValue({
      notification: { id: "notif-new" },
      created: true,
    })
  })

  it("stops notifying after reaching the 2-reminder cap for the same abandonment cycle", async () => {
    const now = Date.now()
    const itemUpdatedAt = new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString()
    const firstNotifAt = new Date(now - 4 * 24 * 60 * 60 * 1000).toISOString()
    const secondNotifAt = new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString()

    const mockClient = createSweepMockSupabase({
      cartItems: [
        {
          user_id: "user-1",
          partner_id: "partner-1",
          store_id: "store-1",
          item_type: "product",
          quantity: 1,
          product_id: "prod-1",
          service_id: null,
          variant_id: null,
          updated_at: itemUpdatedAt,
          products: { id: "prod-1", name: "Camiseta" },
          services: null,
        },
      ],
      recentNotifications: [
        { user_id: "user-1", created_at: firstNotifAt },
        { user_id: "user-1", created_at: secondNotifAt },
      ],
      storeName: "Loja Teste",
    })

    const res = await sweepAbandonedCarts(mockClient)

    expect(res.processed).toBe(1)
    expect(res.notified).toBe(0)
    expect(res.skippedMaxReminders).toBe(1)
    expect(mockCreateNotification).not.toHaveBeenCalled()
  })

  it("starts a new reminder cycle when the bag was updated after previous reminders", async () => {
    const now = Date.now()
    const oldNotif1 = new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString()
    const oldNotif2 = new Date(now - 4 * 24 * 60 * 60 * 1000).toISOString()
    const itemUpdatedAt = new Date(now - 6 * 60 * 60 * 1000).toISOString()

    const mockClient = createSweepMockSupabase({
      cartItems: [
        {
          user_id: "user-1",
          partner_id: "partner-1",
          store_id: "store-1",
          item_type: "product",
          quantity: 1,
          product_id: "prod-1",
          service_id: null,
          variant_id: null,
          updated_at: itemUpdatedAt,
          products: { id: "prod-1", name: "Camiseta" },
          services: null,
        },
      ],
      recentNotifications: [
        { user_id: "user-1", created_at: oldNotif1 },
        { user_id: "user-1", created_at: oldNotif2 },
      ],
      storeName: "Loja Teste",
    })

    const res = await sweepAbandonedCarts(mockClient)

    expect(res.processed).toBe(1)
    expect(res.notified).toBe(1)
    expect(res.skippedMaxReminders).toBe(0)
    expect(mockCreateNotification).toHaveBeenCalledTimes(1)
  })

  it("notifies only items from an eligible partner when the bag has multiple partners", async () => {
    const now = Date.now()
    const itemUpdatedAt = new Date(now - 6 * 60 * 60 * 1000).toISOString()
    mockCheckIsAddonActive.mockImplementation(async (partnerId: string) => partnerId === "partner-eligible")

    const mockClient = createSweepMockSupabase({
      cartItems: [
        {
          user_id: "user-1",
          partner_id: "partner-inactive",
          store_id: "store-1",
          item_type: "product",
          quantity: 1,
          product_id: "prod-1",
          service_id: null,
          variant_id: null,
          updated_at: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
          products: { id: "prod-1", name: "Produto Inativo" },
          services: null,
        },
        {
          user_id: "user-1",
          partner_id: "partner-eligible",
          store_id: "store-2",
          item_type: "product",
          quantity: 2,
          product_id: "prod-2",
          service_id: null,
          variant_id: null,
          updated_at: itemUpdatedAt,
          products: { id: "prod-2", name: "Produto Elegível" },
          services: null,
        },
      ],
      storeName: "Loja Elegível",
    })

    const res = await sweepAbandonedCarts(mockClient)

    expect(res.notified).toBe(1)
    expect(mockCreateNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("Produto Elegível"),
        data: expect.objectContaining({
          partner_id: "partner-eligible",
          itemCount: 1,
          totalQuantity: 2,
        }),
      }),
    )
    expect(mockCreateNotification.mock.calls[0][0].message).not.toContain("Produto Inativo")
  })
})

