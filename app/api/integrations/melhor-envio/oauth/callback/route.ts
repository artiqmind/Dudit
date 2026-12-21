import { type NextRequest, NextResponse } from "next/server"
import { createHmac } from "crypto"
import { cookies } from "next/headers"
import { getAdminClient } from "@/lib/supabase/admin"
import { encrypt } from "@/lib/cryptoService"
import { timingSafeStringEqual } from "@/lib/security/timing-safe"
import {
  createMelhorEnvioClient,
  exchangeMelhorEnvioAuthCode,
  isMelhorEnvioEnabled,
  MELHOR_ENVIO_DEFAULT_SERVICES,
  type MelhorEnvioEnvironment,
} from "@/lib/services/shipping/melhorenvio"
import {
  MELHOR_ENVIO_PROVIDER,
  findMelhorEnvioIntegration,
  invalidateMelhorEnvioIntegrationCache,
  resolveMelhorEnvioEnvironment,
  resolveMelhorEnvioOAuthAppCredentials,
} from "@/lib/services/shipping/melhorenvio-integration"
import { clearCarrierQuoteCache } from "@/lib/services/shipping/carrier-checkout"
import { captureError } from "@/lib/monitoring/sentry"

export const dynamic = "force-dynamic"

const MELHOR_ENVIO_OAUTH_COOKIE = "melhor_envio_oauth_state"
const STATE_MAX_AGE_MS = 10 * 60 * 1000

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.endsWith("/") ? rawUrl.slice(0, -1) : rawUrl
}

function getOAuthSecret(): string {
  const secret = process.env.OAUTH_STATE_SECRET
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("OAUTH_STATE_SECRET must be configured in production.")
    }
    return "build-time-placeholder"
  }
  return secret
}

function validateMelhorEnvioState(
  receivedState: string,
  cookieState: string | undefined,
): {
  valid: boolean
  partnerId?: string
  userId?: string
  environment?: MelhorEnvioEnvironment
  error?: string
} {
  if (!receivedState || !cookieState) {
    return { valid: false, error: "missing_state" }
  }
  if (!timingSafeStringEqual(receivedState, cookieState)) {
    return { valid: false, error: "state_mismatch" }
  }

  try {
    const decoded = Buffer.from(receivedState, "base64url").toString("utf8")
    const parts = decoded.split(":")
    if (parts.length !== 6) return { valid: false, error: "malformed_state" }

    const [partnerId, userId, envStr, timestampStr, nonce, receivedHmac] = parts
    const timestamp = Number(timestampStr)
    if (!timestamp || Date.now() - timestamp > STATE_MAX_AGE_MS) {
      return { valid: false, error: "state_expired" }
    }

    const expectedHmac = createHmac("sha256", getOAuthSecret())
      .update(`${partnerId}:${userId}:${envStr}:${timestampStr}:${nonce}`)
      .digest("hex")

    if (!timingSafeStringEqual(receivedHmac, expectedHmac)) {
      return { valid: false, error: "invalid_signature" }
    }

    const environment = resolveMelhorEnvioEnvironment(envStr)
    return { valid: true, partnerId, userId, environment }
  } catch {
    return { valid: false, error: "decode_failed" }
  }
}

