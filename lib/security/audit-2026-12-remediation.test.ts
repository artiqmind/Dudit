import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest } from "next/server"
import { sanitizeRichText } from "@/lib/security/rich-text-sanitizer"
import { readSpreadsheet, ImportReadError } from "@/lib/erp/import/reader"

// Mock server dependencies for route-level tests
const mockGetCurrentUser = vi.fn()
const mockRequirePartnerAccess = vi.fn()
const mockRequireAdminScope = vi.fn()
const mockCheckRateLimitForAPI = vi.fn()
const mockGetAdminClient = vi.fn()

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ get: vi.fn().mockReturnValue(undefined) }),
  headers: vi.fn().mockResolvedValue(new Headers()),
}))

vi.mock("@/lib/auth/server-user", () => ({
  getCurrentUser: (...args: any[]) => mockGetCurrentUser(...args),
}))

vi.mock("@/lib/auth/authorization", () => ({
  getCurrentUser: (...args: any[]) => mockGetCurrentUser(...args),
  requirePartnerAccess: (...args: any[]) => mockRequirePartnerAccess(...args),
  requireUser: async () => {
    const u = await mockGetCurrentUser()
    if (!u) throw new Error("Unauthorized")
    return u
  },
}))

vi.mock("@/lib/auth/admin-authorization", () => ({
  getAdminRole: vi.fn().mockResolvedValue(null),
  requireAdminScope: (...args: any[]) => mockRequireAdminScope(...args),
}))

vi.mock("@/lib/security/require-rate-limit", () => ({
  checkRateLimitForAPI: (...args: any[]) => mockCheckRateLimitForAPI(...args),
  requireRateLimit: vi.fn().mockResolvedValue({ success: true }),
  tryLocalRateLimitShortCircuit: vi.fn().mockReturnValue(true),
}))

vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: (...args: any[]) => mockGetAdminClient(...args),
}))

vi.mock("@/lib/services/integrations/bling/bling-integration", () => ({
  BLING_PROVIDER: "bling",
  processBlingWebhook: vi.fn().mockResolvedValue({ event: "stock.updated", affectedCount: 0 }),
}))

vi.mock("@/lib/services/integrations/tiny/tiny-integration", () => ({
  TINY_PROVIDER: "tiny",
  processTinyWebhook: vi.fn().mockResolvedValue({ event: "stock.updated", affectedCount: 0 }),
}))

vi.mock("@/lib/queue/dispatch", () => ({
  isQStashReadyForInternalJobs: () => false,
  enqueueBackgroundJob: vi.fn(),
}))

vi.mock("@/lib/monitoring/sentry", () => ({
  captureError: vi.fn(),
}))

vi.mock("@/lib/billing/audit", () => ({
  logBillingAudit: vi.fn(),
}))

