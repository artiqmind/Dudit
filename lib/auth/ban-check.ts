/**
 * Ban check utility.
 *
 * Check-on-access pattern: if banned_until IS NOT NULL and < now(),
 * auto-clear the ban. Returns true if user is currently banned.
 *
 * @module auth/ban-check
 */

import "server-only"
import { cache } from "react"
import { getAdminClient } from "@/lib/supabase/admin"
import { unstable_cache, revalidateTag } from "next/cache"
import { isEnforcementExpired } from "@/lib/services/enforcement-expiration.service"

export type BannedProfile = {
    user_id: string
    full_name: string | null
    banned_at: string
    banned_until: string | null
    banned_reason: string | null
    banned_case_id: string | null
}

/**
 * Retrieves the full ban record for a user if actively banned.
 * If the ban has an expiration date and it has passed, the ban is cleared automatically.
 * Uses React cache() for per-request deduplication.
 */
export const getBannedUserProfile = cache(async (userId: string): Promise<BannedProfile | null> => {
    if (!userId) return null

    try {
        const supabase = getAdminClient()

        const { data: profile, error } = await supabase
            .from("user_profiles")
            .select("user_id, full_name, banned_at, banned_until, banned_reason, banned_case_id")
            .eq("user_id", userId)
            .maybeSingle()

        if (error || !profile || !profile.banned_at) {
            return null
        }

        // Banned with expiration AND expired → auto-clear
        if (isEnforcementExpired(profile.banned_until)) {
            await supabase
                .from("user_profiles")
                .update({
                    banned_at: null,
                    banned_until: null,
                    banned_reason: null,
                    banned_by: null,
                    banned_case_id: null,
                })
                .eq("user_id", userId)

            try {
                // @ts-ignore - Next.js revalidateTag signature
                revalidateTag(`user-ban-${userId}`, "max")
            } catch {}

            return null
        }

        return {
            user_id: profile.user_id,
            full_name: profile.full_name,
            banned_at: profile.banned_at,
            banned_until: profile.banned_until,
            banned_reason: profile.banned_reason,
            banned_case_id: profile.banned_case_id,
        }
    } catch (err) {
        console.error("[BAN_CHECK] Error fetching banned profile:", err)
        return null
    }
})

export const checkAndClearExpiredBan = cache(async (userId: string): Promise<boolean> => {
    const profile = await getBannedUserProfile(userId)
    return !!profile
})

const NOT_BANNED_MEM_TTL_MS = 15_000
const NOT_BANNED_MEM_MAX = 1000
const notBannedUntilCache = new Map<string, number>()
const inFlightBanCheck = new Map<string, Promise<boolean>>()

const NOT_DELETING_MEM_TTL_MS = 15_000
const notDeletingUntilCache = new Map<string, number>()
const inFlightDeletionCheck = new Map<string, Promise<boolean>>()

/**
 * Immediately clears in-memory and Next.js tag caches for a user's ban state.
 * Call right after banning or unbanning a user so active JWTs are rejected immediately.
 */
export function invalidateBanCache(userId?: string): void {
    if (userId) {
        notBannedUntilCache.delete(userId)
        try {
            // @ts-ignore - Next.js revalidateTag signature
            revalidateTag(`user-ban-${userId}`, "max")
        } catch {}
    } else {
        notBannedUntilCache.clear()
    }
}

export function invalidateAccountDeletionCache(userId?: string): void {
    if (userId) {
        notDeletingUntilCache.delete(userId)
    } else {
        notDeletingUntilCache.clear()
    }
}

/**
 * Checks whether a user currently has an active (in-progress / pending) account deletion.
 * Caches negative (not-deleting) results for 15s; never caches positive deleting states.
 */
export async function isUserAccountDeleting(userId: string): Promise<boolean> {
    if (!userId) return false
    const now = Date.now()
    const cleanUntil = notDeletingUntilCache.get(userId)
    if (cleanUntil !== undefined && now < cleanUntil) {
        return false
    }

    const existing = inFlightDeletionCheck.get(userId)
    if (existing) return existing

    const run = (async (): Promise<boolean> => {
        try {
            const supabase = getAdminClient()
            const { data } = await supabase
                .from("account_deletions")
                .select("status")
                .eq("user_id", userId)
                .not("status", "eq", "completed")
                .not("status", "eq", "failed")
                .maybeSingle()

            if (data) {
                notDeletingUntilCache.delete(userId)
                return true
            }

            if (notDeletingUntilCache.size >= NOT_BANNED_MEM_MAX) {
                notDeletingUntilCache.clear()
            }
            notDeletingUntilCache.set(userId, Date.now() + NOT_DELETING_MEM_TTL_MS)
            return false
        } catch {
            return false
        }
    })().finally(() => {
        if (inFlightDeletionCheck.get(userId) === run) {
            inFlightDeletionCheck.delete(userId)
        }
    })

    inFlightDeletionCheck.set(userId, run)
    return run
}

/**
 * Centralized active-account check for both Server Actions and sensitive API routes.
 * Returns null if the user is active, or the block reason ("banned" | "deleting").
 */
export async function getAccountBlockReason(userId: string): Promise<"banned" | "deleting" | null> {
    if (!userId) return null
    const [isBanned, isDeleting] = await Promise.all([
        getCachedBanStatus(userId)(),
        isUserAccountDeleting(userId),
    ])
    if (isBanned) return "banned"
    if (isDeleting) return "deleting"
    return null
}

export const getCachedBanStatus = (userId: string) => {
    return async (): Promise<boolean> => {
        const now = Date.now()
        const cleanUntil = notBannedUntilCache.get(userId)
        if (cleanUntil !== undefined && now < cleanUntil) {
            return false
        }

        const existing = inFlightBanCheck.get(userId)
        if (existing) return existing

        const run = unstable_cache(
            async () => {
                return checkAndClearExpiredBan(userId)
            },
            [`user-ban-${userId}`],
            {
                tags: [`user-ban-${userId}`],
                revalidate: 60 // 60 seconds TTL
            }
        )().then((isBanned) => {
            if (!isBanned) {
                if (notBannedUntilCache.size >= NOT_BANNED_MEM_MAX) {
                    notBannedUntilCache.clear()
                }
                notBannedUntilCache.set(userId, Date.now() + NOT_BANNED_MEM_TTL_MS)
            } else {
                notBannedUntilCache.delete(userId)
            }
            return isBanned
        }).finally(() => {
            if (inFlightBanCheck.get(userId) === run) {
                inFlightBanCheck.delete(userId)
            }
        })

        inFlightBanCheck.set(userId, run)
        return run
    }
}
