"use server"

import { getAdminClient } from "@/lib/supabase/admin"
import { encrypt } from "@/lib/cryptoService"
import { getCurrentPartnerContext } from "@/lib/auth/partner-context"
import { requirePartnerAccessWithPermission, requireUser } from "@/lib/auth/authorization"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { hasSuperFreteAccess } from "@/lib/services/addon.service"
import {
  isMelhorEnvioEnabled,
  MELHOR_ENVIO_DEFAULT_SERVICES,
  type MelhorEnvioEnvironment,
} from "@/lib/services/shipping/melhorenvio"
import {
  MELHOR_ENVIO_PROVIDER,
  findMelhorEnvioIntegration,
  getValidMelhorEnvioClient,
  invalidateMelhorEnvioIntegrationCache,
  resolveMelhorEnvioEnvironment,
  resolveMelhorEnvioOAuthAppCredentials,
} from "@/lib/services/shipping/melhorenvio-integration"
import { clearCarrierQuoteCache } from "@/lib/services/shipping/carrier-checkout"
import { logAudit } from "@/lib/observability/audit-log"
import { captureError } from "@/lib/monitoring/sentry"

export interface MelhorEnvioConfig {
  originCep?: string
  height?: number
  width?: number
  length?: number
  weight?: number
  insuranceValue?: number
  ownHand?: boolean
  receipt?: boolean
  services?: number[]
  environment?: MelhorEnvioEnvironment
}

export interface MelhorEnvioStatus {
  connected: boolean
  accountEmail: string | null
  accountName: string | null
  balance: number | null
  config: MelhorEnvioConfig
  environment: MelhorEnvioEnvironment
  hasAppCredentials: boolean
  credentialsSource: "env" | "custom" | "none"
  tokenExpiresAt: string | null
  webhookUrl: string
  redirectUri: string
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, num))
}

function getAppBaseUrl(): string {
  const raw = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://dudit.com.br"
  return raw.endsWith("/") ? raw.slice(0, -1) : raw
}

function invalidateMelhorEnvioCaches(partnerId: string): void {
  invalidateMelhorEnvioIntegrationCache(partnerId)
  clearCarrierQuoteCache(partnerId)
}

export async function getMelhorEnvioStatusAction(): Promise<
  { success: true; data: MelhorEnvioStatus } | { success: false; error: string }
> {
  try {
    const user = await requireUser()
    const ctx = await getCurrentPartnerContext()
    if (!ctx?.partnerId) {
      return { success: false, error: "Contexto de ERP não encontrado" }
    }
    await requirePartnerAccessWithPermission(ctx.partnerId, "settings", "settings_integrations", user)

    const supabase = getAdminClient()
    const integration = await findMelhorEnvioIntegration(supabase, ctx.partnerId)
    const config = (integration?.config as MelhorEnvioConfig) || {}
    const metadata = (integration?.metadata as Record<string, any>) || {}
    const environment = resolveMelhorEnvioEnvironment(config.environment)
    const { clientId, clientSecret, source } = resolveMelhorEnvioOAuthAppCredentials(integration, environment)
    const connected = Boolean(
      integration && integration.status === "connected" && integration.access_token_encrypted,
    )

    let balance: number | null = metadata.balance != null ? Number(metadata.balance) : null
    if (connected) {
      try {
        const client = await getValidMelhorEnvioClient(supabase, ctx.partnerId, integration)
        if (client) {
          const bal = await client.getBalance(6_000)
          balance = bal.balance
        }
      } catch {
        // Mantém último saldo conhecido em metadata se a chamada remota falhar
      }
    }

    const baseUrl = getAppBaseUrl()

    return {
      success: true,
      data: {
        connected,
        accountEmail: integration?.account_email || null,
        accountName: typeof metadata.account_name === "string" ? metadata.account_name : null,
        balance,
        config: {
          originCep: config.originCep || "",
          height: config.height ?? 10,
          width: config.width ?? 10,
          length: config.length ?? 15,
          weight: config.weight ?? 0.5,
          insuranceValue: config.insuranceValue ?? 0,
          ownHand: Boolean(config.ownHand),
          receipt: Boolean(config.receipt),
          services:
            Array.isArray(config.services) && config.services.length > 0
              ? config.services
              : MELHOR_ENVIO_DEFAULT_SERVICES,
          environment,
        },
        environment,
        hasAppCredentials: Boolean(clientId && clientSecret),
        credentialsSource: source,
        tokenExpiresAt: (integration?.credentials as Record<string, any>)?.token_expires_at || metadata.token_expires_at || null,
        webhookUrl: `${baseUrl}/api/shipping/melhor-envio/webhook`,
        redirectUri: `${baseUrl}/api/integrations/melhor-envio/oauth/callback`,
      },
    }
  } catch (err: any) {
    captureError(err, { module: "shipping", action: "get_melhor_envio_status" })
    return { success: false, error: err?.message || "Erro ao consultar integração Melhor Envio." }
  }
}

