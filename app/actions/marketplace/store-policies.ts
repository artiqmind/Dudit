"use server"

import { getAdminClient } from "@/lib/supabase/admin"
import { DEFAULT_POLICY, normalizePolicyRow, buildDefaultPolicyText } from "@/lib/returns/policy"
import { errorResponse, successResponse } from "@/lib/utils/action-helpers"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { resolveMarketplaceCapabilities } from "@/lib/marketplace-capabilities"
import type { StoreTrustMetrics } from "@/app/actions/marketplace/store-trust"

/**
 * Versão leve e unificada para o StorePoliciesModal (1 único round-trip).
 * Evita chamadas pesadas de plano/capabilities que o modal não utiliza.
 */
export async function getStorePoliciesModalDataAction(partnerId: string) {
  try {
    const supabase = getAdminClient()

    const [{ data: policyRow }, { data: store }] = await Promise.all([
      supabase
        .from("partner_return_policies")
        .select(
          "accepts_size_exchange, accepts_color_exchange, accepts_store_credit, store_credit_validity_days, accepts_in_person_return, accepts_shipping_return, shipping_payer, commercial_deadline_days, additional_warranty_days, full_policy_text, receipt_message, receipt_show_policy_block, receipt_show_acknowledgment, updated_at"
        )
        .eq("partner_id", partnerId)
        .maybeSingle(),
      supabase
        .from("stores")
        .select("id, name")
        .eq("partner_id", partnerId)
        .order("is_headquarters", { ascending: false })
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
    ])

    let trustMetrics: StoreTrustMetrics | null = null
    if (store?.id) {
      const { data: trustRow } = await supabase.rpc("get_store_trust_metrics", {
        p_store_id: store.id,
      })
      if (trustRow) {
        const row = trustRow as Record<string, any>
        trustMetrics = {
          storeId: String(row.store_id),
          storeName: row.store_name || store.name || null,
          logoUrl: row.logo_url || null,
          city: row.city || null,
          state: row.state || null,
          rating: Number(row.rating || 0),
          totalSales: Number(row.total_sales || 0),
          storeCreatedAt: row.store_created_at || null,
          isVerified: Boolean(row.is_verified),
          isNewStore: Boolean(row.is_new_store),
          totalOrders90d: Number(row.total_orders_90d || 0),
          onTimeResponseRate: row.on_time_response_rate != null ? Number(row.on_time_response_rate) : null,
          issueFreeRate: row.issue_free_rate != null ? Number(row.issue_free_rate) : null,
          slaBusinessDays: Number(row.sla_business_days || 2),
        }
      }
    }

    const policy = policyRow
      ? (() => {
          const normalized = normalizePolicyRow(policyRow, partnerId)
          if (!normalized.fullPolicyText.trim()) {
            normalized.fullPolicyText = buildDefaultPolicyText(store?.name)
          }
          return normalized
        })()
      : {
          partnerId,
          ...DEFAULT_POLICY,
          fullPolicyText: buildDefaultPolicyText(store?.name),
        }

    return successResponse({
      policy,
      trustMetrics,
      storeName: store?.name || null,
    })
  } catch (e: unknown) {
    return errorResponse(e instanceof Error ? e.message : "Erro ao carregar políticas da loja")
  }
}

export async function getPartnerReturnPolicyPublicAction(partnerId: string) {
  try {
    const supabase = getAdminClient()

    const [{ data: policyRow }, { data: store }, plan, capabilities] = await Promise.all([
      supabase.from("partner_return_policies").select("*").eq("partner_id", partnerId).maybeSingle(),
      supabase.from("stores").select("id, name, phone, business_info").eq("partner_id", partnerId).order("is_headquarters", { ascending: false }).limit(1).maybeSingle(),
      getPartnerPlan(partnerId).catch(() => null),
      resolveMarketplaceCapabilities(partnerId),
    ])

    // business_info do parceiro manda; o da loja é só fallback legado.
    const planSlug = plan?.slug || "free"
    const hasReturnsModule = capabilities.returnsViaDudit

    if (policyRow) {
      const policy = normalizePolicyRow(policyRow, partnerId)
      if (!policy.fullPolicyText.trim()) {
        policy.fullPolicyText = buildDefaultPolicyText(store?.name)
      }
      return successResponse({
        policy,
        storeName: store?.name || null,
        phone: store?.phone || capabilities.whatsappPhone,
        hasReturnsModule,
        planSlug,
        orderFlow: capabilities.baseOrderFlow,
      })
    }

    const policy = {
      partnerId,
      ...DEFAULT_POLICY,
      fullPolicyText: buildDefaultPolicyText(store?.name),
    }
    return successResponse({
      policy,
      storeName: store?.name || null,
      phone: store?.phone || capabilities.whatsappPhone,
      hasReturnsModule,
      planSlug,
      orderFlow: capabilities.baseOrderFlow,
      isDefault: true,
    })
  } catch (e: unknown) {
    return errorResponse(e instanceof Error ? e.message : "Erro ao carregar políticas da loja")
  }
}

