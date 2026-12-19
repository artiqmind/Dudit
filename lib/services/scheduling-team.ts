import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import { ensureOwnerPartnerUser } from "@/lib/services/partner-owner"

export type SchedulingTeamMember = {
  id: string
  name: string
  role: string
}

function formatEmailAsName(email: string): string {
  const username = String(email || "").split("@")[0] || ""
  if (!username) return ""
  return username
    .replace(/[._-]/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ")
}

/**
 * Loads all professionals available for scheduling (owner + invited team),
 * using the admin client so RLS/store scoping never hides the store team.
 */
export async function loadSchedulingTeam(
  partnerId: string,
  ownerUserId?: string | null,
): Promise<SchedulingTeamMember[]> {
  const admin = getAdminClient()

  try {
    let resolvedOwnerUserId = ownerUserId || null

    if (!resolvedOwnerUserId) {
      const { data: partner } = await admin
        .from("partners")
        .select("user_id")
        .eq("id", partnerId)
        .maybeSingle()
      resolvedOwnerUserId = partner?.user_id || null
    }

    const { data: partnerUsersData, error: partnerUsersError } = await admin
      .from("partner_users")
      .select("id, user_id, role_id, role, created_at")
      .eq("partner_id", partnerId)
      .order("created_at", { ascending: true })
      .limit(100)

    if (partnerUsersError) {
      console.error("[loadSchedulingTeam] Failed to load partner_users:", partnerUsersError)
    }

    let partnerUsers: any[] = partnerUsersData || []

    if (resolvedOwnerUserId && !partnerUsers.some((pu: any) => pu.user_id === resolvedOwnerUserId)) {
      const ensuredOwner = await ensureOwnerPartnerUser(partnerId, resolvedOwnerUserId)
      if (ensuredOwner) {
        partnerUsers = [ensuredOwner, ...partnerUsers]
      }
    }

    if (partnerUsers.length === 0) return []

    const userIds = Array.from(new Set(partnerUsers.map((pu: any) => pu.user_id).filter(Boolean))) as string[]
    const nameMap: Record<string, string> = {}

    if (userIds.length > 0) {
      const { data: profiles } = await admin
        .from("user_profiles")
        .select("user_id, full_name")
        .in("user_id", userIds)

      for (const profile of profiles || []) {
        if (profile.full_name && typeof profile.full_name === "string" && profile.full_name.trim()) {
          nameMap[profile.user_id] = profile.full_name.trim()
        }
      }

      const missingIds = userIds.filter((id) => !nameMap[id])
      if (missingIds.length > 0 && admin.auth?.admin?.getUserById) {
        const results = await Promise.allSettled(
          missingIds.map((id: string) => admin.auth.admin.getUserById(id)),
        )
        results.forEach((result, index) => {
          if (result.status !== "fulfilled") return
          const authUser = result.value?.data?.user
          if (!authUser) return
          const meta = authUser.user_metadata || {}
          const metaName =
            meta.full_name || meta.name || meta.display_name ||
            (authUser.email ? formatEmailAsName(authUser.email) : "")
          if (metaName && typeof metaName === "string" && metaName.trim()) {
            nameMap[missingIds[index]] = metaName.trim()
          }
        })
      }
    }

    return partnerUsers.map((pu: any) => ({
      id: String(pu.id),
      name: nameMap[pu.user_id] || "Sem nome",
      role: String(pu.role_id || pu.role || "staff").toUpperCase(),
    }))
  } catch (error) {
    console.error("[loadSchedulingTeam] Unexpected error:", error)
    return []
  }
}