export async function saveMelhorEnvioCredentialsAction(payload: {
  clientId: string
  clientSecret: string
  environment?: MelhorEnvioEnvironment
}): Promise<{ success: boolean; error?: string }> {
  try {
    if (!isMelhorEnvioEnabled()) {
      return { success: false, error: "Integração com Melhor Envio está temporariamente desativada." }
    }
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)
    const user = await requireUser()
    const ctx = await getCurrentPartnerContext()
    if (!ctx?.partnerId) return { success: false, error: "Contexto de ERP não encontrado" }
    await requirePartnerAccessWithPermission(ctx.partnerId, "settings", "settings_integrations", user)

    const plan = await getPartnerPlan(ctx.partnerId)
    if (!(await hasSuperFreteAccess(ctx.partnerId, plan?.slug || "free"))) {
      return {
        success: false,
        error: "Entrega nacional exige o plano Escalar, o Pacote Venda Online ou o aplicativo Frete Nacional.",
      }
    }

    const clientId = String(payload.clientId || "").trim()
    const clientSecret = String(payload.clientSecret || "").trim()
    if (!clientId || !clientSecret) {
      return { success: false, error: "Informe Client ID e Client Secret do aplicativo Melhor Envio." }
    }

    const supabase = getAdminClient()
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

    const existing = await findMelhorEnvioIntegration(supabase, ctx.partnerId)
    const existingConfig = (existing?.config as Record<string, any>) || {}
    const existingCreds = (existing?.credentials as Record<string, any>) || {}
    const environment = resolveMelhorEnvioEnvironment(payload.environment, existingConfig.environment)

    const { error } = await supabase
      .from("partner_integrations")
      .upsert(
        {
          partner_id: ctx.partnerId,
          provider_slug: MELHOR_ENVIO_PROVIDER,
          status: existing?.status || "disconnected",
          config: {
            ...existingConfig,
            environment,
          },
          credentials: {
            ...existingCreds,
            client_id_encrypted: encrypt(clientId, MELHOR_ENVIO_PROVIDER),
            client_secret_encrypted: encrypt(clientSecret, MELHOR_ENVIO_PROVIDER),
          },
        },
        { onConflict: "partner_id,provider_slug" },
      )

    if (error) return { success: false, error: error.message }

    invalidateMelhorEnvioCaches(ctx.partnerId)
    return { success: true }
  } catch (err: any) {
    captureError(err, { module: "shipping", action: "save_melhor_envio_credentials" })
    return { success: false, error: err?.message || "Erro ao salvar credenciais Melhor Envio." }
  }
}

