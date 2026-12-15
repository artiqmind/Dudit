import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("@/lib/secure-logger", () => ({
  SecureLogger: {
    error: vi.fn(),
    warn: vi.fn(),
    info: vi.fn(),
  },
}))

import {
  CloudflareEmailService,
  CLOUDFLARE_DEFAULT_FROM_EMAIL,
  CLOUDFLARE_DEFAULT_TO_EMAIL,
  isCloudflareEmailConfigured,
} from "./cloudflare-email.service"

describe("CloudflareEmailService", () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    vi.restoreAllMocks()
    process.env.CLOUDFLARE_ACCOUNT_ID = "acc-test-123"
    process.env.CLOUDFLARE_EMAIL_API_TOKEN = "cf-token-xyz"
  })

  afterEach(() => {
    process.env = { ...originalEnv }
  })

  it("reports configured state based on accountId and apiToken", () => {
    expect(isCloudflareEmailConfigured()).toBe(true)
    delete process.env.CLOUDFLARE_EMAIL_API_TOKEN
    expect(isCloudflareEmailConfigured()).toBe(false)
  })

  it("skips gracefully when env vars are missing", async () => {
    delete process.env.CLOUDFLARE_EMAIL_API_TOKEN
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    const res = await CloudflareEmailService.sendEmail({
      subject: "Teste",
      text: "Corpo",
    })

    expect(res.success).toBe(false)
    expect(res.skipped).toBe(true)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("sends POST to Cloudflare Email Sending REST API with reply_to in snake_case", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true }), { status: 200 })
    )

    const res = await CloudflareEmailService.sendEmail({
      fromName: "Dudit Suporte",
      replyTo: { address: "cliente@exemplo.com", name: "Maria" },
      subject: "[#DUD-20261215-1234] Dúvida — Maria",
      html: "<p>Olá</p>",
      text: "Olá",
    })

    expect(res.success).toBe(true)
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    const [url, init] = fetchSpy.mock.calls[0]
    expect(url).toBe("https://api.cloudflare.com/client/v4/accounts/acc-test-123/email/sending/send")
    expect(init?.method).toBe("POST")
    expect(init?.headers).toEqual({
      Authorization: "Bearer cf-token-xyz",
      "Content-Type": "application/json",
    })

    const body = JSON.parse(String(init?.body))
    expect(body).toEqual({
      from: { address: CLOUDFLARE_DEFAULT_FROM_EMAIL, name: "Dudit Suporte" },
      to: CLOUDFLARE_DEFAULT_TO_EMAIL,
      reply_to: { address: "cliente@exemplo.com", name: "Maria" },
      subject: "[#DUD-20261215-1234] Dúvida — Maria",
      html: "<p>Olá</p>",
      text: "Olá",
    })
  })

  it("returns failure without throwing when Cloudflare API returns error status", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Forbidden", { status: 403 })
    )

    const res = await CloudflareEmailService.sendEmail({
      subject: "Teste erro",
      text: "Corpo",
    })

    expect(res.success).toBe(false)
    expect(res.statusCode).toBe(403)
  })
})
