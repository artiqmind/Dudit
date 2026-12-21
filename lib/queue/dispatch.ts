import "server-only"

/**
 * Vendor-agnostic background job dispatcher.
 *
 * - When `QSTASH_TOKEN` is configured, publishes the job to Upstash QStash
 *   with automatic exponential-backoff retries, optional delay, and deduplication.
 * - When `QSTASH_TOKEN` is not configured (dev or before enabling QStash),
 *   falls back to an authenticated fire-and-forget POST to the internal job
 *   endpoint (or runs an optional inline fallback handler).
 *
 * Switching queue providers later (e.g. BullMQ / SQS) only requires changing
 * this single file.
 */

export interface EnqueueBackgroundJobOptions {
  /** Internal API path starting with "/", e.g. "/api/internal/jobs/process-pending-webhooks" */
  path: string
  /** JSON-serializable payload */
  body?: Record<string, unknown>
  /** Optional delay in seconds before execution (supported natively by QStash) */
  delaySeconds?: number
  /** Max retries on non-2xx responses (default: 3) */
  retries?: number
  /** Optional deduplication key to prevent duplicate enqueues within QStash's window */
  deduplicationId?: string
  /** Optional extra headers forwarded by QStash (Upstash-Forward-<Name>) to the target endpoint */
  forwardHeaders?: Record<string, string>
  /** Require INTERNAL_CRON_SECRET before dispatching to QStash (prevents unauthenticated loops) */
  requireCronSecret?: boolean
  /** Optional inline fallback executed if neither QStash nor APP_URL is configured */
  inlineFallback?: () => Promise<void>
}

export type EnqueueBackgroundJobResult =
  | { dispatched: true; transport: "qstash"; messageId: string | null }
  | { dispatched: true; transport: "direct" | "inline" }
  | { dispatched: false; error: string }

const QSTASH_BASE_URL = (process.env.QSTASH_URL || "https://qstash.upstash.io").replace(/\/+$/, "")

export function isQStashConfigured(): boolean {
  const token = process.env.QSTASH_TOKEN?.trim()
  return Boolean(token && token.length > 10)
}

export function isQStashReadyForInternalJobs(): boolean {
  return (
    isQStashConfigured() &&
    Boolean(process.env.INTERNAL_CRON_SECRET?.trim()) &&
    Boolean(resolveAppBaseUrl())
  )
}

function resolveAppBaseUrl(): string | null {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.RAILWAY_PUBLIC_DOMAIN
  if (!raw) return null
  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  return normalized.replace(/\/+$/, "")
}

export async function enqueueBackgroundJob(
  options: EnqueueBackgroundJobOptions,
): Promise<EnqueueBackgroundJobResult> {
  const normalizedPath = options.path.startsWith("/") ? options.path : `/${options.path}`
  const baseUrl = resolveAppBaseUrl()
  const cronSecret = process.env.INTERNAL_CRON_SECRET?.trim() || ""

  // 1. Preferred path: Upstash QStash (managed HTTP queue with retries + delay + DLQ)
  const canUseQStash =
    isQStashConfigured() &&
    Boolean(baseUrl) &&
    (!options.requireCronSecret || Boolean(cronSecret))

  if (canUseQStash && baseUrl) {
    const targetUrl = `${baseUrl}${normalizedPath}`
    const qstashUrl = `${QSTASH_BASE_URL}/v2/publish/${targetUrl}`
    const headers: Record<string, string> = {
      Authorization: `Bearer ${process.env.QSTASH_TOKEN!.trim()}`,
      "Content-Type": "application/json",
      "Upstash-Retries": String(Math.max(0, Math.min(5, options.retries ?? 3))),
    }
    if (options.delaySeconds && options.delaySeconds > 0) {
      headers["Upstash-Delay"] = `${Math.floor(options.delaySeconds)}s`
    }
    if (options.deduplicationId) {
      headers["Upstash-Deduplication-Id"] = options.deduplicationId.slice(0, 128)
    }
    if (cronSecret) {
      headers["Upstash-Forward-x-cron-secret"] = cronSecret
      headers["Upstash-Forward-Authorization"] = `Bearer ${cronSecret}`
    }
    if (options.forwardHeaders) {
      for (const [key, value] of Object.entries(options.forwardHeaders)) {
        if (key && value) {
          headers[`Upstash-Forward-${key}`] = value
        }
      }
    }

    try {
      const res = await fetch(qstashUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(options.body ?? {}),
        signal: AbortSignal.timeout(5_000),
      })
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { messageId?: string } | null
        return { dispatched: true, transport: "qstash", messageId: data?.messageId ?? null }
      }
      const errText = await res.text().catch(() => "")
      console.warn(`[Queue] QStash publish failed (${res.status}) for ${normalizedPath}:`, errText.slice(0, 200))
    } catch (err: any) {
      console.warn(`[Queue] QStash publish error for ${normalizedPath}:`, err?.message || err)
    }
  }

  // 2. Fallback: inline handler if provided
  if (options.inlineFallback) {
    try {
      await options.inlineFallback()
      return { dispatched: true, transport: "inline" }
    } catch (err: any) {
      return { dispatched: false, error: err?.message || "Inline job fallback failed" }
    }
  }

  // 3. Fallback: direct authenticated POST to the internal job endpoint
  if (baseUrl) {
    const targetUrl = `${baseUrl}${normalizedPath}`
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    }
    if (cronSecret) {
      headers["x-cron-secret"] = cronSecret
      headers["Authorization"] = `Bearer ${cronSecret}`
    }
    if (options.forwardHeaders) {
      for (const [key, value] of Object.entries(options.forwardHeaders)) {
        if (key && value) {
          headers[key] = value
        }
      }
    }

    try {
      const res = await fetch(targetUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(options.body ?? {}),
        signal: AbortSignal.timeout(10_000),
      })
      if (res.ok) {
        return { dispatched: true, transport: "direct" }
      }
      return { dispatched: false, error: `Direct job call failed with HTTP ${res.status}` }
    } catch (err: any) {
      return { dispatched: false, error: err?.message || "Direct job call failed" }
    }
  }

  return { dispatched: false, error: "No queue transport or APP_URL configured" }
}
