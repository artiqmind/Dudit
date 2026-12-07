import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { getSupabaseSecretKey, getSupabaseSecretKeyCandidates } from "./secret-key"
import { issuePaymentQuote, verifyPaymentQuote } from "@/lib/mercadopago/payment-quote"

describe("Supabase Secret Key migration helper", () => {
  const originalSecretKey = process.env.SUPABASE_SECRET_KEY
  const originalServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  beforeEach(() => {
    delete process.env.SUPABASE_SECRET_KEY
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
  })

  afterEach(() => {
    if (originalSecretKey === undefined) {
      delete process.env.SUPABASE_SECRET_KEY
    } else {
      process.env.SUPABASE_SECRET_KEY = originalSecretKey
    }

    if (originalServiceRoleKey === undefined) {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY
    } else {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceRoleKey
    }
  })

  it("prefers SUPABASE_SECRET_KEY when both keys are set", () => {
    process.env.SUPABASE_SECRET_KEY = "sb_secret_new_key"
    process.env.SUPABASE_SERVICE_ROLE_KEY = "eyJ.legacy.jwt"

    expect(getSupabaseSecretKey()).toBe("sb_secret_new_key")
    expect(getSupabaseSecretKeyCandidates()).toEqual([
      "sb_secret_new_key",
      "eyJ.legacy.jwt",
    ])
  })

  it("falls back to SUPABASE_SERVICE_ROLE_KEY when SUPABASE_SECRET_KEY is absent", () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = "eyJ.legacy.jwt"

    expect(getSupabaseSecretKey()).toBe("eyJ.legacy.jwt")
    expect(getSupabaseSecretKeyCandidates()).toEqual(["eyJ.legacy.jwt"])
  })

  it("returns undefined / empty array when neither key is configured", () => {
    expect(getSupabaseSecretKey()).toBeUndefined()
    expect(getSupabaseSecretKeyCandidates()).toEqual([])
  })

  it("verifies in-flight payment quotes signed with legacy key during rotation", () => {
    // 1. Quote issued before rotation (only legacy key present)
    process.env.SUPABASE_SERVICE_ROLE_KEY = "eyJ.legacy.jwt"
    const legacyQuote = issuePaymentQuote({
      userId: "user-1",
      partnerId: "partner-1",
      maxAmount: 150.5,
      orderId: "order-1",
    })

    // 2. Rotation window: new secret key added alongside legacy key
    process.env.SUPABASE_SECRET_KEY = "sb_secret_new_key"
    const verifyLegacy = verifyPaymentQuote(legacyQuote, {
      userId: "user-1",
      partnerId: "partner-1",
      amount: 150.5,
      orderId: "order-1",
    })
    expect(verifyLegacy.valid).toBe(true)

    // 3. New quotes are signed with SUPABASE_SECRET_KEY and remain valid after legacy key is removed
    const newQuote = issuePaymentQuote({
      userId: "user-1",
      partnerId: "partner-1",
      maxAmount: 200,
      orderId: "order-2",
    })
    delete process.env.SUPABASE_SERVICE_ROLE_KEY

    const verifyNew = verifyPaymentQuote(newQuote, {
      userId: "user-1",
      partnerId: "partner-1",
      amount: 200,
      orderId: "order-2",
    })
    expect(verifyNew.valid).toBe(true)
  })
})
