import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"

// --- Mocks for Phase 3.5 security hardening tests ---
const mockRedisStore = new Map<string, number>()

vi.mock("@/lib/redis", () => ({
  redis: {
    incr: vi.fn(async (key: string) => {
      const next = (mockRedisStore.get(key) ?? 0) + 1
      mockRedisStore.set(key, next)
      return next
    }),
    decr: vi.fn(async (key: string) => {
      const next = (mockRedisStore.get(key) ?? 0) - 1
      mockRedisStore.set(key, next)
      return next
    }),
    set: vi.fn(async (key: string, val: any) => {
      mockRedisStore.set(key, Number(val))
      return "OK"
    }),
    expire: vi.fn(async () => 1),
    get: vi.fn(async (key: string) => mockRedisStore.get(key) ?? null),
  },
}))

const mockGetCurrentUser = vi.fn()
const mockGetAccountBlockReason = vi.fn()
const mockRequirePartnerAccess = vi.fn()
const mockRequireAdminScope = vi.fn()
const mockRequireAdmin = vi.fn()
const mockRequireSuperAdmin = vi.fn()
const mockRequireStepUp = vi.fn()
const mockUpdateMaintenanceConfig = vi.fn()
const mockDispatchMaintenanceBroadcast = vi.fn()

vi.mock("@/lib/auth/server-user", () => ({
  getCurrentUser: () => mockGetCurrentUser(),
}))

vi.mock("@/lib/auth/ban-check", () => ({
  getAccountBlockReason: (userId: string) => mockGetAccountBlockReason(userId),
  getCachedBanStatus: () => async () => false,
  invalidateBanCache: vi.fn(),
  invalidateAccountDeletionCache: vi.fn(),
}))

vi.mock("@/lib/auth/authorization", async () => {
  class AuthError extends Error {
    statusCode: number
    constructor(message: string, statusCode: number) {
      super(message)
      this.statusCode = statusCode
    }
  }
  class ForbiddenError extends AuthError {
    constructor(message = "Acesso negado") {
      super(message, 403)
    }
  }
  return {
    AuthError,
    ForbiddenError,
    getCurrentUser: () => mockGetCurrentUser(),
    requirePartnerAccess: (...args: any[]) => mockRequirePartnerAccess(...args),
  }
})

vi.mock("@/lib/auth/admin-authorization", () => ({
  requireAdminScope: (...args: any[]) => mockRequireAdminScope(...args),
  requireAdmin: (...args: any[]) => mockRequireAdmin(...args),
  requireSuperAdmin: (...args: any[]) => mockRequireSuperAdmin(...args),
}))

vi.mock("@/lib/admin/step-up-auth", () => ({
  requireStepUp: (...args: any[]) => mockRequireStepUp(...args),
}))

vi.mock("@/lib/security/require-rate-limit", () => ({
  requireRateLimit: vi.fn(async () => ({ success: true })),
}))

vi.mock("@/lib/security/csrf-middleware", () => ({
  withCSRFProtection: (handler: any) => handler,
}))

vi.mock("@/lib/services/system-settings.service", () => ({
  getMaintenanceConfig: vi.fn(),
  updateMaintenanceConfig: (...args: any[]) => mockUpdateMaintenanceConfig(...args),
  getGlobalAnnouncementConfig: vi.fn(),
  updateGlobalAnnouncementConfig: vi.fn(),
  dispatchMaintenanceBroadcast: (...args: any[]) => mockDispatchMaintenanceBroadcast(...args),
}))

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}))

vi.mock("@/lib/security/audit-logger", () => ({
  auditLog: vi.fn(async () => {}),
}))

const mockReferralUpdateChain = {
  eqCalls: [] as Array<[string, any]>,
  lteCalls: [] as Array<[string, any]>,
  inCalls: [] as Array<[string, any]>,
}

vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: () => ({
    from: (table: string) => {
      if (table === "referral_commissions") {
        const builder: any = {
          update: () => builder,
          eq: (col: string, val: any) => {
            mockReferralUpdateChain.eqCalls.push([col, val])
            return builder
          },
          lte: (col: string, val: any) => {
            mockReferralUpdateChain.lteCalls.push([col, val])
            return builder
          },
          in: (col: string, val: any) => {
            mockReferralUpdateChain.inCalls.push([col, val])
            return builder
          },
          select: async () => ({ data: [{ id: "comm-1" }], error: null }),
        }
        return builder
      }
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
      }
    },
  }),
}))

describe("Phase 3.5 Security Hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRedisStore.clear()
    mockReferralUpdateChain.eqCalls = []
    mockReferralUpdateChain.lteCalls = []
    mockReferralUpdateChain.inCalls = []
  })

  describe("1. Atomic AI Daily Quota Reservation (TOCTOU fix)", () => {
    it("allows only up to limit under 20 concurrent reservations and keeps counter exact", async () => {
      const { reserveAiDailyQuota } = await import("@/lib/services/ai-generator.service")
      const key = "ai:rate_limit:partner-1:2026-12-22"

      const results = await Promise.all(
        Array.from({ length: 20 }, () => reserveAiDailyQuota(key, 3))
      )

      const granted = results.filter(Boolean).length
      const rejected = results.filter((r) => !r).length

      expect(granted).toBe(3)
      expect(rejected).toBe(17)
      expect(mockRedisStore.get(key)).toBe(3)
    })

    it("releases reserved quota on failure and clamps counter at zero", async () => {
      const { reserveAiDailyQuota, releaseAiDailyQuota } = await import("@/lib/services/ai-generator.service")
      const key = "ai:rate_limit:partner-2:2026-12-22"

      expect(await reserveAiDailyQuota(key, 1)).toBe(true)
      expect(await reserveAiDailyQuota(key, 1)).toBe(false)

      await releaseAiDailyQuota(key)
      expect(mockRedisStore.get(key)).toBe(0)

      // Extra release must not go negative
      await releaseAiDailyQuota(key)
      expect(mockRedisStore.get(key)).toBe(0)

      // Slot can now be reserved again
      expect(await reserveAiDailyQuota(key, 1)).toBe(true)
    })

    it("rejects limit <= 0 without touching Redis", async () => {
      const { reserveAiDailyQuota } = await import("@/lib/services/ai-generator.service")
      const key = "ai:rate_limit:free-partner:2026-12-22"
      expect(await reserveAiDailyQuota(key, 0)).toBe(false)
      expect(mockRedisStore.has(key)).toBe(false)
    })
  })

  describe("2. Centralized Banned / Account-Deleting API Guard", () => {
    it("returns 401 when unauthenticated", async () => {
      mockGetCurrentUser.mockResolvedValue(null)
      const { requireActiveApiUser } = await import("@/lib/auth/api-auth")
      const res = await requireActiveApiUser()
      expect(res.user).toBeNull()
      expect(res.errorResponse?.status).toBe(401)
    })

    it("returns 403 when user is banned even with valid JWT", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-banned" })
      mockGetAccountBlockReason.mockResolvedValue("banned")
      const { requireActiveApiUser } = await import("@/lib/auth/api-auth")
      const res = await requireActiveApiUser()
      expect(res.user).toBeNull()
      expect(res.errorResponse?.status).toBe(403)
    })

    it("returns 403 when user account is in deletion process", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-deleting" })
      mockGetAccountBlockReason.mockResolvedValue("deleting")
      const { requireActiveApiUser } = await import("@/lib/auth/api-auth")
      const res = await requireActiveApiUser()
      expect(res.user).toBeNull()
      expect(res.errorResponse?.status).toBe(403)
    })

    it("returns active user when not blocked", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-active" })
      mockGetAccountBlockReason.mockResolvedValue(null)
      const { requireActiveApiUser } = await import("@/lib/auth/api-auth")
      const res = await requireActiveApiUser()
      expect(res.user?.id).toBe("user-active")
      expect(res.errorResponse).toBeNull()
    })
  })

  describe("3. AI Generate Product Details Input Bounds & Active Account Check", () => {
    it("rejects banned user with 403 and oversized title/images with 400", async () => {
      const { POST } = await import("@/app/api/ai/generate-product-details/route")

      // Banned user -> 403
      mockGetCurrentUser.mockResolvedValue({ id: "banned-1" })
      mockGetAccountBlockReason.mockResolvedValue("banned")
      const bannedReq = new NextRequest("http://localhost:3000/api/ai/generate-product-details", {
        method: "POST",
        body: JSON.stringify({ title: "Camiseta", partnerId: "p-1" }),
      })
      const bannedRes = await POST(bannedReq)
      expect(bannedRes.status).toBe(403)

      // Oversized title -> 400
      mockGetCurrentUser.mockResolvedValue({ id: "active-1" })
      mockGetAccountBlockReason.mockResolvedValue(null)
      const longTitleReq = new NextRequest("http://localhost:3000/api/ai/generate-product-details", {
        method: "POST",
        body: JSON.stringify({ title: "A".repeat(301), partnerId: "p-1" }),
      })
      const longTitleRes = await POST(longTitleReq)
      expect(longTitleRes.status).toBe(400)

      // Too many images (> 5) -> 400
      mockRequirePartnerAccess.mockResolvedValue(undefined)
      const tooManyImgsReq = new NextRequest("http://localhost:3000/api/ai/generate-product-details", {
        method: "POST",
        body: JSON.stringify({
          title: "Camiseta",
          partnerId: "p-1",
          images: Array.from({ length: 6 }, () => ({ base64: "abc", mimeType: "image/png" })),
        }),
      })
      const tooManyImgsRes = await POST(tooManyImgsReq)
      expect(tooManyImgsRes.status).toBe(400)
    })
  })

  describe("4. Admin Step-Up Auth & Referral Fraud Guard", () => {
    it("blocks updateMaintenanceModeAdminAction and sendMaintenanceBroadcastAdminAction without valid step-up", async () => {
      mockRequireAdminScope.mockResolvedValue({ userId: "admin-1" })
      mockRequireStepUp.mockRejectedValue(new Error("Token de autenticação adicional inválido"))

      const { updateMaintenanceModeAdminAction, sendMaintenanceBroadcastAdminAction } = await import(
        "@/app/actions/admin/system"
      )

      const maintRes = await updateMaintenanceModeAdminAction({ enabled: true }, "")
      expect(maintRes.success).toBe(false)
      expect(mockUpdateMaintenanceConfig).not.toHaveBeenCalled()

      const broadcastRes = await sendMaintenanceBroadcastAdminAction({
        title: "Aviso",
        message: "Teste",
        targetAudience: "all",
        sendPush: true,
        sendInApp: true,
        stepUpToken: "",
      })
      expect(broadcastRes.success).toBe(false)
      expect(mockDispatchMaintenanceBroadcast).not.toHaveBeenCalled()
    })

    it("blocks toggleStoreManualVerificationAction without valid step-up", async () => {
      mockRequireSuperAdmin.mockResolvedValue({ userId: "super-1" })
      mockRequireStepUp.mockRejectedValue(new Error("Token de autenticação adicional inválido"))

      const { toggleStoreManualVerificationAction } = await import(
        "@/app/actions/admin/store-verification"
      )

      const res = await toggleStoreManualVerificationAction({
        storeId: "store-1",
        verified: true,
        stepUpToken: "invalid",
      })
      expect(res.success).toBe(false)
    })

    it("enforces step-up AND fraud_flag=false + available_at<=now even when explicit commissionIds are passed", async () => {
      mockRequireAdmin.mockResolvedValue({ userId: "admin-1" })
      mockRequireStepUp.mockResolvedValue(undefined)

      const { adminMarkReferralCommissionsPaidAction } = await import("@/app/actions/admin/referrals")

      const res = await adminMarkReferralCommissionsPaidAction({
        commissionIds: ["comm-1"],
        stepUpToken: "a".repeat(64),
      })

      expect(res.success).toBe(true)
      expect(mockRequireStepUp).toHaveBeenCalledWith("admin-1", "a".repeat(64))
      expect(mockReferralUpdateChain.eqCalls).toContainEqual(["fraud_flag", false])
      expect(mockReferralUpdateChain.lteCalls.some(([col]) => col === "available_at")).toBe(true)
    })
  })
})
