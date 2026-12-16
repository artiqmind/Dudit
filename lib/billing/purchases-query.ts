import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import { resolveBillingPartnerScope } from "@/lib/billing/auth-helper"
import type { BillingFilters, BillingPageData } from "@/lib/billing/types"

/**
 * Applies the billing list filters to a Supabase query builder.
 * Kept in a shared module so server actions and composite page loaders stay
 * on the exact same filtering rules.
 */
export function applyPurchasesFilters(query: any, filters?: BillingFilters, skipPartnerId = false) {
    if (!skipPartnerId && filters?.partner_id) {
        query = query.eq("partner_id", filters.partner_id)
    }
    if (filters?.purchase_type && filters.purchase_type !== "all") {
        if (Array.isArray(filters.purchase_type)) {
            if (filters.purchase_type.length === 1) {
                query = query.eq("purchase_type", filters.purchase_type[0])
            } else if (filters.purchase_type.length > 1) {
                query = query.in("purchase_type", filters.purchase_type)
            }
        } else {
            query = query.eq("purchase_type", filters.purchase_type)
        }
    }
    if (filters?.status) {
        if (Array.isArray(filters.status)) {
            if (filters.status.length === 1) {
                query = query.eq("status", filters.status[0])
            } else if (filters.status.length > 1) {
                query = query.in("status", filters.status)
            }
        } else {
            query = query.eq("status", filters.status)
        }
    }
    if (filters?.gateway) {
        query = query.eq("gateway", filters.gateway)
    }
    if (filters?.search) {
        query = query.or(`description.ilike.%${filters.search}%,purchase_type.ilike.%${filters.search}%`)
    }
    if (filters?.date_from) {
        query = query.gte("created_at", filters.date_from)
    }
    if (filters?.date_to) {
        query = query.lte("created_at", filters.date_to)
    }
    return query
}

/**
 * Loads one page of billing purchases for the given user.
 *
 * This is the same logic used by `listPurchasesPageAction`, extracted so the
 * subscription page can fetch its invoice history in the same request as the
 * plan/subscription payload instead of paying another server-action roundtrip.
 */
export async function loadPurchasesPage(
    user: any,
    page: number = 1,
    pageSize: number = 20,
    filters?: BillingFilters,
    sortBy?: string,
    sortDir?: "asc" | "desc",
): Promise<BillingPageData> {
    const scope = await resolveBillingPartnerScope(user, filters?.partner_id)
    if (!scope.allowed) {
        return { data: [], total: 0, page, pageSize }
    }

    const admin = getAdminClient()
    let dataQuery = admin
        .from("billing_purchases")
        .select("*, partners!billing_purchases_partner_id_fkey(id, stores(name)), billing_payments(payment_method_type)", { count: "exact" })

    if (scope.partnerIds) {
        if (scope.partnerIds.length === 1) {
            dataQuery = dataQuery.eq("partner_id", scope.partnerIds[0])
        } else {
            dataQuery = dataQuery.in("partner_id", scope.partnerIds)
        }
    }

    dataQuery = applyPurchasesFilters(dataQuery, filters, true)
        .order(sortBy || "created_at", { ascending: sortDir === "asc" })
        .range((page - 1) * pageSize, (page - 1) * pageSize + pageSize - 1)

    const { data, count, error } = await dataQuery

    if (error) {
        console.error("[Billing] loadPurchasesPage error:", error.message)
        return { data: [], total: 0, page, pageSize }
    }

    return {
        data: (data || []).map((item: any) => {
            const firstPayment = (item.billing_payments && item.billing_payments[0]) || null
            return {
                ...item,
                partner_name: item.partners?.stores?.[0]?.name || null,
                payment_method_type: firstPayment?.payment_method_type || null,
            }
        }),
        total: count ?? 0,
        page,
        pageSize,
    }
}
