"use server"

import { getAdminClient } from "@/lib/supabase/admin"
import { requirePartnerAccessWithPermission, requireUser } from "@/lib/auth/authorization"
import { getCurrentPartnerContext } from "@/lib/auth/partner-context"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { hasMinimumPlan } from "@/lib/subscription/plan-tier"
import {
  getAllPartnerAddons,
  hasMercadoPagoAccess,
  hasSuperFreteAccess,
  type PartnerAddonStatus,
} from "@/lib/services/addon.service"
import {
  BLING_PROVIDER,
  resolveBlingOAuthAppCredentials,
  type BlingIntegrationConfig,
  type BlingIntegrationMetadata,
} from "@/lib/services/integrations/bling/bling-integration"
import {
  TINY_PROVIDER,
  type TinyIntegrationConfig,
  type TinyIntegrationMetadata,
} from "@/lib/services/integrations/tiny/tiny-integration"
import {
  SUPERFRETE_PROVIDER,
  buildSuperFreteClient,
  type PartnerIntegrationRow,
} from "@/lib/services/shipping/superfrete-integration"
import {
  MELHOR_ENVIO_PROVIDER,
  getValidMelhorEnvioClient,
  resolveMelhorEnvioEnvironment,
  resolveMelhorEnvioOAuthAppCredentials,
} from "@/lib/services/shipping/melhorenvio-integration"
import { isMelhorEnvioEnabled, MELHOR_ENVIO_DEFAULT_SERVICES } from "@/lib/services/shipping/melhorenvio"
import {
  MERCADOPAGO_PROVIDER,
  mapToMpPartnerFields,
} from "@/lib/services/payments/mercadopago-integration"
import {
  getMercadoPagoDisconnectLockStatus,
  type MpDisconnectLockStatus,
} from "@/lib/services/payments/mercadopago-disconnect-guard"
import { getWhatsappIntegrationAction, type WhatsappConnectionView } from "@/app/actions/whatsapp"
import type { MpAcceptedPaymentMethods } from "@/app/actions/mercadopago"
import type { SuperFreteConfig, SuperFreteStatus } from "@/app/actions/shipping/superfrete"
import type { MelhorEnvioConfig, MelhorEnvioStatus } from "@/app/actions/shipping/melhorenvio"
import type { TinyStatus } from "@/app/actions/erp/integrations/tiny"
import type { BlingStatus } from "@/app/actions/erp/integrations/bling"
import { captureError } from "@/lib/monitoring/sentry"

const SUPERFRETE_WEBHOOK_SETUP_VERSION = 2

const DEFAULT_MP_ACCEPTED_PAYMENT_METHODS: MpAcceptedPaymentMethods = {
  credit_card: true,
  debit_card: true,
  pix: true,
  boleto: true,
  mercado_pago_wallet: true,
}

export interface IntegrationsOverviewData {
  planSlug: string
  mercadoPagoAllowed: boolean
  superFreteAllowed: boolean
  mpAcceptedPaymentMethods: MpAcceptedPaymentMethods | null
  mpDisconnectLock: MpDisconnectLockStatus
  superfrete: SuperFreteStatus | null
  melhorEnvio: MelhorEnvioStatus | null
  tiny: TinyStatus
  bling: BlingStatus
  addons: PartnerAddonStatus[]
  whatsapp: {
    connection: WhatsappConnectionView | null
    allConnections: WhatsappConnectionView[]
  } | null
}

/**
 * Consolidated initial loader for Settings → Integrations.
 * Replaces 7-8 separate parallel Server Actions (each duplicating auth,
 * partner context, plan resolution, and per-provider `partner_integrations`
 * queries) with 1 auth check + 1 `partner_integrations` query + parallel
 * add-ons & WhatsApp fetches.
 */
