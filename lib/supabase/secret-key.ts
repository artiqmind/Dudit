/**
 * Resolves the privileged Supabase server secret key.
 *
 * Prefers the new Supabase Secret Key (`SUPABASE_SECRET_KEY`, format `sb_secret_...`)
 * and falls back to the legacy JWT `SUPABASE_SERVICE_ROLE_KEY` for zero-downtime
 * migration across environments (Infisical, Railway, local `.env`, scripts).
 */
export function getSupabaseSecretKey(): string | undefined {
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim()
  if (secretKey) return secretKey

  const legacyKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return legacyKey || undefined
}

/**
 * Returns all configured server secret key candidates in priority order
 * (new `SUPABASE_SECRET_KEY` first, legacy `SUPABASE_SERVICE_ROLE_KEY` second).
 * Useful for verifying short-lived HMAC signatures (e.g. payment quotes) without
 * breaking in-flight requests during key rotation.
 */
export function getSupabaseSecretKeyCandidates(): string[] {
  const keys = [
    process.env.SUPABASE_SECRET_KEY?.trim(),
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  ].filter((key): key is string => Boolean(key))

  return Array.from(new Set(keys))
}
