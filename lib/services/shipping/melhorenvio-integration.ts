import type { SupabaseClient } from "@supabase/supabase-js"
import { decrypt, encrypt } from "@/lib/cryptoService"
import {
  createMelhorEnvioClient,
  refreshMelhorEnvioAccessToken,
  type MelhorEnvioClient,
  type MelhorEnvioEnvironment,
} from "@/lib/services/shipping/melhorenvio"
import type { PartnerIntegrationRow } from "@/lib/services/integrations/types"

export const MELHOR_ENVIO_PROVIDER = "melhor_envio"

const MELHOR_ENVIO_CACHE_TTL_MS = 300_000 // 5 min
const MELHOR_ENVIO_CACHE_MAX = 500
const melhorEnvioIntegrationCache = new Map<string, { data: PartnerIntegrationRow | null; expiresAt: number }>()
const melhorEnvioIntegrationInFlight = new Map<string, Promise<PartnerIntegrationRow | null>>()

// In-process lock per partner to prevent concurrent double-rotation of single-use refresh tokens
const activeRefreshPromises = new Map<string, Promise<string>>()

export function resolveMelhorEnvioEnvironment(
  explicit: unknown,
  fallback?: unknown,
): MelhorEnvioEnvironment {
  if (explicit === "sandbox" || explicit === "production") return explicit
  if (fallback === "sandbox" || fallback === "production") return fallback
  return process.env.NODE_ENV === "production" ? "production" : "sandbox"
}

export function invalidateMelhorEnvioIntegrationCache(partnerId?: string): void {
  if (partnerId) {
    melhorEnvioIntegrationCache.delete(partnerId)
    melhorEnvioIntegrationInFlight.delete(partnerId)
  } else {
    melhorEnvioIntegrationCache.clear()
    melhorEnvioIntegrationInFlight.clear()
  }
}

export async function findMelhorEnvioIntegration(
  supabase: SupabaseClient,
  partnerId: string,
): Promise<PartnerIntegrationRow | null> {
  const cached = melhorEnvioIntegrationCache.get(partnerId)
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data
  }

  const existing = melhorEnvioIntegrationInFlight.get(partnerId)
  if (existing) return existing

  const pending = (async (): Promise<PartnerIntegrationRow | null> => {
    const { data } = await supabase
      .from("partner_integrations")
      .select("*")
      .eq("partner_id", partnerId)
      .eq("provider_slug", MELHOR_ENVIO_PROVIDER)
      .maybeSingle()

    const row = (data as PartnerIntegrationRow) || null
    if (melhorEnvioIntegrationCache.size >= MELHOR_ENVIO_CACHE_MAX) {
      melhorEnvioIntegrationCache.clear()
    }
    melhorEnvioIntegrationCache.set(partnerId, {
      data: row,
      expiresAt: Date.now() + MELHOR_ENVIO_CACHE_TTL_MS,
    })
    return row
  })().finally(() => {
    if (melhorEnvioIntegrationInFlight.get(partnerId) === pending) {
      melhorEnvioIntegrationInFlight.delete(partnerId)
    }
  })

  melhorEnvioIntegrationInFlight.set(partnerId, pending)
  return pending
}

/**
 * Resolve Client ID e Client Secret do Aplicativo Parceiro Melhor Envio.
 * Prioriza variáveis globais de ambiente (produção ou sandbox); faz fallback
 * para credenciais próprias criptografadas em `partner_integrations.credentials`.
 */
export function resolveMelhorEnvioOAuthAppCredentials(
  integration?: PartnerIntegrationRow | null,
  environmentOverride?: MelhorEnvioEnvironment,
): {
  clientId: string | null
  clientSecret: string | null
  environment: MelhorEnvioEnvironment
  source: "env" | "custom" | "none"
} {
  const environment = resolveMelhorEnvioEnvironment(
    environmentOverride,
    (integration?.config as Record<string, any>)?.environment,
  )

  const envClientId =
    environment === "sandbox"
      ? process.env.MELHOR_ENVIO_SANDBOX_CLIENT_ID?.trim() || process.env.MELHOR_ENVIO_CLIENT_ID?.trim() || null
      : process.env.MELHOR_ENVIO_CLIENT_ID?.trim() || null
  const envClientSecret =
    environment === "sandbox"
      ? process.env.MELHOR_ENVIO_SANDBOX_CLIENT_SECRET?.trim() || process.env.MELHOR_ENVIO_CLIENT_SECRET?.trim() || null
      : process.env.MELHOR_ENVIO_CLIENT_SECRET?.trim() || null

  if (envClientId && envClientSecret) {
    return {
      clientId: envClientId,
      clientSecret: envClientSecret,
      environment,
      source: "env",
    }
  }

  const creds = (integration?.credentials as Record<string, any>) || {}
  let customClientId: string | null = null
  let customClientSecret: string | null = null

  if (creds.client_id_encrypted) {
    try {
      customClientId = decrypt(creds.client_id_encrypted, MELHOR_ENVIO_PROVIDER).trim() || null
    } catch { }
  }
  if (creds.client_secret_encrypted) {
    try {
      customClientSecret = decrypt(creds.client_secret_encrypted, MELHOR_ENVIO_PROVIDER).trim() || null
    } catch { }
  }

  const clientId = envClientId || customClientId || null
  const clientSecret = envClientSecret || customClientSecret || null
  return {
    clientId,
    clientSecret,
    environment,
    source: clientId && clientSecret ? (customClientId || customClientSecret ? "custom" : "env") : "none",
  }
}

