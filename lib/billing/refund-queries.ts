import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"

const ACTIVE_REFUND_STATUSES = ["pending", "under_review", "approved"] as const

const REFUND_SELECT = `
    id, status, amount, refunded_amount, reason_category,
    reason_description, requested_at, created_at, grace_period_ends_at,
    is_within_7_days, purchase_id, subscription_id
`

/**
 * Loads the active refund requests of a partner, newest first.
 *
 * The subscription page only needs the latest one (preferring the request tied
 * to the current subscription). Fetching the candidates in a single query lets
 * the composite page loader resolve that in parallel with the rest of the page
 * instead of issuing a second serial server-action roundtrip.
 */
export async function loadActiveRefundCandidates(partnerId: string, limit = 20): Promise<any[]> {
    if (!partnerId) return []

    const supabase = getAdminClient()
    const { data, error } = await supabase
        .from("billing_refund_requests")
        .select(REFUND_SELECT)
        .eq("partner_id", partnerId)
        .in("status", [...ACTIVE_REFUND_STATUSES])
        .order("created_at", { ascending: false })
        .limit(limit)

    if (error) {
        console.error("[loadActiveRefundCandidates] Error:", error)
        return []
    }

    return data || []
}

/**
 * Picks the active refund to surface for a subscription.
 * A request tied to the current subscription always wins; otherwise the most
 * recent active request of the partner is used (same fallback as before).
 */
export function pickActiveRefund(candidates: any[] | null | undefined, subscriptionId?: string | null) {
    if (!candidates || candidates.length === 0) return null

    if (subscriptionId) {
        const matching = candidates.find((item) => item.subscription_id === subscriptionId)
        if (matching) return matching
    }

    return candidates[0] || null
}