export async function getIntegrationsOverviewAction(): Promise<{
  success: boolean
  data?: IntegrationsOverviewData
  error?: string
}> {
  try {
    const user = await requireUser()
    const ctx = await getCurrentPartnerContext()
    if (!ctx?.partnerId) {
      return { success: false, error: "Contexto de ERP não encontrado" }
    }
    await requirePartnerAccessWithPermission(ctx.partnerId, "settings", "settings_integrations", user)

    const partnerId = ctx.partnerId
    const admin = getAdminClient()

    const [plan, integrationsRes] = await Promise.all([
      getPartnerPlan(partnerId),
      admin
        .from("partner_integrations")
        .select("*")
        .eq("partner_id", partnerId),
    ])

    const planSlug = plan?.slug || "free"
    const isEscalar = hasMinimumPlan(planSlug, "escalar")
    const [mercadoPagoAllowed, superFreteAllowed] = await Promise.all([
      hasMercadoPagoAccess(partnerId, planSlug),
      hasSuperFreteAccess(partnerId, planSlug),
    ])

    const bySlug = new Map<string, PartnerIntegrationRow>()
    for (const row of (integrationsRes.data || []) as PartnerIntegrationRow[]) {
      if (row?.provider_slug) {
        bySlug.set(row.provider_slug, row)
      }
    }

    const [addons, waRes, superfrete, melhorEnvio, mpDisconnectLock] = await Promise.all([
      getAllPartnerAddons(partnerId, planSlug).catch(() => [] as PartnerAddonStatus[]),
      isEscalar
        ? getWhatsappIntegrationAction().catch(() => null)
        : Promise.resolve(null),
      (async (): Promise<SuperFreteStatus | null> => {
        if (!superFreteAllowed) return null
        const integration = bySlug.get(SUPERFRETE_PROVIDER) ?? null
        const connected = integration?.status === "connected" && Boolean(integration?.access_token_encrypted)
        let balance: number | undefined
        let userEmail = integration?.account_email || undefined

        const statusClient = buildSuperFreteClient(integration)
        if (connected && statusClient) {
          try {
            const userInfo = await statusClient.getUserInfo()
            balance = userInfo.balance
            if (userInfo.email && !userEmail) userEmail = userInfo.email
          } catch (err) {
            captureError(err, {
              module: "shipping",
              action: "get_superfrete_status",
              partnerId,
            })
          }
        }

        return {
          connected,
          email: userEmail,
          connectedAt: integration?.connected_at,
          balance,
          webhookConfigured: Boolean(
            integration?.webhook_id &&
            (integration.config as Record<string, any> | null)?.webhook_version ===
              SUPERFRETE_WEBHOOK_SETUP_VERSION,
          ),
          planAllowed: superFreteAllowed,
          config: (integration?.config as SuperFreteConfig) || null,
        }
      })(),
      (async (): Promise<MelhorEnvioStatus | null> => {
        if (!superFreteAllowed || !isMelhorEnvioEnabled()) return null
        const integration = bySlug.get(MELHOR_ENVIO_PROVIDER) ?? null
        const connected = integration?.status === "connected" && Boolean(integration?.access_token_encrypted)
        const cfg = (integration?.config as MelhorEnvioConfig) || {}
        const meta = (integration?.metadata as Record<string, any>) || {}
        const creds = (integration?.credentials as Record<string, any>) || {}
        const environment = resolveMelhorEnvioEnvironment(cfg.environment)
        const { clientId, clientSecret, source } = resolveMelhorEnvioOAuthAppCredentials(integration, environment)
        let balance: number | null = meta.balance != null ? Number(meta.balance) : null

        if (connected && integration) {
          try {
            const meClient = await getValidMelhorEnvioClient(admin, partnerId, integration)
            if (meClient) {
              const bal = await meClient.getBalance(6_000)
              balance = bal.balance
            }
          } catch {
            // Keep cached balance
          }
        }

        const baseUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://dudit.com.br").replace(/\/$/, "")
        return {
          connected,
          accountEmail: integration?.account_email || null,
          accountName: typeof meta.account_name === "string" ? meta.account_name : null,
          balance,
          config: {
            originCep: cfg.originCep || "",
            height: cfg.height ?? 10,
            width: cfg.width ?? 10,
            length: cfg.length ?? 15,
            weight: cfg.weight ?? 0.5,
            insuranceValue: cfg.insuranceValue ?? 0,
            ownHand: Boolean(cfg.ownHand),
            receipt: Boolean(cfg.receipt),
            services:
              Array.isArray(cfg.services) && cfg.services.length > 0
                ? cfg.services
                : MELHOR_ENVIO_DEFAULT_SERVICES,
            environment,
          },
          environment,
          hasAppCredentials: Boolean(clientId && clientSecret),
          credentialsSource: source,
          tokenExpiresAt: creds.token_expires_at || meta.token_expires_at || null,
          webhookUrl: `${baseUrl}/api/shipping/melhor-envio/webhook`,
          redirectUri: `${baseUrl}/api/integrations/melhor-envio/oauth/callback`,
        }
      })(),
      getMercadoPagoDisconnectLockStatus(admin, partnerId),
    ])

    // Mercado Pago accepted payment methods
    const mpRow = bySlug.get(MERCADOPAGO_PROVIDER) ?? null
    const mpFields = mapToMpPartnerFields(mpRow)
    const mpAcceptedPaymentMethods: MpAcceptedPaymentMethods | null = mpFields.mp_user_id
      ? {
          ...DEFAULT_MP_ACCEPTED_PAYMENT_METHODS,
          ...(mpFields.mp_accepted_payment_methods || {}),
        }
      : null

    // Tiny ERP status
    const tinyRow = bySlug.get(TINY_PROVIDER) ?? null
    const tinyConnected = tinyRow?.status === "connected" && Boolean(tinyRow.access_token_encrypted)
    let tinyWebhookUrl: string | null = null
    if (tinyConnected && tinyRow) {
      let webhookSecret = (tinyRow.config as TinyIntegrationConfig)?.webhook_secret
      if (!webhookSecret) {
        webhookSecret = crypto.randomUUID().replace(/-/g, "")
        await admin
          .from("partner_integrations")
          .update({
            config: { ...((tinyRow.config as any) || {}), webhook_secret: webhookSecret },
          })
          .eq("id", tinyRow.id)
      }
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://dudit.com.br"
      tinyWebhookUrl = `${baseUrl}/api/integrations/tiny/webhook?partnerId=${partnerId}&token=${webhookSecret}`
    }
    const tiny: TinyStatus = {
      connected: tinyConnected,
      connectedAt: tinyRow?.connected_at || null,
      config: (tinyRow?.config as TinyIntegrationConfig) || null,
      metadata: (tinyRow?.metadata as TinyIntegrationMetadata) || null,
      webhookUrl: tinyWebhookUrl,
    }

    // Bling ERP status
    const blingRow = bySlug.get(BLING_PROVIDER) ?? null
    const blingConnected = blingRow?.status === "connected" && Boolean(blingRow.access_token_encrypted)
    const { clientId, clientSecret } = resolveBlingOAuthAppCredentials(blingRow)
    const blingCreds = (blingRow?.credentials as Record<string, any>) || {}
    const usesCustomApp = Boolean(blingCreds.client_id_encrypted && blingCreds.client_secret_encrypted)
    const appBaseUrl = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "https://dudit.com.br").replace(/\/$/, "")
    const redirectUri = `${appBaseUrl}/api/integrations/bling/oauth/callback`
    let blingWebhookUrl: string | null = null
    if (blingConnected && blingRow) {
      let webhookSecret = (blingRow.config as BlingIntegrationConfig)?.webhook_secret
      if (!webhookSecret) {
        webhookSecret = crypto.randomUUID().replace(/-/g, "")
        await admin
          .from("partner_integrations")
          .update({
            config: { ...((blingRow.config as any) || {}), webhook_secret: webhookSecret },
          })
          .eq("id", blingRow.id)
      }
      blingWebhookUrl = `${appBaseUrl}/api/integrations/bling/webhook?partnerId=${partnerId}&token=${webhookSecret}`
    }
    const bling: BlingStatus = {
      connected: blingConnected,
      connectedAt: blingRow?.connected_at || null,
      config: (blingRow?.config as BlingIntegrationConfig) || null,
      metadata: (blingRow?.metadata as BlingIntegrationMetadata) || null,
      webhookUrl: blingWebhookUrl,
      redirectUri,
      hasOAuthAppConfigured: Boolean(clientId && clientSecret),
      usesCustomApp,
    }

    const whatsapp = waRes?.success && waRes.data
      ? {
          connection: waRes.data.connection,
          allConnections: waRes.data.allConnections || [],
        }
      : null

    return {
      success: true,
      data: {
        planSlug,
        mercadoPagoAllowed,
        superFreteAllowed,
        mpAcceptedPaymentMethods,
        mpDisconnectLock,
        superfrete,
        melhorEnvio,
        tiny,
        bling,
        addons,
        whatsapp,
      },
    }
  } catch (err: any) {
    captureError(err, { module: "integrations", action: "get_overview" })
    return { success: false, error: err?.message || "Erro ao carregar integrações" }
  }
}
