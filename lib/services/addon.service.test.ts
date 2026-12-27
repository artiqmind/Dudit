import { describe, it, expect, vi, beforeEach } from "vitest"

const mockPartnerAddonsState: Record<string, any> = {}
let mockPartnerPlanSlug = "crescer"
let mockPartnerOrderFlow = "dudit"
let mockDeliveryEnabled = true

const mockCancelMpPreapproval = vi.fn().mockResolvedValue({ success: true })
const mockGetMpPlatformAccessToken = vi.fn().mockResolvedValue("mp-test-token")
const mockRecordAddonBundleCharge = vi.fn().mockResolvedValue({
  purchaseId: "purchase-1",
  paymentId: "pay-1",
  createdPurchase: true,
})

vi.mock("server-only", () => ({}))

vi.mock("@/lib/secure-logger", () => ({
  SecureLogger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

vi.mock("@/lib/services/subscription.service", () => ({
  getPartnerPlan: vi.fn(async () => ({ slug: mockPartnerPlanSlug })),
}))

vi.mock("@/lib/services/mercadopago/subscriptions", () => ({
  getMpPlatformAccessToken: (...args: any[]) => mockGetMpPlatformAccessToken(...args),
  getMpSubscriptionStatus: vi.fn(),
  cancelMpPreapproval: (...args: any[]) => mockCancelMpPreapproval(...args),
}))

vi.mock("@/lib/billing/record-addon-charge", () => ({
  recordAddonBundleCharge: (...args: any[]) => mockRecordAddonBundleCharge(...args),
}))

vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: () => ({
    from: (table: string) => {
      if (table === "partner_addons") {
        return {
          select: () => {
            const filters: Record<string, any> = {}
            const builder: any = {
              eq: (col: string, val: any) => {
                filters[col] = val
                return builder
              },
              or: () => builder,
              maybeSingle: async () => {
                const key = `${filters.partner_id}:${filters.addon_slug}`
                const row = mockPartnerAddonsState[key] || null
                return { data: row, error: null }
              },
              then: (resolve: any) => {
                const rows = Object.values(mockPartnerAddonsState).filter((r: any) => {
                  if (filters.partner_id && r.partner_id !== filters.partner_id) return false
                  if (filters.mp_preapproval_id && r.mp_preapproval_id !== filters.mp_preapproval_id) return false
                  return true
                })
                return Promise.resolve({ data: rows, error: null }).then(resolve)
              },
            }
            return builder
          },
          upsert: async (payload: any) => {
            const key = `${payload.partner_id}:${payload.addon_slug}`
            mockPartnerAddonsState[key] = { ...(mockPartnerAddonsState[key] || {}), ...payload }
            return { error: null }
          },
        }
      }

      if (table === "partners") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { business_info: {}, order_flow: mockPartnerOrderFlow },
                error: null,
              }),
            }),
          }),
          update: (payload: any) => ({
            eq: async () => {
              if (payload?.order_flow) {
                mockPartnerOrderFlow = payload.order_flow
              }
              return { error: null }
            },
          }),
        }
      }

      if (table === "delivery_settings") {
        return {
          update: (payload: any) => ({
            eq: () => ({
              eq: () => ({
                select: async () => {
                  if (mockDeliveryEnabled && payload?.is_delivery_enabled === false) {
                    mockDeliveryEnabled = false
                    return { data: [{ id: "ds-1" }], error: null }
                  }
                  return { data: [], error: null }
                },
              }),
            }),
          }),
        }
      }

      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      }
    },
  }),
}))

import {
  createAddonMpSubscription,
  cancelAddonMpSubscription,
  cancelPartnerAddonSubscriptionsForPlanInclusion,
  activateIncludedFeaturesForEscalar,
  deactivateEscalarIncludedFeatures,
  syncAddonSubscriptionFromMp,
  getAllPartnerAddons,
  hasSuperFreteAccess,
  hasMercadoPagoAccess,
  hasProductVariantsAccess,
  getAddonLimitFloor,
  invalidatePartnerAddonCache,
} from "./addon.service"

