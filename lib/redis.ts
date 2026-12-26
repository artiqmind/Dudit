import "server-only"
import { Redis } from '@upstash/redis'

const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || 'https://build.stub'
const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || 'build-stub-token'

const DEFAULT_REDIS_TIMEOUT_MS = 3_000

function getRedisTimeoutMs(): number {
  const parsed = Number(process.env.DUDIT_REDIS_TIMEOUT_MS)
  return Number.isFinite(parsed) && parsed >= 250 ? parsed : DEFAULT_REDIS_TIMEOUT_MS
}

export const redis = new Redis({
  url: kvUrl,
  token: kvToken,
  retry: {
    retries: 1,
    backoff: (retryCount) => Math.min(200, retryCount * 100),
  },
  // Fresh AbortSignal per request so Upstash hiccups cannot stall HTTP handlers indefinitely.
  signal: () => AbortSignal.timeout(getRedisTimeoutMs()),
})
