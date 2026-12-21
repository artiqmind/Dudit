import { type NextRequest, NextResponse } from "next/server"
import { createHmac, randomBytes } from "crypto"
import { cookies } from "next/headers"
import { getAdminClient } from "@/lib/supabase/admin"
import { getCurrentUser, requirePartnerAccessWithPermission } from "@/lib/auth/authorization"
import { getCurrentPartnerContext } from "@/lib/auth/partner-context"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { hasSuperFreteAccess } from "@/lib/services/addon.service"
import { buildMelhorEnvioAuthorizeUrl, isMelhorEnvioEnabled } from "@/lib/services/shipping/melhorenvio"
import {
  findMelhorEnvioIntegration,
  resolveMelhorEnvioEnvironment,
  resolveMelhorEnvioOAuthAppCredentials,
} from "@/lib/services/shipping/melhorenvio-integration"

export const dynamic = "force-dynamic"

const MELHOR_ENVIO_OAUTH_COOKIE = "melhor_envio_oauth_state"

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

export async function GET(request: NextRequest) {
  const appUrl = normalizeBaseUrl(
    process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin || "https://dudit.com.br",
  )

  try {
    if (!isMelhorEnvioEnabled()) {
      return NextResponse.redirect(`${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=disabled`)
    }

    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.redirect(`${appUrl}/auth/login`)
    }

    const ctx = await getCurrentPartnerContext()
    if (!ctx?.partnerId) {
      return NextResponse.redirect(`${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=partner_not_found`)
    }

    await requirePartnerAccessWithPermission(ctx.partnerId, "settings", "settings_integrations", user)

    const plan = await getPartnerPlan(ctx.partnerId)
    const allowed = await hasSuperFreteAccess(ctx.partnerId, plan?.slug || "free")
    if (!allowed) {
      return NextResponse.redirect(`${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=plan_required`)
    }

    const supabase = getAdminClient()
    const integration = await findMelhorEnvioIntegration(supabase, ctx.partnerId)
    const envParam = request.nextUrl.searchParams.get("environment")
    const environment = resolveMelhorEnvioEnvironment(
      envParam,
      (integration?.config as Record<string, any>)?.environment,
    )

    const { clientId } = resolveMelhorEnvioOAuthAppCredentials(integration, environment)
    if (!clientId) {
      return NextResponse.redirect(`${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=missing_client_id`)
    }

    const timestamp = Date.now().toString()
    const nonce = randomBytes(16).toString("base64url")
    const payload = `${ctx.partnerId}:${user.id}:${environment}:${timestamp}:${nonce}`
    const hmac = createHmac("sha256", getOAuthSecret()).update(payload).digest("hex")
    const state = Buffer.from(`${payload}:${hmac}`).toString("base64url")

    const cookieStore = await cookies()
    cookieStore.set(MELHOR_ENVIO_OAUTH_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 600,
      path: "/api/integrations/melhor-envio/oauth",
    })

    const redirectUri = `${appUrl}/api/integrations/melhor-envio/oauth/callback`
    const authUrl = buildMelhorEnvioAuthorizeUrl({
      clientId,
      redirectUri,
      state,
      environment,
    })

    return NextResponse.redirect(authUrl)
  } catch (err) {
    console.error("[MelhorEnvio OAuth start] error:", err)
    return NextResponse.redirect(`${appUrl}/erp/configuracoes?tab=integracoes&melhor_envio_error=oauth_start_failed`)
  }
}
