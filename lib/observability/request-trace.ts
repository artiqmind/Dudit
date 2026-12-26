import "server-only"

import { headers } from "next/headers"
import { getEventLoopDelaySnapshot, getRailwayReplicaId } from "./runtime-metrics"

type TraceField = string | number | boolean | null | undefined

async function getRequestId(): Promise<string | null> {
    try {
        const headerList = await headers()
        return headerList.get("x-dudit-request-id") || null
    } catch {
        return null
    }
}

/**
 * Emits one phase duration correlated with the request id from middleware.
 * Callers may provide only safe numeric/boolean counters and static labels;
 * never pass a search term, user id, URL, or request payload.
 */
export async function traceRequestPhase(
    phase: string,
    startedAt: number,
    fields: Record<string, TraceField> = {},
): Promise<void> {
    if (process.env.DUDIT_REQUEST_TRACE !== "true") return

    const requestId = await getRequestId()
    if (!requestId) return

    const elapsedMs = Math.max(0, Math.round(performance.now() - startedAt))
    const safePhase = /^[a-zA-Z0-9_.-]{1,80}$/.test(phase) ? phase : "invalid"
    const safeFields = Object.entries(fields)
        .filter(([key, value]) => /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key) && value !== null && value !== undefined)
        .map(([key, value]) => `${key}=${typeof value === "string" ? value.replace(/[^a-zA-Z0-9_.-]/g, "_").slice(0, 40) : value}`)
        .join(" ")

    console.info(`[DUDIT_TRACE] request=${requestId} phase=${safePhase} elapsedMs=${elapsedMs}${safeFields ? ` ${safeFields}` : ""}`)
}

/**
 * Optional server-action tracing. Only static action names and the server-
 * generated request id are emitted; no user, token, payload, or URL data.
 */
export async function traceServerAction(action: string): Promise<void> {
    if (process.env.DUDIT_REQUEST_TRACE !== "true") return

    const requestId = await getRequestId()
    if (!requestId) return
    const safeAction = /^[a-zA-Z0-9_.-]{1,80}$/.test(action) ? action : "invalid"
    console.info(`[DUDIT_TRACE] request=${requestId} action=${safeAction}`)
}

export type LatencyStage = "auth" | "supabase" | "redis" | "external"

export interface RequestLatencyTracker {
    measure<T>(stage: LatencyStage, fn: () => Promise<T>): Promise<T>
    addStageMs(stage: LatencyStage, elapsedMs: number): void
    finish(statusCode?: number): Promise<void>
}

function getSlowRequestThresholdMs(): number {
    const parsed = Number(process.env.DUDIT_SLOW_REQUEST_MS)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 2_000
}

function getFastSampleRate(): number {
    const parsed = Number(process.env.DUDIT_REQUEST_TRACE_SAMPLE_RATE)
    if (!Number.isFinite(parsed) || parsed < 0) return 0
    return Math.min(1, parsed)
}

/**
 * Structured, low-overhead per-request stage latency tracker.
 * Always emits for slow requests (>= DUDIT_SLOW_REQUEST_MS, default 2000ms)
 * and optionally samples fast requests (DUDIT_REQUEST_TRACE_SAMPLE_RATE).
 * Never logs tokens, cookies, query strings, or personal data.
 */
export function createRequestLatencyTracker(endpoint: string, method: string): RequestLatencyTracker {
    const startedAt = performance.now()
    const stages: Record<LatencyStage, number> = {
        auth: 0,
        supabase: 0,
        redis: 0,
        external: 0,
    }
    const safeEndpoint = endpoint.split("?")[0].slice(0, 120)
    const safeMethod = method.toUpperCase().slice(0, 10)

    return {
        async measure<T>(stage: LatencyStage, fn: () => Promise<T>): Promise<T> {
            const s = performance.now()
            try {
                return await fn()
            } finally {
                stages[stage] += Math.max(0, performance.now() - s)
            }
        },
        addStageMs(stage: LatencyStage, elapsedMs: number): void {
            if (Number.isFinite(elapsedMs) && elapsedMs > 0) {
                stages[stage] += elapsedMs
            }
        },
        async finish(statusCode?: number): Promise<void> {
            const totalMs = Math.max(0, Math.round(performance.now() - startedAt))
            const isSlow = totalMs >= getSlowRequestThresholdMs()
            const forceTrace = process.env.DUDIT_REQUEST_TRACE === "true"
            const sampleRate = getFastSampleRate()

            if (!isSlow && !forceTrace && (sampleRate <= 0 || Math.random() >= sampleRate)) {
                return
            }

            const requestId = await getRequestId()
            const authMs = Math.round(stages.auth)
            const supabaseMs = Math.round(stages.supabase)
            const redisMs = Math.round(stages.redis)
            const externalMs = Math.round(stages.external)
            const accountedMs = authMs + supabaseMs + redisMs + externalMs
            const internalMs = Math.max(0, totalMs - accountedMs)
            const el = getEventLoopDelaySnapshot()

            const payload = {
                timestamp: new Date().toISOString(),
                requestId,
                endpoint: safeEndpoint,
                method: safeMethod,
                status: statusCode ?? null,
                totalMs,
                authMs,
                supabaseMs,
                redisMs,
                externalMs,
                internalMs,
                eventLoopP99Ms: el.p99Ms,
                eventLoopMaxMs: el.maxMs,
                replica: getRailwayReplicaId(),
            }

            if (isSlow) {
                console.warn("[DUDIT_SLOW_REQUEST]", JSON.stringify(payload))
            } else {
                console.info("[DUDIT_REQUEST_METRIC]", JSON.stringify(payload))
            }
        },
    }
}
