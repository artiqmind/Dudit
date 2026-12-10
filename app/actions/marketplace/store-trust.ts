"use server"

import { createAdminClient } from "@/lib/supabase/server"
import { errorResponse, successResponse } from "@/lib/utils/action-helpers"

export interface StoreTrustMetrics {
  storeId: string
  storeName: string | null
  logoUrl: string | null
  city: string | null
  state: string | null
  rating: number
  totalSales: number
  storeCreatedAt: string | null
  isVerified: boolean
  isNewStore: boolean
  totalOrders90d: number
  onTimeResponseRate: number | null
  issueFreeRate: number | null
  slaBusinessDays: number
}

export async function getStoreTrustMetricsAction(params: {
  storeId?: string | null
  partnerId?: string | null
}) {
  try {
    const admin = createAdminClient()
    let targetStoreId = params.storeId || null

    if (!targetStoreId && params.partnerId) {
      const { data: store } = await admin
        .from("stores")
        .select("id")
        .eq("partner_id", params.partnerId)
        .order("is_headquarters", { ascending: false })
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle()
      targetStoreId = store?.id || null
    }

    if (!targetStoreId) {
      return errorResponse("Loja não encontrada")
    }

    const { data, error } = await admin.rpc("get_store_trust_metrics", {
      p_store_id: targetStoreId,
    })

    if (error) throw error
    if (!data) return errorResponse("Métricas indisponíveis")

    const row = data as Record<string, any>
    const metrics: StoreTrustMetrics = {
      storeId: String(row.store_id),
      storeName: row.store_name || null,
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

    return successResponse({ metrics })
  } catch (err: any) {
    return errorResponse(err?.message || "Erro ao carregar indicadores da loja")
  }
}
