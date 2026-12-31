import { describe, expect, it } from "vitest"
import { NOTIFICATION_TYPES } from "./types"
import {
  NOTIFICATION_CATEGORIES,
  getPreferenceStorageKey,
  isValidNotificationPreferenceKey,
} from "./preferences-types"

describe("notification preferences categories", () => {
  it("covers every notification type in at least one category", () => {
    const covered = new Set(
      Object.values(NOTIFICATION_CATEGORIES).flatMap((category) => category.types),
    )

    for (const type of NOTIFICATION_TYPES) {
      expect(covered.has(type)).toBe(true)
    }
  })

  it("never collides storage keys across different categories", () => {
    const seen = new Map<string, string>()

    for (const category of Object.values(NOTIFICATION_CATEGORIES)) {
      for (const type of category.types) {
        const key = getPreferenceStorageKey(type, category.audience)
        expect(seen.has(key)).toBe(false)
        seen.set(key, category.key)
      }
    }
  })

  it("exposes exactly 4 customer categories without a separate subscriptions block", () => {
    const customerCategories = Object.values(NOTIFICATION_CATEGORIES).filter(
      (c) => c.audience === "customer",
    )
    expect(customerCategories.map((c) => c.key)).toEqual([
      "orders",
      "appointments",
      "reminders",
      "platform",
    ])
  })

  it("only offers WhatsApp channel on customer categories that support it", () => {
    for (const category of Object.values(NOTIFICATION_CATEGORIES)) {
      if (category.audience !== "customer" || category.key === "platform") {
        expect(category.channels).toEqual(["push"])
      } else {
        expect(category.channels).toEqual(["push", "whatsapp"])
      }
    }
  })

  it("validates base and seller-scoped preference keys", () => {
    expect(isValidNotificationPreferenceKey("order_created")).toBe(true)
    expect(isValidNotificationPreferenceKey("seller:order_created")).toBe(true)
    expect(isValidNotificationPreferenceKey("driver:order_created")).toBe(false)
    expect(isValidNotificationPreferenceKey("seller:unknown_type")).toBe(false)
    expect(isValidNotificationPreferenceKey("unknown_type")).toBe(false)
  })
})
