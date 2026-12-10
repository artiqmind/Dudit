/**
 * Lightweight in-process Circuit Breaker for external HTTP APIs
 * (SuperFrete, Mercado Pago, CEP providers, Bling/Tiny, LLMs).
 *
 * Prevents cascading latency spikes when an upstream provider goes down:
 * after `failureThreshold` consecutive failures, the circuit opens for
 * `openDurationMs` and rejects immediately (1ms) so callers can serve stale
 * cache or degrade gracefully instead of hanging for 10-20s per request.
 */

export class CircuitOpenError extends Error {
  readonly service: string
  readonly retryAfterMs: number

  constructor(service: string, retryAfterMs: number) {
    super(`Circuit breaker open for ${service} (retry in ${Math.ceil(retryAfterMs / 1000)}s)`)
    this.name = "CircuitOpenError"
    this.service = service
    this.retryAfterMs = retryAfterMs
  }
}

interface BreakerState {
  consecutiveFailures: number
  openedUntil: number
  halfOpenInFlight: boolean
}

export interface CircuitBreakerOptions {
  /** Number of consecutive failures before opening the circuit (default: 5) */
  failureThreshold?: number
  /** How long the circuit stays open before allowing a probe request (default: 30_000 ms) */
  openDurationMs?: number
  /** Optional predicate to ignore non-transient errors (e.g. 4xx validation errors) */
  shouldTrip?: (error: unknown) => boolean
}

const breakers = new Map<string, BreakerState>()

function getState(name: string): BreakerState {
  let state = breakers.get(name)
  if (!state) {
    state = { consecutiveFailures: 0, openedUntil: 0, halfOpenInFlight: false }
    breakers.set(name, state)
  }
  return state
}

export function isCircuitOpen(name: string, now = Date.now()): boolean {
  const state = breakers.get(name)
  if (!state) return false
  return state.openedUntil > now
}

export function resetCircuitBreaker(name?: string): void {
  if (name) breakers.delete(name)
  else breakers.clear()
}

export async function withCircuitBreaker<T>(
  name: string,
  fn: () => Promise<T>,
  options: CircuitBreakerOptions = {},
): Promise<T> {
  const failureThreshold = options.failureThreshold ?? 5
  const openDurationMs = options.openDurationMs ?? 30_000
  const shouldTrip = options.shouldTrip ?? (() => true)

  const state = getState(name)
  const now = Date.now()

  if (state.openedUntil > now) {
    throw new CircuitOpenError(name, state.openedUntil - now)
  }

  // Half-open probe: only allow one concurrent test request after cooldown
  const isProbe = state.openedUntil > 0 && state.openedUntil <= now
  if (isProbe) {
    if (state.halfOpenInFlight) {
      throw new CircuitOpenError(name, 2_000)
    }
    state.halfOpenInFlight = true
  }

  try {
    const result = await fn()
    state.consecutiveFailures = 0
    state.openedUntil = 0
    state.halfOpenInFlight = false
    return result
  } catch (err) {
    state.halfOpenInFlight = false
    if (shouldTrip(err)) {
      state.consecutiveFailures += 1
      if (isProbe || state.consecutiveFailures >= failureThreshold) {
        state.openedUntil = Date.now() + openDurationMs
        console.warn(
          `[CircuitBreaker] Opened "${name}" for ${Math.round(openDurationMs / 1000)}s after ${state.consecutiveFailures} failures`,
        )
      }
    }
    throw err
  }
}
