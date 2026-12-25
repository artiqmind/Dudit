"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { requirePartnerAccessWithPermission, requireUser } from "@/lib/auth/authorization"
import { getCurrentPartnerContext } from "@/lib/auth/partner-context"
import { generatePartnerApiKey } from "@/lib/services/public-api/auth"
import {
  generateWebhookSecret,
  sendTestPartnerWebhook,
  validateWebhookUrl,
} from "@/lib/services/public-api/webhooks"
import {
  PUBLIC_API_SCOPES,
  PUBLIC_API_WEBHOOK_EVENTS,
  type PartnerApiKeyView,
  type PartnerWebhookView,
  type PublicApiScope,
  type PublicApiWebhookEvent,
} from "@/lib/services/public-api/types"

const MAX_ACTIVE_KEYS_PER_PARTNER = 10
const MAX_WEBHOOKS_PER_PARTNER = 5

async function requireSettingsIntegrationsContext() {
  const user = await requireUser()
  const ctx = await getCurrentPartnerContext()
  if (!ctx?.partnerId) {
    throw new Error("Contexto de ERP não encontrado")
  }
  await requirePartnerAccessWithPermission(ctx.partnerId, "settings", "settings_integrations", user)
  return { user, partnerId: ctx.partnerId }
}

export async function getPublicApiOverviewAction(): Promise<{
  success: boolean
  data?: {
    keys: PartnerApiKeyView[]
    webhooks: PartnerWebhookView[]
  }
  error?: string
}> {
  try {
    const { partnerId } = await requireSettingsIntegrationsContext()
    const supabase = createAdminClient()

    const [keysRes, webhooksRes] = await Promise.all([
      supabase
        .from("partner_api_keys")
        .select("id, name, key_prefix, scopes, is_active, last_used_at, revoked_at, created_at")
        .eq("partner_id", partnerId)
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("partner_webhooks")
        .select(
          "id, url, events, is_active, last_triggered_at, last_status_code, last_error, consecutive_failures, created_at"
        )
        .eq("partner_id", partnerId)
        .order("created_at", { ascending: false })
        .limit(10),
    ])

    if (keysRes.error) {
      return { success: false, error: keysRes.error.message }
    }
    if (webhooksRes.error) {
      return { success: false, error: webhooksRes.error.message }
    }

    return {
      success: true,
      data: {
        keys: (keysRes.data || []) as PartnerApiKeyView[],
        webhooks: (webhooksRes.data || []) as PartnerWebhookView[],
      },
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao carregar configurações da API.",
    }
  }
}

export async function createPartnerApiKeyAction(input: {
  name: string
  scopes?: PublicApiScope[]
}): Promise<{
  success: boolean
  data?: {
    key: PartnerApiKeyView
    rawKey: string
  }
  error?: string
}> {
  try {
    const { user, partnerId } = await requireSettingsIntegrationsContext()
    const name = input.name?.trim() || ""
    if (name.length < 1 || name.length > 80) {
      return { success: false, error: "Informe um nome de 1 a 80 caracteres para a chave." }
    }

    const validScopes = (input.scopes && input.scopes.length > 0 ? input.scopes : [...PUBLIC_API_SCOPES]).filter(
      (s): s is PublicApiScope => (PUBLIC_API_SCOPES as readonly string[]).includes(s)
    )
    if (validScopes.length === 0) {
      return { success: false, error: "Selecione ao menos uma permissão (escopo)." }
    }

    const supabase = createAdminClient()

    const { count } = await supabase
      .from("partner_api_keys")
      .select("id", { count: "exact", head: true })
      .eq("partner_id", partnerId)
      .eq("is_active", true)

    if ((count ?? 0) >= MAX_ACTIVE_KEYS_PER_PARTNER) {
      return {
        success: false,
        error: `Limite de ${MAX_ACTIVE_KEYS_PER_PARTNER} chaves ativas atingido. Revogue uma chave antiga para criar outra.`,
      }
    }

    const { rawKey, keyPrefix, keyHash } = generatePartnerApiKey()

    const { data, error } = await supabase
      .from("partner_api_keys")
      .insert({
        partner_id: partnerId,
        name,
        key_prefix: keyPrefix,
        key_hash: keyHash,
        scopes: validScopes,
        is_active: true,
        created_by: user.id,
      })
      .select("id, name, key_prefix, scopes, is_active, last_used_at, revoked_at, created_at")
      .single()

    if (error || !data) {
      return { success: false, error: error?.message || "Erro ao criar chave de API." }
    }

    return {
      success: true,
      data: {
        key: data as PartnerApiKeyView,
        rawKey,
      },
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao criar chave de API.",
    }
  }
}

