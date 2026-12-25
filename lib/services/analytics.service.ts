import { isBotSearch } from "@/lib/search/bot-detection"
import type {
    SearchTelemetryInput,
    DemandEventInput,
    ZeroResultTerm,
    MarketplaceDemandMetrics,
} from "@/lib/types/analytics"

// ─── Re-exports ─────────────────────────────────────────────────────────────

export { isBotSearch }
export type {
    SearchTelemetryInput,
    DemandEventInput,
    ZeroResultTerm,
    MarketplaceDemandMetrics,
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatDateKey(d: Date = new Date()): string {
    return d.toISOString().slice(0, 10) // YYYY-MM-DD
}

function getDayKeys(startDate: Date, endDate: Date): string[] {
    const keys: string[] = []
    const cur = new Date(startDate)
    cur.setHours(0, 0, 0, 0)
    const end = new Date(endDate)
    end.setHours(23, 59, 59, 999)

    while (cur <= end) {
        keys.push(formatDateKey(cur))
        cur.setDate(cur.getDate() + 1)
    }
    return keys
}

// ─── Recording Telemetry (No-op: tracked via PostHog) ───────────────────────

export async function recordMarketplaceSearchTelemetry(_input: SearchTelemetryInput): Promise<void> {
    // Non-blocking no-op: Marketplace search analytics are tracked via PostHog on the client.
    return
}

export async function recordDemandEventTelemetry(_input: DemandEventInput): Promise<void> {
    // Non-blocking no-op: Contact/demand click events are tracked via PostHog;
    // retired Redis INCR/EXPIRE pipelines to save commands.
    return
}

// ─── Querying Telemetry (Admin Panel) ───────────────────────────────────────

export async function getMarketplaceSearchStats(
    startDate: Date,
    endDate: Date,
    _citySlug?: string | null
): Promise<{
    totalSearches: number
    searchesWithResults: number
    searchesWithoutResults: number
    contactClicks: number
    topZeroResultTerms: ZeroResultTerm[]
    dailyTimeline: Array<{
        date: string
        totalSearches: number
        withResults: number
        withoutResults: number
        contacts: number
    }>
}> {
    const dayKeys = getDayKeys(startDate, endDate)
    return {
        totalSearches: 0,
        searchesWithResults: 0,
        searchesWithoutResults: 0,
        contactClicks: 0,
        topZeroResultTerms: [],
        dailyTimeline: dayKeys.map((date) => ({
            date,
            totalSearches: 0,
            withResults: 0,
            withoutResults: 0,
            contacts: 0,
        })),
    }
}
