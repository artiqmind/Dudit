import "server-only"
import { headers } from "next/headers"

async function currentRequestId(): Promise<string | null> {
  try {
    const requestHeaders = await headers()
    return requestHeaders.get("x-dudit-request-id") || null
  } catch {
    return null
  }
}

const DEFAULT_SUPABASE_FETCH_TIMEOUT_MS = 15_000
const DEFAULT_SUPABASE_WARN_MS = 1_500

function getSupabaseFetchTimeoutMs(): number {
  const parsed = Number(process.env.DUDIT_SUPABASE_FETCH_TIMEOUT_MS)
  return Number.isFinite(parsed) && parsed >= 1_000 ? parsed : DEFAULT_SUPABASE_FETCH_TIMEOUT_MS
}

function getSupabaseWarnMs(): number {
  const parsed = Number(process.env.DUDIT_SUPABASE_WARN_MS)
  return Number.isFinite(parsed) && parsed >= 100 ? parsed : DEFAULT_SUPABASE_WARN_MS
}

function extractSafeEndpoint(input: RequestInfo | URL): string {
  const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
  try {
    const url = new URL(rawUrl)
    return url.pathname.replace(/^\/rest\/v1\//, "rest/")
  } catch {
    return "unknown"
  }
}

/**
 * Adds low-overhead timing and bounded timeout protection to Supabase HTTP
 * calls without logging query strings, headers, tokens, or response bodies.
 *
 * Enable full tracing with DUDIT_SUPABASE_TRACE=1. Production stays quiet
 * except for slow calls exceeding DUDIT_SUPABASE_WARN_MS (default 1500ms).
 */
export function createSupabasePerformanceFetch(label: string): typeof fetch {
  return async (input, init) => {
    const startedAt = performance.now()
    const timeoutMs = getSupabaseFetchTimeoutMs()
    const timeoutSignal = AbortSignal.timeout(timeoutMs)
    const signal = init?.signal && typeof AbortSignal.any === "function"
      ? AbortSignal.any([init.signal, timeoutSignal])
      : (init?.signal ?? timeoutSignal)

    let response: Response
    try {
      response = await fetch(input, { ...init, signal })
    } catch (error) {
      const elapsedMs = Math.round(performance.now() - startedAt)
      const errorType = error && typeof error === "object" && "name" in error ? String(error.name) : "Error"
      const endpoint = extractSafeEndpoint(input)
      if (process.env.DUDIT_SUPABASE_TRACE === "1" || process.env.DUDIT_REQUEST_TRACE === "true") {
        const requestId = await currentRequestId()
        if (requestId) {
          console.warn(`[DUDIT_TRACE] request=${requestId} phase=supabase.fetch elapsedMs=${elapsedMs} client=${label} endpoint=${endpoint} status=network_error errorType=${errorType}`)
        }
      } else if (elapsedMs >= getSupabaseWarnMs() || errorType === "TimeoutError") {
        const requestId = await currentRequestId()
        console.warn("[DUDIT_SLOW_SUPABASE]", JSON.stringify({
          requestId,
          client: label,
          endpoint,
          elapsedMs,
          status: "network_error",
          errorType,
        }))
      }
      throw error
    }
    const elapsedMs = Math.round(performance.now() - startedAt)
    const traceEnabled = process.env.DUDIT_SUPABASE_TRACE === "1" || process.env.DUDIT_REQUEST_TRACE === "true"
    const slowThresholdMs = Number(process.env.DUDIT_SUPABASE_SLOW_MS || 250)
    const prodWarnMs = getSupabaseWarnMs()

    if (traceEnabled || elapsedMs >= prodWarnMs || (process.env.NODE_ENV !== "production" && elapsedMs >= slowThresholdMs)) {
      const endpoint = extractSafeEndpoint(input)
      const contentLength = response.headers.get("content-length")
      if (traceEnabled) {
        const requestId = await currentRequestId()
        if (requestId) {
          console.info(`[DUDIT_TRACE] request=${requestId} phase=supabase.fetch elapsedMs=${elapsedMs} client=${label} endpoint=${endpoint} status=${response.status}${contentLength ? ` bytes=${contentLength}` : ""}`)
        }
      } else if (elapsedMs >= prodWarnMs) {
        const requestId = await currentRequestId()
        console.warn("[DUDIT_SLOW_SUPABASE]", JSON.stringify({
          requestId,
          client: label,
          endpoint,
          elapsedMs,
          status: response.status,
          bytes: contentLength ? Number(contentLength) : null,
        }))
      } else {
        console.info(`[supabase-perf] ${label} ${response.status} ${elapsedMs}ms ${endpoint}${contentLength ? ` ${contentLength} bytes` : ""}`)
      }
    }

    return response
  }
}
