import "server-only"
import {
  monitorEventLoopDelay,
  PerformanceObserver,
  constants as perfConstants,
  type IntervalHistogram,
} from "node:perf_hooks"
import { getHeapStatistics } from "node:v8"

export interface EventLoopDelaySnapshot {
  meanMs: number
  p95Ms: number
  p99Ms: number
  maxMs: number
}

export interface GcIntervalSnapshot {
  count: number
  majorCount: number
  totalMs: number
  maxMs: number
}

export interface CpuIntervalSnapshot {
  userMs: number
  systemMs: number
  wallMs: number
  utilPct: number
}

const NS_PER_MS = 1_000_000
const round1 = (value: number) => Math.round(value * 10) / 10
const toMiB = (bytes: number) => Math.round((bytes / 1_048_576) * 10) / 10

let elHistogram: IntervalHistogram | null = null
let gcObserver: PerformanceObserver | null = null
let loopStarted = false

let gcCount = 0
let gcMajorCount = 0
let gcTotalMs = 0
let gcMaxMs = 0

let lastEventLoopSnapshot: EventLoopDelaySnapshot = {
  meanMs: 0,
  p95Ms: 0,
  p99Ms: 0,
  maxMs: 0,
}

function readEventLoopDelay(reset: boolean): EventLoopDelaySnapshot {
  if (!elHistogram) return lastEventLoopSnapshot
  const snapshot: EventLoopDelaySnapshot = {
    meanMs: Number.isFinite(elHistogram.mean) ? round1(elHistogram.mean / NS_PER_MS) : 0,
    p95Ms: round1(elHistogram.percentile(95) / NS_PER_MS),
    p99Ms: round1(elHistogram.percentile(99) / NS_PER_MS),
    maxMs: round1(elHistogram.max / NS_PER_MS),
  }
  lastEventLoopSnapshot = snapshot
  if (reset) {
    elHistogram.reset()
  }
  return snapshot
}

/**
 * Returns the latest Event Loop delay snapshot (non-destructive) for
 * attaching to slow-request diagnostics without overhead.
 */
export function getEventLoopDelaySnapshot(): EventLoopDelaySnapshot {
  return readEventLoopDelay(false)
}

export function getRailwayReplicaId(): string | null {
  return (
    process.env.RAILWAY_REPLICA_ID ||
    process.env.RAILWAY_DEPLOYMENT_ID ||
    process.env.HOSTNAME ||
    null
  )
}

/**
 * Starts low-overhead Event Loop delay, V8 GC, CPU utilization, and memory
 * diagnostics. Emits structured JSON on `[DUDIT_MEMORY]` with zero request,
 * user, token, or payload data.
 */
export function startRuntimeDiagnostics(intervalMs: number): void {
  if (loopStarted) return
  loopStarted = true

  elHistogram = monitorEventLoopDelay({ resolution: 20 })
  elHistogram.enable()

  try {
    gcObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        gcCount += 1
        gcTotalMs += entry.duration
        if (entry.duration > gcMaxMs) gcMaxMs = entry.duration
        const detail = (entry as unknown as { detail?: { kind?: number } }).detail
        const kind = detail?.kind
        if (
          kind === perfConstants.NODE_PERFORMANCE_GC_MAJOR ||
          kind === perfConstants.NODE_PERFORMANCE_GC_INCREMENTAL
        ) {
          gcMajorCount += 1
        }
      }
    })
    gcObserver.observe({ entryTypes: ["gc"] })
  } catch {
    gcObserver = null
  }

  const replica = getRailwayReplicaId()
  let lastCpuUsage = process.cpuUsage()
  let lastWallMs = performance.now()

  const timer = setInterval(() => {
    const nowWallMs = performance.now()
    const wallMs = Math.max(1, nowWallMs - lastWallMs)
    const cpuDelta = process.cpuUsage(lastCpuUsage)
    lastCpuUsage = process.cpuUsage()
    lastWallMs = nowWallMs

    const userMs = round1(cpuDelta.user / 1000)
    const systemMs = round1(cpuDelta.system / 1000)
    const cpu: CpuIntervalSnapshot = {
      userMs,
      systemMs,
      wallMs: Math.round(wallMs),
      utilPct: round1(((userMs + systemMs) / wallMs) * 100),
    }

    const eventLoop = readEventLoopDelay(true)
    const gc: GcIntervalSnapshot = {
      count: gcCount,
      majorCount: gcMajorCount,
      totalMs: round1(gcTotalMs),
      maxMs: round1(gcMaxMs),
    }
    gcCount = 0
    gcMajorCount = 0
    gcTotalMs = 0
    gcMaxMs = 0

    const { rss, heapTotal, heapUsed, external, arrayBuffers } = process.memoryUsage()
    const heapLimit = getHeapStatistics().heap_size_limit

    console.info(
      "[DUDIT_MEMORY]",
      JSON.stringify({
        timestamp: new Date().toISOString(),
        pid: process.pid,
        replica,
        uptimeSeconds: Math.round(process.uptime()),
        rssMiB: toMiB(rss),
        heapTotalMiB: toMiB(heapTotal),
        heapUsedMiB: toMiB(heapUsed),
        heapLimitMiB: toMiB(heapLimit),
        externalMiB: toMiB(external),
        arrayBuffersMiB: toMiB(arrayBuffers),
        eventLoop,
        gc,
        cpu,
      }),
    )
  }, intervalMs)

  timer.unref()
}