describe("Consolidated Add-on Billing & Escalar Cancellation", () => {
  const partnerId = "11111111-1111-1111-1111-111111111111"
  const futurePeriodEnd = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString()

  beforeEach(() => {
    for (const k of Object.keys(mockPartnerAddonsState)) {
      delete mockPartnerAddonsState[k]
    }
    invalidatePartnerAddonCache(partnerId)
    mockPartnerPlanSlug = "crescer"
    mockPartnerOrderFlow = "dudit"
    mockDeliveryEnabled = true
    mockCancelMpPreapproval.mockClear()
    mockRecordAddonBundleCharge.mockClear()
    vi.restoreAllMocks()
  })

  it("creates 1 consolidated MP preapproval for the 1st add-on (R$ 4.90)", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        id: "mp-bundle-1",
        status: "pending",
        init_point: "https://mp.test/checkout/1",
      }),
    } as any)

    const res = await createAddonMpSubscription(partnerId, "cart_abandonment", "owner@test.com")

    expect(res.success).toBe(true)
    expect(res.initPoint).toBe("https://mp.test/checkout/1")
    expect(res.mpPreapprovalId).toBe("mp-bundle-1")

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.mercadopago.com/preapproval")
    expect(init?.method).toBe("POST")
    const body = JSON.parse(String(init?.body))
    expect(body.external_reference).toBe(`addon_bundle:${partnerId}`)
    expect(body.auto_recurring.transaction_amount).toBe(4.9)
  })

  it("updates the existing MP preapproval via PUT to R$ 9.80 when adding a 2nd add-on", async () => {
    mockPartnerAddonsState[`${partnerId}:cart_abandonment`] = {
      partner_id: partnerId,
      addon_slug: "cart_abandonment",
      is_enabled: true,
      subscription_status: "active",
      mp_preapproval_id: "mp-bundle-1",
      billing_email: "owner@test.com",
      current_period_start: new Date().toISOString(),
      current_period_end: futurePeriodEnd,
      cancel_at_period_end: false,
    }

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ id: "mp-bundle-1", status: "authorized" }),
    } as any)

    const res = await createAddonMpSubscription(partnerId, "order_bump", "owner@test.com")

    expect(res.success).toBe(true)
    expect(res.addedToExistingBundle).toBe(true)
    expect(res.newMonthlyTotal).toBe(9.8)
    expect(res.mpPreapprovalId).toBe("mp-bundle-1")
    expect(res.initPoint).toBeUndefined()

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.mercadopago.com/preapproval/mp-bundle-1")
    expect(init?.method).toBe("PUT")
    const body = JSON.parse(String(init?.body))
    expect(body.auto_recurring.transaction_amount).toBe(9.8)

    expect(mockPartnerAddonsState[`${partnerId}:order_bump`].subscription_status).toBe("active")
    expect(mockPartnerAddonsState[`${partnerId}:order_bump`].mp_preapproval_id).toBe("mp-bundle-1")
  })

  it("reduces MP preapproval amount to R$ 4.90 when cancelling 1 of 2 add-ons (without cancelling MP preapproval)", async () => {
    mockPartnerAddonsState[`${partnerId}:cart_abandonment`] = {
      partner_id: partnerId,
      addon_slug: "cart_abandonment",
      is_enabled: true,
      subscription_status: "active",
      mp_preapproval_id: "mp-bundle-1",
      current_period_end: futurePeriodEnd,
      cancel_at_period_end: false,
    }
    mockPartnerAddonsState[`${partnerId}:order_bump`] = {
      partner_id: partnerId,
      addon_slug: "order_bump",
      is_enabled: true,
      subscription_status: "active",
      mp_preapproval_id: "mp-bundle-1",
      current_period_end: futurePeriodEnd,
      cancel_at_period_end: false,
    }

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ id: "mp-bundle-1" }),
    } as any)

    const res = await cancelAddonMpSubscription(partnerId, "order_bump")

    expect(res.success).toBe(true)
    expect(mockCancelMpPreapproval).not.toHaveBeenCalled()

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe("https://api.mercadopago.com/preapproval/mp-bundle-1")
    expect(init?.method).toBe("PUT")
    expect(JSON.parse(String(init?.body)).auto_recurring.transaction_amount).toBe(4.9)

    // Cancelled add-on is detached from bundle, other add-on remains active
    expect(mockPartnerAddonsState[`${partnerId}:order_bump`].subscription_status).toBe("cancelled")
    expect(mockPartnerAddonsState[`${partnerId}:order_bump`].mp_preapproval_id).toBeNull()
    expect(mockPartnerAddonsState[`${partnerId}:cart_abandonment`].subscription_status).toBe("active")
  })

  it("cancels the MP preapproval when cancelling the last active add-on", async () => {
    mockPartnerAddonsState[`${partnerId}:cart_abandonment`] = {
      partner_id: partnerId,
      addon_slug: "cart_abandonment",
      is_enabled: true,
      subscription_status: "active",
      mp_preapproval_id: "mp-bundle-1",
      current_period_end: futurePeriodEnd,
      cancel_at_period_end: false,
    }

    const res = await cancelAddonMpSubscription(partnerId, "cart_abandonment")

    expect(res.success).toBe(true)
    expect(mockCancelMpPreapproval).toHaveBeenCalledTimes(1)
    expect(mockCancelMpPreapproval).toHaveBeenCalledWith("mp-bundle-1")
  })

  it("cancels add-on preapprovals immediately on Escalar upgrade and ignores late cancelled webhook echo", async () => {
    mockPartnerAddonsState[`${partnerId}:cart_abandonment`] = {
      partner_id: partnerId,
      addon_slug: "cart_abandonment",
      is_enabled: true,
      subscription_status: "active",
      mp_preapproval_id: "mp-bundle-1",
      current_period_end: futurePeriodEnd,
      cancel_at_period_end: false,
    }
    mockPartnerAddonsState[`${partnerId}:order_bump`] = {
      partner_id: partnerId,
      addon_slug: "order_bump",
      is_enabled: true,
      subscription_status: "active",
      mp_preapproval_id: "mp-bundle-1",
      current_period_end: futurePeriodEnd,
      cancel_at_period_end: false,
    }

    const res = await cancelPartnerAddonSubscriptionsForPlanInclusion(partnerId)

    expect(res.cancelledCount).toBe(2)
    expect(res.cancelledPreapprovalIds).toEqual(["mp-bundle-1"])
    expect(mockCancelMpPreapproval).toHaveBeenCalledTimes(1)
    expect(mockCancelMpPreapproval).toHaveBeenCalledWith("mp-bundle-1")
    expect(mockPartnerAddonsState[`${partnerId}:cart_abandonment`].is_enabled).toBe(true)
    expect(mockPartnerAddonsState[`${partnerId}:cart_abandonment`].mp_preapproval_id).toBeNull()

    // Simulate late Mercado Pago "cancelled" webhook echo
    await syncAddonSubscriptionFromMp({
      mpPreapprovalId: "mp-bundle-1",
      externalReference: `addon_bundle:${partnerId}`,
      mpStatus: "cancelled",
    })

    // Add-ons must remain enabled for the Escalar plan
    expect(mockPartnerAddonsState[`${partnerId}:cart_abandonment`].is_enabled).toBe(true)
    expect(mockPartnerAddonsState[`${partnerId}:order_bump`].is_enabled).toBe(true)
  })

  it("enforces plan eligibility for logistics add-ons (national_selling_pack on free, national_shipping on crescer)", async () => {
    const uniqueFreePartner = "22222222-2222-2222-2222-222222222222"
    mockPartnerPlanSlug = "free"

    const blockedOnFree = await createAddonMpSubscription(
      uniqueFreePartner,
      "national_shipping",
      "free@example.com",
    )
    expect(blockedOnFree.success).toBe(false)
    expect(blockedOnFree.error).toContain("19,90")

    const freeAddons = await getAllPartnerAddons(uniqueFreePartner, "free")
    expect(freeAddons.some((a) => a.slug === "national_selling_pack")).toBe(true)
    expect(freeAddons.some((a) => a.slug === "national_shipping")).toBe(false)

    const uniqueCrescerPartner = "33333333-3333-3333-3333-333333333333"
    mockPartnerPlanSlug = "crescer"

    const blockedOnCrescer = await createAddonMpSubscription(
      uniqueCrescerPartner,
      "national_selling_pack",
      "crescer@example.com",
    )
    expect(blockedOnCrescer.success).toBe(false)
    expect(blockedOnCrescer.error).toContain("9,90")

    const crescerAddons = await getAllPartnerAddons(uniqueCrescerPartner, "crescer")
    expect(crescerAddons.some((a) => a.slug === "national_shipping")).toBe(true)
    expect(crescerAddons.some((a) => a.slug === "national_selling_pack")).toBe(false)
  })

  it("grants Mercado Pago, SuperFrete and bumped limit floors for active national_selling_pack on free plan", async () => {
    const packPartner = "44444444-4444-4444-4444-444444444444"
    mockPartnerPlanSlug = "free"

    mockPartnerAddonsState[`${packPartner}:national_selling_pack`] = {
      partner_id: packPartner,
      addon_slug: "national_selling_pack",
      is_enabled: true,
      subscription_status: "active",
      mp_preapproval_id: "mp-pack-1",
      current_period_end: futurePeriodEnd,
      cancel_at_period_end: false,
    }

    expect(await hasMercadoPagoAccess(packPartner, "free")).toBe(true)
    expect(await hasSuperFreteAccess(packPartner, "free")).toBe(true)
    expect(await hasProductVariantsAccess(packPartner, "free")).toBe(true)
    expect(await hasProductVariantsAccess("55555555-5555-5555-5555-555555555555", "free")).toBe(false)
    expect(await getAddonLimitFloor(packPartner, "items", "free")).toBe(30)
    expect(await getAddonLimitFloor(packPartner, "monthly_orders", "free")).toBe(50)
    expect(await getAddonLimitFloor(packPartner, "images_per_item", "free")).toBe(5)
  })

  it("activates all add-ons and cancels standalone MP preapprovals when subscribing to Escalar", async () => {
    mockPartnerPlanSlug = "escalar"
    mockPartnerAddonsState[`${partnerId}:cart_abandonment`] = {
      partner_id: partnerId,
      addon_slug: "cart_abandonment",
      is_enabled: false,
      subscription_status: "none",
      mp_preapproval_id: null,
    }
    mockPartnerAddonsState[`${partnerId}:order_bump`] = {
      partner_id: partnerId,
      addon_slug: "order_bump",
      is_enabled: true,
      subscription_status: "active",
      mp_preapproval_id: "mp-standalone-1",
      current_period_end: futurePeriodEnd,
    }

    const res = await activateIncludedFeaturesForEscalar(partnerId)

    expect(res.cancelledPreapprovalIds).toEqual(["mp-standalone-1"])
    expect(mockCancelMpPreapproval).toHaveBeenCalledTimes(1)
    expect(mockCancelMpPreapproval).toHaveBeenCalledWith("mp-standalone-1")
    expect(res.activatedAddons).toHaveLength(6)
    expect(mockPartnerAddonsState[`${partnerId}:cart_abandonment`].is_enabled).toBe(true)
    expect(mockPartnerAddonsState[`${partnerId}:order_bump`].is_enabled).toBe(true)
    expect(mockPartnerAddonsState[`${partnerId}:national_selling_pack`].is_enabled).toBe(true)
    expect(mockPartnerAddonsState[`${partnerId}:national_shipping`].is_enabled).toBe(true)
  })

  it("deactivates Escalar add-ons, order_flow and delivery when plan ends to free (while keeping standalone paid add-ons)", async () => {
    mockPartnerPlanSlug = "free"
    mockPartnerOrderFlow = "dudit"
    mockDeliveryEnabled = true

    mockPartnerAddonsState[`${partnerId}:cart_abandonment`] = {
      partner_id: partnerId,
      addon_slug: "cart_abandonment",
      is_enabled: true,
      subscription_status: "none",
    }
    mockPartnerAddonsState[`${partnerId}:national_shipping`] = {
      partner_id: partnerId,
      addon_slug: "national_shipping",
      is_enabled: true,
      subscription_status: "none",
    }
    mockPartnerAddonsState[`${partnerId}:order_bump`] = {
      partner_id: partnerId,
      addon_slug: "order_bump",
      is_enabled: true,
      subscription_status: "active",
      mp_preapproval_id: "mp-paid-keep",
      current_period_end: futurePeriodEnd,
    }

    const res = await deactivateEscalarIncludedFeatures(partnerId, "free")

    expect(res.deactivatedAddons).toContain("cart_abandonment")
    expect(res.deactivatedAddons).toContain("national_shipping")
    expect(res.deactivatedAddons).not.toContain("order_bump")
    expect(res.disabledOrderFlow).toBe(true)
    expect(res.disabledDelivery).toBe(true)
    expect(mockPartnerAddonsState[`${partnerId}:cart_abandonment`].is_enabled).toBe(false)
    expect(mockPartnerAddonsState[`${partnerId}:national_shipping`].is_enabled).toBe(false)
    expect(mockPartnerAddonsState[`${partnerId}:order_bump`].is_enabled).toBe(true)
    expect(mockPartnerOrderFlow).toBe("whatsapp")
    expect(mockDeliveryEnabled).toBe(false)
  })

  it("keeps order_flow and local delivery intact when downgrading from Escalar to Crescer", async () => {
    mockPartnerPlanSlug = "crescer"
    mockPartnerOrderFlow = "dudit"
    mockDeliveryEnabled = true

    mockPartnerAddonsState[`${partnerId}:national_shipping`] = {
      partner_id: partnerId,
      addon_slug: "national_shipping",
      is_enabled: true,
      subscription_status: "none",
    }

    const res = await deactivateEscalarIncludedFeatures(partnerId, "crescer")

    expect(res.deactivatedAddons).toEqual(["national_shipping"])
    expect(res.disabledOrderFlow).toBe(false)
    expect(res.disabledDelivery).toBe(false)
    expect(mockPartnerOrderFlow).toBe("dudit")
    expect(mockDeliveryEnabled).toBe(true)
  })
})