export async function revokePartnerApiKeyAction(keyId: string): Promise<{
  success: boolean
  error?: string
}> {
  try {
    const { partnerId } = await requireSettingsIntegrationsContext()
    const supabase = createAdminClient()

    const { error } = await supabase
      .from("partner_api_keys")
      .update({
        is_active: false,
        revoked_at: new Date().toISOString(),
      })
      .eq("id", keyId)
      .eq("partner_id", partnerId)

    if (error) return { success: false, error: error.message }
    return { success: true }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao revogar chave de API.",
    }
  }
}

export async function savePartnerWebhookAction(input: {
  id?: string
  url: string
  events: PublicApiWebhookEvent[]
  isActive?: boolean
}): Promise<{
  success: boolean
  data?: {
    webhook: PartnerWebhookView
    rawSecret?: string
  }
  error?: string
}> {
  try {
    const { partnerId } = await requireSettingsIntegrationsContext()
    const urlCheck = validateWebhookUrl(input.url || "")
    if (!urlCheck.valid) {
      return { success: false, error: urlCheck.error }
    }

    const validEvents = (input.events || []).filter((e): e is PublicApiWebhookEvent =>
      (PUBLIC_API_WEBHOOK_EVENTS as readonly string[]).includes(e)
    )
    if (validEvents.length === 0) {
      return { success: false, error: "Selecione ao menos um evento para o webhook." }
    }

    const supabase = createAdminClient()

    if (input.id) {
      const { data, error } = await supabase
        .from("partner_webhooks")
        .update({
          url: urlCheck.url,
          events: validEvents,
          is_active: input.isActive ?? true,
        })
        .eq("id", input.id)
        .eq("partner_id", partnerId)
        .select(
          "id, url, events, is_active, last_triggered_at, last_status_code, last_error, consecutive_failures, created_at"
        )
        .single()

      if (error || !data) {
        return { success: false, error: error?.message || "Erro ao atualizar webhook." }
      }
      return { success: true, data: { webhook: data as PartnerWebhookView } }
    }

    const { count } = await supabase
      .from("partner_webhooks")
      .select("id", { count: "exact", head: true })
      .eq("partner_id", partnerId)

    if ((count ?? 0) >= MAX_WEBHOOKS_PER_PARTNER) {
      return {
        success: false,
        error: `Limite de ${MAX_WEBHOOKS_PER_PARTNER} webhooks por loja atingido.`,
      }
    }

    const { rawSecret, encrypted } = generateWebhookSecret()

    const { data, error } = await supabase
      .from("partner_webhooks")
      .insert({
        partner_id: partnerId,
        url: urlCheck.url,
        events: validEvents,
        secret_encrypted: encrypted,
        is_active: input.isActive ?? true,
      })
      .select(
        "id, url, events, is_active, last_triggered_at, last_status_code, last_error, consecutive_failures, created_at"
      )
      .single()

    if (error || !data) {
      return { success: false, error: error?.message || "Erro ao criar webhook." }
    }

    return {
      success: true,
      data: {
        webhook: data as PartnerWebhookView,
        rawSecret,
      },
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao salvar webhook.",
    }
  }
}

export async function deletePartnerWebhookAction(webhookId: string): Promise<{
  success: boolean
  error?: string
}> {
  try {
    const { partnerId } = await requireSettingsIntegrationsContext()
    const supabase = createAdminClient()

    const { error } = await supabase
      .from("partner_webhooks")
      .delete()
      .eq("id", webhookId)
      .eq("partner_id", partnerId)

    if (error) return { success: false, error: error.message }
    return { success: true }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao remover webhook.",
    }
  }
}

export async function testPartnerWebhookAction(webhookId: string): Promise<{
  success: boolean
  statusCode?: number | null
  error?: string
}> {
  try {
    const { partnerId } = await requireSettingsIntegrationsContext()
    const res = await sendTestPartnerWebhook(partnerId, webhookId)
    return {
      success: res.ok,
      statusCode: res.statusCode,
      error: res.error,
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Erro ao testar webhook.",
    }
  }
}
