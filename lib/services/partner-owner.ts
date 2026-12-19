import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"

export type PartnerOwnerUserRow = {
  id: string
  user_id: string
  role_id: string
  role?: string | null
  created_at?: string | null
}

const OWNER_SELECT = "id, user_id, role_id, role, created_at"

/**
 * Ensures the partner owner (partners.user_id) has a matching partner_users row.
 *
 * The scheduling module stores `appointments.staff_partner_user_id` pointing to
 * partner_users.id, so the owner needs a row there to be selectable as a
 * professional. The insert can fail with `partner_users_role_id_fkey` when the
 * canonical `owner` row is missing from public.roles (e.g. after a database
 * restore/seed reset), so we make sure the role exists first.
 *
 * Safe to call on page render and server actions: idempotent and race-tolerant.
 */
export async function ensureOwnerPartnerUser(
  partnerId: string,
  ownerUserId?: string | null,
): Promise<PartnerOwnerUserRow | null> {
  if (!partnerId) return null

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

    if (!resolvedOwnerUserId) return null

    const { data: existing } = await admin
      .from("partner_users")
      .select(OWNER_SELECT)
      .eq("partner_id", partnerId)
      .eq("user_id", resolvedOwnerUserId)
      .maybeSingle()

    if (existing) return existing as PartnerOwnerUserRow

    // partner_users.role_id REFERENCES roles(id): guarantee the owner role row
    // exists before inserting so the FK never blocks the scheduler.
    const { data: ownerRole, error: ownerRoleError } = await admin
      .from("roles")
      .select("id")
      .eq("id", "owner")
      .maybeSingle()

    if (ownerRoleError || !ownerRole) {
      const { error: upsertRoleError } = await admin
        .from("roles")
        .upsert(
          {
            id: "owner",
            name: "Owner (override)",
            permissions: {},
          },
          { onConflict: "id" },
        )

      if (upsertRoleError) {
        console.error("[ensureOwnerPartnerUser] Failed to ensure owner role:", upsertRoleError)
        return null
      }
    }

    const { data: inserted, error: insertError } = await admin
      .from("partner_users")
      .insert({
        partner_id: partnerId,
        user_id: resolvedOwnerUserId,
        role_id: "owner",
        role: "OWNER",
        permissions: {},
      })
      .select(OWNER_SELECT)
      .single()

    if (inserted) return inserted as PartnerOwnerUserRow

    // Concurrent request inserted the row first (unique partner_id + user_id).
    if (insertError?.code === "23505" || insertError?.message?.includes("duplicate")) {
      const { data: raced } = await admin
        .from("partner_users")
        .select(OWNER_SELECT)
        .eq("partner_id", partnerId)
        .eq("user_id", resolvedOwnerUserId)
        .maybeSingle()
      if (raced) return raced as PartnerOwnerUserRow
    }

    console.error("[ensureOwnerPartnerUser] Failed to insert owner partner user:", insertError)
    return null
  } catch (error) {
    console.error("[ensureOwnerPartnerUser] Unexpected error:", error)
    return null
  }
}
