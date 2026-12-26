import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers({ "x-dudit-request-id": "req-test-123" })),
}))

import { getEventLoopDelaySnapshot, getRailwayReplicaId } from "./runtime-metrics"
import { createRequestLatencyTracker } from "./request-trace"
import { createSupabasePerformanceFetch } from "@/lib/supabase/performance-fetch"

describe("observability runtime metrics & latency tracker", () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    process.env = { ...originalEnv }
  })

  it("returns a safe Event Loop delay snapshot before loop starts", () => {
    const snap = getEventLoopDelaySnapshot()
    expect(snap).toEqual({ meanMs: 0, p95Ms: 0, p99Ms: 0, maxMs: 0 })
  })

  it("resolves Railway replica id from environment variables", () => {
    process.env.RAILWAY_REPLICA_ID = "replica-abc"
    expect(getRailwayReplicaId()).toBe("replica-abc")
  })

  it("logs structured [DUDIT_SLOW_REQUEST] when request exceeds threshold without PII", async () => {
    process.env.DUDIT_SLOW_REQUEST_MS = "1"
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const tracker = createRequestLatencyTracker("/api/orders?token=secret123", "POST")
    await tracker.measure("supabase", async () => {
      await new Promise((r) => setTimeout(r, 5))
    })
    await tracker.finish(200)

    expect(warnSpy).toHaveBeenCalledTimes(1)
    const [prefix, jsonPayload] = warnSpy.mock.calls[0]
    expect(prefix).toBe("[DUDIT_SLOW_REQUEST]")
    const parsed = JSON.parse(String(jsonPayload))
    expect(parsed.requestId).toBe("req-test-123")
    expect(parsed.endpoint).toBe("/api/orders")
    expect(String(jsonPayload)).not.toContain("secret123")
    expect(parsed.method).toBe("POST")
    expect(parsed.status).toBe(200)
    expect(parsed.totalMs).toBeGreaterThanOrEqual(1)
    expect(parsed.supabaseMs).toBeGreaterThanOrEqual(1)
  })

  it("does not log fast requests when sampling is 0 and trace is off", async () => {
    process.env.DUDIT_SLOW_REQUEST_MS = "60000"
    process.env.DUDIT_REQUEST_TRACE = "false"
    process.env.DUDIT_REQUEST_TRACE_SAMPLE_RATE = "0"
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {})

    const tracker = createRequestLatencyTracker("/api/health", "GET")
    await tracker.finish(200)

    expect(warnSpy).not.toHaveBeenCalled()
    expect(infoSpy).not.toHaveBeenCalled()
  })

  it("attaches timeout signal and logs slow Supabase calls", async () => {
    process.env.DUDIT_SUPABASE_WARN_MS = "100"
    process.env.DUDIT_SUPABASE_FETCH_TIMEOUT_MS = "5000"
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    let now = 1000
    vi.spyOn(performance, "now").mockImplementation(() => now)
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      expect(init?.signal).toBeDefined()
      now += 250
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-length": "11" },
      })
    })

    const perfFetch = createSupabasePerformanceFetch("test-client")
    const res = await perfFetch("https://example.supabase.co/rest/v1/products?apikey=secret", {})
    expect(res.status).toBe(200)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy).toHaveBeenCalledTimes(1)
    const [prefix, payload] = warnSpy.mock.calls[0]
    expect(prefix).toBe("[DUDIT_SLOW_SUPABASE]")
    expect(String(payload)).not.toContain("secret")
    expect(JSON.parse(String(payload)).endpoint).toBe("rest/products")
  })
})