export async function saveMelhorEnvioConfigAction(
  payload: MelhorEnvioConfig,
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!isMelhorEnvioEnabled()) {
      return { success: false, error: "Integração com Melhor Envio está temporariamente desativada." }
    }
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)
    const user = await requireUser()
    const ctx = await getCurrentPartnerContext()
    if (!ctx?.partnerId) return { success: false, error: "Contexto de ERP não encontrado" }
    await requirePartnerAccessWithPermission(ctx.partnerId, "settings", "settings_integrations", user)

    const supabase = getAdminClient()
    const existing = await findMelhorEnvioIntegration(supabase, ctx.partnerId)
    if (!existing) {
      return { success: false, error: "Integração Melhor Envio não encontrada." }
    }

    const prevConfig = (existing.config as Record<string, any>) || {}
    const cleanCep = String(payload.originCep ?? prevConfig.originCep ?? "").replace(/\D/g, "")
    if (cleanCep && cleanCep.length !== 8) {
      return { success: false, error: "CEP de origem inválido. Informe 8 dígitos." }
    }

    const services = Array.isArray(payload.services)
      ? Array.from(new Set(payload.services.map(Number).filter((n) => Number.isFinite(n) && n > 0)))
      : Array.isArray(prevConfig.services)
        ? prevConfig.services
        : MELHOR_ENVIO_DEFAULT_SERVICES

    const nextConfig: MelhorEnvioConfig = {
      originCep: cleanCep,
      height: clampNumber(payload.height ?? prevConfig.height, 2, 100, 10),
      width: clampNumber(payload.width ?? prevConfig.width, 10, 100, 10),
      length: clampNumber(payload.length ?? prevConfig.length, 15, 100, 15),
      weight: clampNumber(payload.weight ?? prevConfig.weight, 0.1, 30, 0.5),
      insuranceValue: clampNumber(payload.insuranceValue ?? prevConfig.insuranceValue, 0, 50_000, 0),
      ownHand: Boolean(payload.ownHand ?? prevConfig.ownHand),
      receipt: Boolean(payload.receipt ?? prevConfig.receipt),
      services: services.length > 0 ? services : MELHOR_ENVIO_DEFAULT_SERVICES,
      environment: resolveMelhorEnvioEnvironment(payload.environment, prevConfig.environment),
    }

    const { error } = await supabase
      .from("partner_integrations")
      .update({ config: nextConfig })
      .eq("partner_id", ctx.partnerId)
      .eq("provider_slug", MELHOR_ENVIO_PROVIDER)

    if (error) return { success: false, error: error.message }

    invalidateMelhorEnvioCaches(ctx.partnerId)
    return { success: true }
  } catch (err: any) {
    captureError(err, { module: "shipping", action: "save_melhor_envio_config" })
    return { success: false, error: err?.message || "Erro ao salvar configurações Melhor Envio." }
  }
}

export async function disconnectMelhorEnvioAction(): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)
    const user = await requireUser()
    const ctx = await getCurrentPartnerContext()
    if (!ctx?.partnerId) return { success: false, error: "Contexto de ERP não encontrado" }
    await requirePartnerAccessWithPermission(ctx.partnerId, "settings", "settings_integrations", user)

    const supabase = getAdminClient()
    const existing = await findMelhorEnvioIntegration(supabase, ctx.partnerId)
    const existingCreds = (existing?.credentials as Record<string, any>) || {}

    // Preserva client_id/client_secret customizados se houver, mas remove tokens OAuth do usuário
    const sanitizedCreds: Record<string, any> = {}
    if (existingCreds.client_id_encrypted) sanitizedCreds.client_id_encrypted = existingCreds.client_id_encrypted
    if (existingCreds.client_secret_encrypted) {
      sanitizedCreds.client_secret_encrypted = existingCreds.client_secret_encrypted
    }

    const { error } = await supabase
      .from("partner_integrations")
      .update({
        status: "disconnected",
        access_token_encrypted: null,
        credentials: sanitizedCreds,
        disconnected_at: new Date().toISOString(),
      })
      .eq("partner_id", ctx.partnerId)
      .eq("provider_slug", MELHOR_ENVIO_PROVIDER)

    if (error) return { success: false, error: error.message }

    invalidateMelhorEnvioCaches(ctx.partnerId)
    logAudit("melhor_envio.disconnected", { partnerId: ctx.partnerId, userId: user.id })
    return { success: true }
  } catch (err: any) {
    captureError(err, { module: "shipping", action: "disconnect_melhor_envio" })
    return { success: false, error: err?.message || "Erro ao desconectar Melhor Envio." }
  }
}

export async function getMelhorEnvioBalanceAction(): Promise<
  { success: true; balance: number | null } | { success: false; error: string }
> {
  try {
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)
    const user = await requireUser()
    const ctx = await getCurrentPartnerContext()
    if (!ctx?.partnerId) return { success: false, error: "Contexto de ERP não encontrado" }
    await requirePartnerAccessWithPermission(ctx.partnerId, "orders", "view", user)

    const supabase = getAdminClient()
    const client = await getValidMelhorEnvioClient(supabase, ctx.partnerId)
    if (!client) return { success: true, balance: null }

    try {
      const { balance } = await client.getBalance(6_000)
      return { success: true, balance }
    } catch {
      return { success: true, balance: null }
    }
  } catch (err: any) {
    captureError(err, { module: "shipping", action: "get_melhor_envio_balance" })
    return { success: false, error: err?.message || "Erro ao consultar saldo Melhor Envio." }
  }
}
