import "server-only"

import { createHash, randomBytes } from "crypto"
import { NextResponse, type NextRequest } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import type { PublicApiScope } from "./types"

const API_KEY_PREFIX = "ddt_live_"
const LAST_USED_THROTTLE_MS = 60_000
const lastUsedWriteCache = new Map<string, number>()

export interface AuthenticatedPublicApiContext {
  keyId: string
  partnerId: string
  scopes: string[]
}

/**
 * Generates a new cryptographically secure Dudit Public API key.
 * Returns the raw key (show ONCE to user), safe display prefix, and SHA-256 hash.
 */
export function generatePartnerApiKey(): {
  rawKey: string
  keyPrefix: string
  keyHash: string
} {
  const token = randomBytes(24).toString("hex")
  const rawKey = `${API_KEY_PREFIX}${token}`
  const keyPrefix = rawKey.slice(0, 17) // e.g. "ddt_live_a1b2c3d4"
  const keyHash = hashApiKey(rawKey)
  return { rawKey, keyPrefix, keyHash }
}

/**
 * Deterministic SHA-256 hex digest of a raw API key.
 */
export function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey.trim()).digest("hex")
}

/**
 * Extracts raw bearer or X-API-Key token from an incoming request.
 */
export function extractApiKeyFromRequest(request: Request | NextRequest): string | null {
  const authHeader = request.headers.get("authorization")?.trim()
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim()
    if (token) return token
  }
  const apiKeyHeader = request.headers.get("x-api-key")?.trim()
  if (apiKeyHeader) return apiKeyHeader
  return null
}

function recordKeyLastUsed(keyId: string) {
  const now = Date.now()
  const prev = lastUsedWriteCache.get(keyId) || 0
  if (now - prev < LAST_USED_THROTTLE_MS) return

  if (lastUsedWriteCache.size > 500) {
    for (const [k, ts] of lastUsedWriteCache) {
      if (now - ts >= LAST_USED_THROTTLE_MS) lastUsedWriteCache.delete(k)
    }
  }
  lastUsedWriteCache.set(keyId, now)

  const supabase = createAdminClient()
  void supabase
    .from("partner_api_keys")
    .update({ last_used_at: new Date(now).toISOString() })
    .eq("id", keyId)
    .then(() => {}, () => {})
}

export async function authenticatePublicApiRequest(
  request: NextRequest,
  requiredScope?: PublicApiScope
): Promise<
  | { ok: true; context: AuthenticatedPublicApiContext }
  | { ok: false; response: NextResponse }
> {
  const rawKey = extractApiKeyFromRequest(request)
  if (!rawKey) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "missing_api_key",
          message: "Informe a chave da API no header 'Authorization: Bearer ddt_live_...' ou 'X-API-Key'.",
        },
        { status: 401 }
      ),
    }
  }

  if (!rawKey.startsWith(API_KEY_PREFIX) || rawKey.length < 32 || rawKey.length > 128) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "invalid_api_key",
          message: "Chave de API inválida ou malformada.",
        },
        { status: 401 }
      ),
    }
  }

  const keyHash = hashApiKey(rawKey)
  const supabase = createAdminClient()

  const { data: keyRow, error } = await supabase
    .from("partner_api_keys")
    .select(
      "id, partner_id, scopes, is_active, revoked_at, partners ( id, is_active, erp_disabled )"
    )
    .eq("key_hash", keyHash)
    .maybeSingle()

  if (error) {
    console.error("[public-api] Failed to verify API key:", error)
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "internal_error",
          message: "Erro ao validar chave de API.",
        },
        { status: 500 }
      ),
    }
  }

  if (!keyRow || !keyRow.is_active || keyRow.revoked_at) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "invalid_api_key",
          message: "Chave de API inválida ou revogada.",
        },
        { status: 401 }
      ),
    }
  }

  const partner = Array.isArray(keyRow.partners) ? keyRow.partners[0] : keyRow.partners
  if (!partner || partner.is_active === false || partner.erp_disabled === true) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "partner_inactive",
          message: "A loja associada a esta chave está inativa ou suspensa.",
        },
        { status: 403 }
      ),
    }
  }

  const scopes: string[] = Array.isArray(keyRow.scopes) ? keyRow.scopes : []
  if (requiredScope && !scopes.includes(requiredScope)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "insufficient_scope",
          message: `Esta chave não possui a permissão necessária: '${requiredScope}'.`,
        },
        { status: 403 }
      ),
    }
  }

  const rateLimit = await requireRateLimit(
    RateLimitCategory.PUBLIC_API,
    `partner:${keyRow.partner_id}`
  )
  if (!rateLimit.success) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "rate_limit_exceeded",
          message: rateLimit.error || "Limite de requisições excedido. Tente novamente em instantes.",
        },
        { status: 429 }
      ),
    }
  }

  recordKeyLastUsed(keyRow.id)

  return {
    ok: true,
    context: {
      keyId: keyRow.id,
      partnerId: keyRow.partner_id,
      scopes,
    },
  }
}
