import "server-only"
import { NextResponse } from "next/server"
import type { User } from "@supabase/supabase-js"
import { getCurrentUser } from "@/lib/auth/server-user"
import { getAccountBlockReason } from "@/lib/auth/ban-check"

export type ActiveApiUserResult =
  | { user: User; errorResponse: null }
  | { user: null; errorResponse: NextResponse }

/**
 * Centralized authentication + active-account guard for sensitive `/api/*` routes.
 *
 * Uses local JWKS verification (`getCurrentUser()`) plus a short-TTL cached
 * check against `user_profiles.banned_at` and active `account_deletions` so
 * banned or deleting users cannot continue executing sensitive operations with
 * a cryptographically valid but pre-existing JWT.
 */
export async function requireActiveApiUser(): Promise<ActiveApiUserResult> {
  const user = await getCurrentUser()
  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: "Não autenticado" }, { status: 401 }),
    }
  }

  const blockReason = await getAccountBlockReason(user.id)
  if (blockReason === "banned") {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: "Sua conta está banida." }, { status: 403 }),
    }
  }
  if (blockReason === "deleting") {
    return {
      user: null,
      errorResponse: NextResponse.json({ error: "Esta conta está em processo de exclusão." }, { status: 403 }),
    }
  }

  return { user, errorResponse: null }
}