describe("Security Audit 2026-12 Remediation Tests", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockCheckRateLimitForAPI.mockResolvedValue({ limited: false })
  })

  describe("CRIT-01: /api/moderation/check-image requires authentication", () => {
    it("returns 401 for unauthenticated requests", async () => {
      mockGetCurrentUser.mockResolvedValue(null)
      const { POST } = await import("@/app/api/moderation/check-image/route")
      const req = new NextRequest("http://localhost:3000/api/moderation/check-image", {
        method: "POST",
        body: JSON.stringify({ base64: "iVBORw0KGgo=" }),
        headers: { "Content-Type": "application/json" },
      })
      const res = await POST(req)
      expect(res.status).toBe(401)
    })

    it("returns 413 for oversized base64 payloads", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "user-123" })
      const { POST } = await import("@/app/api/moderation/check-image/route")
      const oversized = "A".repeat(15 * 1024 * 1024 + 10)
      const req = new NextRequest("http://localhost:3000/api/moderation/check-image", {
        method: "POST",
        body: JSON.stringify({ base64: oversized }),
        headers: { "Content-Type": "application/json" },
      })
      const res = await POST(req)
      expect(res.status).toBe(413)
    })
  })

  describe("CRIT-02: Bling & Tiny webhooks fail closed when token or secret is missing", () => {
    function makeIntegrationAdminMock(webhookSecret: string | null) {
      const chain: Record<string, any> = {}
      chain.select = vi.fn().mockReturnValue(chain)
      chain.eq = vi.fn().mockReturnValue(chain)
      chain.limit = vi.fn().mockReturnValue(chain)
      chain.update = vi.fn().mockReturnValue(chain)
      chain.maybeSingle = vi.fn().mockResolvedValue({
        data: {
          id: "int-1",
          partner_id: "partner-1",
          provider_slug: "bling",
          status: "connected",
          config: webhookSecret ? { webhook_secret: webhookSecret } : {},
          metadata: {},
        },
        error: null,
      })
      return { from: vi.fn().mockReturnValue(chain) }
    }

    it("rejects Bling webhook when token is omitted even if webhook_secret is configured", async () => {
      mockGetAdminClient.mockReturnValue(makeIntegrationAdminMock("super-secret-token"))
      const { POST } = await import("@/app/api/integrations/bling/webhook/route")
      const req = new Request("http://localhost:3000/api/integrations/bling/webhook?partnerId=partner-1", {
        method: "POST",
        body: JSON.stringify({ event: "stock.updated", data: {} }),
        headers: { "Content-Type": "application/json" },
      })
      const res = await POST(req)
      expect(res.status).toBe(401)
    })

    it("rejects Bling webhook when webhook_secret is not configured (fail closed)", async () => {
      mockGetAdminClient.mockReturnValue(makeIntegrationAdminMock(null))
      const { POST } = await import("@/app/api/integrations/bling/webhook/route")
      const req = new Request("http://localhost:3000/api/integrations/bling/webhook?partnerId=partner-1&token=any", {
        method: "POST",
        body: JSON.stringify({ event: "stock.updated", data: {} }),
        headers: { "Content-Type": "application/json" },
      })
      const res = await POST(req)
      expect(res.status).toBe(401)
    })

    it("rejects Tiny webhook when token is omitted even if webhook_secret is configured", async () => {
      mockGetAdminClient.mockReturnValue(makeIntegrationAdminMock("tiny-secret"))
      const { POST } = await import("@/app/api/integrations/tiny/webhook/route")
      const req = new Request("http://localhost:3000/api/integrations/tiny/webhook?partnerId=partner-1", {
        method: "POST",
        body: JSON.stringify({ tipo: "estoque" }),
        headers: { "Content-Type": "application/json" },
      })
      const res = await POST(req)
      expect(res.status).toBe(401)
    })
  })

  describe("CRIT-06: Legacy .xls rejected (vulnerable xlsx@0.18.5 removed from runtime)", () => {
    it("throws ImportReadError when given a .xls file", async () => {
      const dummyBuffer = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]).buffer
      await expect(readSpreadsheet(dummyBuffer, "legacy.xls")).rejects.toThrow(ImportReadError)
    })
  })

  describe("CRIT-08: SaaS billing payment status mutation restricted to platform billing admins", () => {
    it("blocks non-admin partner users from self-approving billing payments", async () => {
      mockGetCurrentUser.mockResolvedValue({ id: "partner-user-1" })
      mockRequireAdminScope.mockRejectedValue(new Error("Forbidden: admin required"))
      const chain: Record<string, any> = {}
      chain.select = vi.fn().mockReturnValue(chain)
      chain.eq = vi.fn().mockReturnValue(chain)
      chain.maybeSingle = vi.fn().mockResolvedValue({
        data: { id: "pay-1", billing_purchases: { partner_id: "partner-1" } },
        error: null,
      })
      mockGetAdminClient.mockReturnValue({ from: vi.fn().mockReturnValue(chain) })

      const { updatePaymentStatusAction } = await import("@/app/actions/billing/payments")
      await expect(updatePaymentStatusAction("pay-1", "approved")).rejects.toThrow("Forbidden")
      expect(mockRequireAdminScope).toHaveBeenCalledWith("billing_control", "admin")
    })
  })

  describe("MED-07: sanitizeRichText strips UI-redressing CSS and enforces rel=noopener noreferrer", () => {
    it("strips position:fixed, z-index, and background-image url() from inline styles", () => {
      const dirty = `<div style="position: fixed; z-index: 9999; background-image: url(https://evil.test/x.png); color: red;">Hello</div>`
      const clean = sanitizeRichText(dirty)
      expect(clean).not.toMatch(/position\s*:/i)
      expect(clean).not.toMatch(/z-index\s*:/i)
      expect(clean).not.toMatch(/background-image\s*:/i)
      expect(clean).not.toMatch(/url\s*\(/i)
      expect(clean).toContain("Hello")
    })

    it("adds rel=\"noopener noreferrer\" to target=\"_blank\" links", () => {
      const dirty = `<a href="https://example.com" target="_blank">Link</a>`
      const clean = sanitizeRichText(dirty)
      expect(clean).toContain('rel="noopener noreferrer"')
    })
  })

  describe("Phase 2 Regressions: R2 Key Ownership, Account Oracle & Financial CSRF", () => {
    it("validateKeyOwnership rejects traversal and encoded traversal sequences", async () => {
      const { validateKeyOwnership } = await import("@/lib/r2/server")
      expect(validateKeyOwnership("users/u1/products/a.webp", "u1")).toBe(true)
      expect(validateKeyOwnership("users/u1/../u2/secret.pdf", "u1")).toBe(false)
      expect(validateKeyOwnership("users/u1/%2e%2e/u2/secret.pdf", "u1")).toBe(false)
      expect(validateKeyOwnership("users/u1\\products\\a.webp", "u1")).toBe(false)
      expect(validateKeyOwnership("users/u2/products/a.webp", "u1")).toBe(false)
    })

    it("checkUserDeletionStatusAction returns false when unauthenticated or querying another userId", async () => {
      mockGetCurrentUser.mockResolvedValue(null)
      const { checkUserDeletionStatusAction } = await import("@/app/actions/shared/account")
      expect(await checkUserDeletionStatusAction("victim-uuid")).toEqual({ isDeleting: false })

      mockGetCurrentUser.mockResolvedValue({ id: "attacker-uuid" })
      expect(await checkUserDeletionStatusAction("victim-uuid")).toEqual({ isDeleting: false })
    })

    it("financial POST routes reject requests missing valid CSRF token with 403", async () => {
      const { POST: cancelDeposit } = await import("@/app/api/orders/cancel-deposit/route")
      const { POST: retryPayment } = await import("@/app/api/orders/retry-payment/route")
      const { POST: syncStatus } = await import("@/app/api/orders/sync-payment-status/route")

      const makeReq = (url: string) =>
        new NextRequest(url, {
          method: "POST",
          body: JSON.stringify({ orderId: "00000000-0000-4000-8000-000000000001" }),
          headers: { "Content-Type": "application/json" },
        })

      expect((await cancelDeposit(makeReq("http://localhost:3000/api/orders/cancel-deposit"))).status).toBe(403)
      expect((await retryPayment(makeReq("http://localhost:3000/api/orders/retry-payment"))).status).toBe(403)
      expect((await syncStatus(makeReq("http://localhost:3000/api/orders/sync-payment-status"))).status).toBe(403)
    })
  })

  describe("Phase 3 Red Team Adversarial & Concurrency Verification", () => {
    it("CRIT-P3-01: blocks ILIKE wildcard injection (%%%%%%) in getServiceOrderByTokenAction & rejectPublicServiceOrderAction", async () => {
      const fromSpy = vi.fn()
      mockGetAdminClient.mockReturnValue({ from: fromSpy })
      const { getServiceOrderByTokenAction, rejectPublicServiceOrderAction } = await import(
        "@/app/actions/erp/service-orders"
      )

      const res1 = await getServiceOrderByTokenAction("%%%%%%")
      expect(res1.success).toBe(false)
      expect(fromSpy).not.toHaveBeenCalled()

      const res2 = await rejectPublicServiceOrderAction("%%%%%%", "spam")
      expect(res2.success).toBe(false)
      expect(fromSpy).not.toHaveBeenCalled()
    })

    it("HIGH-P3-02: /api/r2/presigned-url rejects text/xml and application/xml (prevents R2 Stored XSS)", async () => {
      vi.stubEnv("CLOUDFLARE_R2_ACCESS_KEY_ID", "test-ak")
      vi.stubEnv("CLOUDFLARE_R2_SECRET_ACCESS_KEY", "test-sk")
      vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "test-acct")
      vi.stubEnv("CLOUDFLARE_R2_BUCKET_NAME", "test-bucket")
      mockGetCurrentUser.mockResolvedValue({ id: "user-123" })
      const { POST } = await import("@/app/api/r2/presigned-url/route")

      const reqXml = new NextRequest("http://localhost:3000/api/r2/presigned-url", {
        method: "POST",
        body: JSON.stringify({ filename: "xss.xml", contentType: "text/xml", fileSize: 256 }),
        headers: { "Content-Type": "application/json" },
      })
      const resXml = await POST(reqXml)
      expect(resXml.status).toBe(400)

      const reqAppXml = new NextRequest("http://localhost:3000/api/r2/presigned-url", {
        method: "POST",
        body: JSON.stringify({ filename: "xss.xml", contentType: "application/xml", fileSize: 256 }),
        headers: { "Content-Type": "application/json" },
      })
      const resAppXml = await POST(reqAppXml)
      expect(resAppXml.status).toBe(400)
    })

    it("MED-P3-01: proxy.ts attaches security headers on /institucional/* and /r/* fast-path routes", async () => {
      const { proxy } = await import("@/proxy")
      const resInst = await proxy(new NextRequest("https://dudit.com.br/institucional/sobre"))
      expect(resInst.headers.get("X-Frame-Options")).toBe("DENY")
      expect(resInst.headers.get("X-Content-Type-Options")).toBe("nosniff")
      expect(resInst.headers.get("Strict-Transport-Security")).toContain("max-age=63072000")

      const resRef = await proxy(new NextRequest("https://dudit.com.br/r/CODE123"))
      expect(resRef.headers.get("X-Frame-Options")).toBe("DENY")
      expect(resRef.headers.get("X-Content-Type-Options")).toBe("nosniff")
    })
  })
})