export function isMelhorEnvioSandboxIntegration(integration: PartnerIntegrationRow | null): boolean {
  const env = resolveMelhorEnvioEnvironment((integration?.config as Record<string, any>)?.environment)
  return env === "sandbox"
}

export function buildMelhorEnvioClient(
  integration: PartnerIntegrationRow | null,
): MelhorEnvioClient | null {
  if (!integration?.access_token_encrypted) return null
  const token = decrypt(integration.access_token_encrypted, MELHOR_ENVIO_PROVIDER)
  const environment = resolveMelhorEnvioEnvironment((integration.config as Record<string, any>)?.environment)
  return createMelhorEnvioClient(token, integration.account_email || undefined, environment)
}

/**
 * Retorna um MelhorEnvioClient com access_token válido, renovando automaticamente
 * via refresh_token (com lock por partnerId para evitar rotação concorrente) quando
 * o token estiver a menos de 5 minutos do vencimento.
 */
export async function getValidMelhorEnvioClient(
  supabase: SupabaseClient,
  partnerId: string,
  integrationOverride?: PartnerIntegrationRow | null,
): Promise<MelhorEnvioClient | null> {
  const integration = integrationOverride ?? (await findMelhorEnvioIntegration(supabase, partnerId))
  if (!integration || integration.status !== "connected" || !integration.access_token_encrypted) {
    return null
  }

  const creds = (integration.credentials as Record<string, any>) || {}
  const meta = (integration.metadata as Record<string, any>) || {}
  const environment = resolveMelhorEnvioEnvironment((integration.config as Record<string, any>)?.environment)

  const expiresAtIso = creds.token_expires_at || meta.token_expires_at || null
  const expiresAtMs = expiresAtIso ? new Date(expiresAtIso).getTime() : 0
  const needsRefresh =
    Boolean(creds.refresh_token_encrypted) &&
    expiresAtMs > 0 &&
    Date.now() >= expiresAtMs - 5 * 60 * 1000

  if (!needsRefresh) {
    const accessToken = decrypt(integration.access_token_encrypted, MELHOR_ENVIO_PROVIDER)
    return createMelhorEnvioClient(accessToken, integration.account_email || undefined, environment)
  }

  let refreshPromise = activeRefreshPromises.get(partnerId)
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const { clientId, clientSecret } = resolveMelhorEnvioOAuthAppCredentials(integration, environment)
      if (!clientId || !clientSecret) {
        throw new Error("Credenciais OAuth do Melhor Envio não configuradas para renovação do token.")
      }

      const currentRefreshToken = decrypt(creds.refresh_token_encrypted, MELHOR_ENVIO_PROVIDER)
      const tokenData = await refreshMelhorEnvioAccessToken({
        clientId,
        clientSecret,
        refreshToken: currentRefreshToken,
        environment,
      })

      const newExpiresAt = new Date(
        Date.now() + Number(tokenData.expires_in || 2_592_000) * 1000,
      ).toISOString()

      const newAccessEncrypted = encrypt(tokenData.access_token, MELHOR_ENVIO_PROVIDER)
      const newRefreshEncrypted = tokenData.refresh_token
        ? encrypt(tokenData.refresh_token, MELHOR_ENVIO_PROVIDER)
        : creds.refresh_token_encrypted

      await supabase
        .from("partner_integrations")
        .update({
          access_token_encrypted: newAccessEncrypted,
          credentials: {
            ...creds,
            refresh_token_encrypted: newRefreshEncrypted,
            token_expires_at: newExpiresAt,
          },
          metadata: {
            ...meta,
            token_expires_at: newExpiresAt,
            last_error: null,
          },
        })
        .eq("partner_id", partnerId)
        .eq("provider_slug", MELHOR_ENVIO_PROVIDER)

      invalidateMelhorEnvioIntegrationCache(partnerId)
      return tokenData.access_token
    })().finally(() => {
      activeRefreshPromises.delete(partnerId)
    })

    activeRefreshPromises.set(partnerId, refreshPromise)
  }

  const freshToken = await refreshPromise
  return createMelhorEnvioClient(freshToken, integration.account_email || undefined, environment)
}