export async function GET(request: NextRequest) {
  const appUrl = normalizeBaseUrl(
    process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin || "https://dudit.com.br",
  )

  if (!isMelhorEnvioEnabled()) {
    return NextResponse.redirect(`${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=disabled`)
  }

  const code = request.nextUrl.searchParams.get("code")
  const state = request.nextUrl.searchParams.get("state")
  const oauthError = request.nextUrl.searchParams.get("error")

  if (oauthError) {
    return NextResponse.redirect(
      `${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=${encodeURIComponent(oauthError)}`,
    )
  }

  if (!code || !state) {
    return NextResponse.redirect(`${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=missing_code`)
  }

  const cookieStore = await cookies()
  const storedState = cookieStore.get(MELHOR_ENVIO_OAUTH_COOKIE)?.value
  cookieStore.delete({ name: MELHOR_ENVIO_OAUTH_COOKIE, path: "/api/integrations/melhor-envio/oauth" })

  const validation = validateMelhorEnvioState(state, storedState)
  if (!validation.valid || !validation.partnerId || !validation.userId) {
    return NextResponse.redirect(
      `${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=${validation.error || "invalid_state"}`,
    )
  }

  // SECURITY: Verify active authenticated session matches OAuth state initiator and still has integrations permission
  const { getCurrentUser, requirePartnerAccessWithPermission } = await import("@/lib/auth/authorization")
  const user = await getCurrentUser()
  if (!user || user.id !== validation.userId) {
    return NextResponse.redirect(
      `${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=session_mismatch`,
    )
  }
  try {
    await requirePartnerAccessWithPermission(validation.partnerId, "settings", "settings_integrations", user)
  } catch {
    return NextResponse.redirect(
      `${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=forbidden`,
    )
  }

  const partnerId = validation.partnerId
  const environment = validation.environment || "production"
  const supabase = getAdminClient()

  try {
    await supabase
      .from("integration_providers")
      .upsert(
        {
          slug: MELHOR_ENVIO_PROVIDER,
          category: "shipping",
          name: "Melhor Envio",
          is_active: true,
          docs_url: "https://docs.melhorenvio.com.br",
        },
        { onConflict: "slug" },
      )

    const existing = await findMelhorEnvioIntegration(supabase, partnerId)
    const { clientId, clientSecret } = resolveMelhorEnvioOAuthAppCredentials(existing, environment)

    if (!clientId || !clientSecret) {
      return NextResponse.redirect(
        `${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=missing_credentials`,
      )
    }

    const redirectUri = `${appUrl}/api/integrations/melhor-envio/oauth/callback`
    const tokenData = await exchangeMelhorEnvioAuthCode({
      clientId,
      clientSecret,
      redirectUri,
      code,
      environment,
    })

    const nowIso = new Date().toISOString()
    const expiresAtIso = new Date(
      Date.now() + Number(tokenData.expires_in || 2_592_000) * 1000,
    ).toISOString()

    // Busca perfil e saldo da conta Melhor Envio
    let accountId: string | null = existing?.account_id || null
    let accountEmail: string | null = existing?.account_email || null
    let accountName: string | null = null
    let balance: number | null = null
    try {
      const client = createMelhorEnvioClient(tokenData.access_token, undefined, environment)
      const userInfo = await client.getUserInfo()
      if (userInfo.id) accountId = userInfo.id
      if (userInfo.email) accountEmail = userInfo.email
      if (userInfo.name) accountName = userInfo.name
      if (userInfo.balance != null) balance = userInfo.balance
    } catch (infoErr) {
      console.warn("[MelhorEnvio OAuth callback] Failed to fetch user info:", infoErr)
    }

    const existingConfig = (existing?.config as Record<string, any>) || {}
    const existingCreds = (existing?.credentials as Record<string, any>) || {}

    const record = {
      partner_id: partnerId,
      provider_slug: MELHOR_ENVIO_PROVIDER,
      status: "connected",
      account_id: accountId,
      account_email: accountEmail,
      access_token_encrypted: encrypt(tokenData.access_token, MELHOR_ENVIO_PROVIDER),
      config: {
        originCep: existingConfig.originCep || "",
        height: existingConfig.height ?? 10,
        width: existingConfig.width ?? 10,
        length: existingConfig.length ?? 15,
        weight: existingConfig.weight ?? 0.5,
        insuranceValue: existingConfig.insuranceValue ?? 0,
        ownHand: existingConfig.ownHand ?? false,
        receipt: existingConfig.receipt ?? false,
        services:
          Array.isArray(existingConfig.services) && existingConfig.services.length > 0
            ? existingConfig.services
            : MELHOR_ENVIO_DEFAULT_SERVICES,
        environment,
      },
      credentials: {
        ...existingCreds,
        ...(tokenData.refresh_token
          ? { refresh_token_encrypted: encrypt(tokenData.refresh_token, MELHOR_ENVIO_PROVIDER) }
          : {}),
        token_expires_at: expiresAtIso,
      },
      metadata: {
        ...((existing?.metadata as Record<string, any>) || {}),
        account_name: accountName,
        balance,
        token_expires_at: expiresAtIso,
        last_error: null,
      },
      connected_at: nowIso,
      disconnected_at: null,
    }

    const { error: upsertError } = await supabase
      .from("partner_integrations")
      .upsert(record, { onConflict: "partner_id,provider_slug" })

    if (upsertError) {
      throw new Error(upsertError.message)
    }

    invalidateMelhorEnvioIntegrationCache(partnerId)
    clearCarrierQuoteCache(partnerId)

    return NextResponse.redirect(`${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_connected=1`)
  } catch (err: any) {
    console.error("[MelhorEnvio OAuth callback] error:", err)
    captureError(err, {
      module: "shipping",
      action: "melhor_envio_oauth_callback",
      partnerId,
    })
    return NextResponse.redirect(`${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=oauth_exchange_failed`)
  }
}
