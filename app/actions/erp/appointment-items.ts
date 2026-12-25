"use server"

import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { buildPostgrestImatchOr } from "@/lib/search/accent-insensitive"
import { requireStorePermission, requireUser } from "@/lib/auth/authorization"
import { requirePermission } from "@/lib/permissions/access"
import { getCurrentPartnerContext } from "@/lib/auth/partner-context"
import { createAdminClient } from "@/lib/supabase/server"
import { logAuditEvent } from "@/lib/services/timeline.service"
import { errorResponse, successResponse } from "@/lib/utils/action-helpers"
import { invalidateProductCache } from "@/lib/cache/invalidation"
import { revalidateStockMovements } from "@/lib/utils/revalidation"
import { getVariantFinalPrice } from "@/lib/services/variant-pricing"

export type AppointmentItemInput = {
    id?: string
    product_id?: string | null
    variant_id?: string | null
    service_id?: string | null
    name: string
    quantity: number
    usage_type: 'consumed' | 'returnable' | 'reference'
}

export async function getAppointmentItemsAction(appointmentId: string) {
    try {
        const ctx = await getCurrentPartnerContext()
        if (!ctx?.partnerId) return errorResponse("ERP não selecionado")

        await requirePermission(ctx.partnerId, "appointments", "view")
        const supabase = createAdminClient()

        const { data: appointment, error: appointmentError } = await supabase
            .from("appointments")
            .select("id, store_id")
            .eq("id", appointmentId)
            .eq("partner_id", ctx.partnerId)
            .maybeSingle()
        if (appointmentError || !appointment) return errorResponse("Agendamento não encontrado")
        if (appointment.store_id) {
            await requireStorePermission(appointment.store_id, ctx.partnerId, "appointments", "view")
        }

        // Fetch appointment items with product and service details in a single query using joins
        const { data: itemsData, error: itemsError } = await supabase
            .from("appointment_items")
            .select(`
                id, 
                appointment_id, 
                product_id, 
                variant_id, 
                service_id, 
                name, 
                quantity, 
                usage_type, 
                created_at, 
                updated_at,
                products(name, sku, stock_available, images),
                services(name)
            `)
            .eq("appointment_id", appointmentId)
            .order("created_at", { ascending: true })
            .limit(500)

        if (itemsError) {
            console.error("getAppointmentItemsAction error:", itemsError)
            return errorResponse("Erro ao buscar itens do agendamento")
        }

        const items = (itemsData || []).map((item: any) => {
            const p = item.products
            const s = item.services
            return {
                id: item.id,
                appointmentId: item.appointment_id,
                productId: item.product_id,
                variantId: item.variant_id,
                serviceId: item.service_id,
                name: item.name,
                quantity: item.quantity,
                usageType: item.usage_type,
                createdAt: item.created_at,
                updatedAt: item.updated_at,
                product: p ? {
                    name: p.name,
                    sku: p.sku || 'N/A',
                    image: p.images?.[0] || null,
                    stock: p.stock_available ?? 0,
                } : null,
                serviceName: s?.name || null,
            }
        })

        return successResponse(items)
    } catch (err: any) {
        console.error("getAppointmentItemsAction error:", err)
        return errorResponse("Erro interno ao buscar itens")
    }
}

export async function saveAppointmentItemsAction(
    appointmentId: string,
    items: AppointmentItemInput[]
) {
    try {
        const user = await requireUser()
        const ctx = await getCurrentPartnerContext()
        if (!ctx?.partnerId) return errorResponse("ERP não selecionado")
        const partnerId = ctx.partnerId
        const userId = user.id

        await requirePermission(partnerId, "appointments", "edit")
        const supabase = createAdminClient()

        const { data: appointment, error: appointmentError } = await supabase
            .from("appointments")
            .select("id, store_id")
            .eq("id", appointmentId)
            .eq("partner_id", partnerId)
            .maybeSingle()
        if (appointmentError || !appointment) return errorResponse("Agendamento não encontrado")
        if (appointment.store_id) {
            await requireStorePermission(appointment.store_id, partnerId, "appointments", "edit")
        }

        // Get existing items to track changes for history
        const { data: existingItems } = await supabase
            .from("appointment_items")
            .select("id, name, quantity, usage_type")
            .eq("appointment_id", appointmentId)

        const existingMap = new Map((existingItems || []).map((i: any) => [i.id, i]))
        const newIds = new Set(items.filter(i => !i.id).map(() => crypto.randomUUID()))
        const incomingIds = new Set(items.filter(i => i.id).map(i => i.id))

        // Delete items that were removed
        const toDelete = (existingItems || [])
            .filter((e: any) => !incomingIds.has(e.id))
            .map((e: any) => e.id)

        if (toDelete.length > 0) {
            const { error: delError } = await supabase
                .from("appointment_items")
                .delete()
                .in("id", toDelete)
                .eq("appointment_id", appointmentId)

            if (delError) {
                console.error("saveAppointmentItemsAction delete error:", delError)
                return errorResponse("Erro ao remover itens antigos")
            }
        }

        // Upsert items
        for (const item of items) {
            const payload = {
                appointment_id: appointmentId,
                product_id: item.product_id || null,
                variant_id: item.variant_id || null,
                service_id: item.service_id || null,
                name: item.name,
                quantity: item.quantity,
                usage_type: item.usage_type,
            }

            if (item.id && existingMap.has(item.id)) {
                const { error: updError } = await supabase
                    .from("appointment_items")
                    .update(payload)
                    .eq("id", item.id)
                    .eq("appointment_id", appointmentId)

                if (updError) {
                    console.error("saveAppointmentItemsAction update error:", updError)
                    return errorResponse(`Erro ao atualizar item "${item.name}"`)
                }
            } else {
                const { error: insError } = await supabase
                    .from("appointment_items")
                    .insert({ ...payload })

                if (insError) {
                    console.error("saveAppointmentItemsAction insert error:", insError)
                    return errorResponse(`Erro ao adicionar item "${item.name}"`)
                }
            }
        }

        // Log audit event
        const changeLines: string[] = []
        const totalItems = items.length
        changeLines.push(`atualizou itens de estoque (${totalItems} item${totalItems !== 1 ? 'ns' : ''})`)

        await logAuditEvent({
            partnerId,
            actorUserId: userId,
            entityType: "appointment",
            entityId: appointmentId,
            actionType: "updated",
            changeLines,
            metadata: { itemCount: totalItems },
            source: "manual",
        })

        // Invalidate caches for affected products
        const productIds = Array.from(new Set(items.filter(i => i.product_id).map(i => i.product_id!)))
        for (const pid of productIds) {
            await invalidateProductCache(pid, partnerId, 'update', { silent: true })
        }
        await revalidateStockMovements(partnerId)

        return successResponse({ count: items.length })
    } catch (err: any) {
        console.error("saveAppointmentItemsAction error:", err)
        return errorResponse("Erro interno ao salvar itens")
    }
}

export async function fetchProductsByIdsAction(productIds: string[], partnerId?: string) {
    try {
        if (!productIds.length) return []
        let resolvedPartnerId = partnerId
        if (!resolvedPartnerId) {
            const ctx = await getCurrentPartnerContext()
            resolvedPartnerId = ctx?.partnerId
        }
        if (!resolvedPartnerId) return []
        await requirePermission(resolvedPartnerId, "appointments", "view")
        const supabase = createAdminClient()
        const { data } = await supabase
            .from("products")
            .select("id, name, sku, stock_quantity, stock_available, min_stock, images, product_variants(id, stock_available)")
            .eq("partner_id", resolvedPartnerId)
            .in("id", productIds)
        return (data || []).map((p: any) => ({
            id: p.id,
            name: p.name,
            sku: p.sku || 'N/A',
            stock: p.stock_available ?? 0,
            minStock: p.min_stock || 0,
            image: p.images?.[0] || null,
            variants: (p.product_variants || []).map((v: any) => ({
                id: v.id,
                stock: v.stock_available ?? 0,
            })),
        }))
    } catch (err) {
        console.error("fetchProductsByIdsAction error:", err)
        return []
    }
}

export async function getPartnerPlanAction() {
    try {
        const ctx = await getCurrentPartnerContext()
        if (!ctx?.partnerId) return { slug: 'free' }

        const supabase = createAdminClient()
        const { data: subscription } = await supabase
            .from("subscriptions")
            .select("plan_id, status")
            .eq("partner_id", ctx.partnerId)
            .in("status", ["active", "trialing", "past_due"])
            .single()

        if (!subscription) return { slug: 'free' }

        const { data: plan } = await supabase
            .from("plans")
            .select("slug")
            .eq("id", subscription.plan_id)
            .single()

        return { slug: plan?.slug || 'free' }
    } catch (err) {
        console.error("getPartnerPlanAction error:", err)
        return { slug: 'free' }
    }
}

export async function searchProductsForAppointmentItems(query: string, storeId?: string | null) {
    if (!query || query.trim().length < 2) return []

    try {
        const ctx = await getCurrentPartnerContext()
        if (!ctx?.partnerId) return []

        await requirePermission(ctx.partnerId, "stock_movements", "view")
        const supabase = createAdminClient()
        const searchOr = buildPostgrestImatchOr(["name", "sku"], query)
        if (!searchOr) return []

        let sb = supabase
            .from("products")
            .select("id, name, sku, price, promotional_price, category_id, stock_available, images, product_variants(id, variant_name, sku, price_adjustment, stock_available)")
            .eq("partner_id", ctx.partnerId)
            .eq("is_active", true)
            .or(searchOr)

        const storeFilter = storeId || ctx.activeStoreId
        if (storeFilter) {
            await requireStorePermission(storeFilter, ctx.partnerId, "stock_movements", "view")
            sb = sb.eq("store_id", storeFilter)
        }

        const { data, error } = await sb.limit(10)

        if (error) {
            console.error("Error searching products for appointment items:", error)
            return []
        }

        return (data || []).map((p: any) => ({
            id: p.id,
            name: p.name,
            sku: p.sku || 'N/A',
            price: p.price || 0,
            promotional_price: p.promotional_price,
            category_id: p.category_id || null,
            stock: p.stock_available ?? 0,
            image: p.images && p.images.length > 0 ? p.images[0] : null,
            variants: (p.product_variants || []).map((variant: any) => ({
                id: variant.id,
                name: variant.variant_name,
                sku: variant.sku,
                stock: variant.stock_available ?? 0,
                price: getVariantFinalPrice(p.price, variant.price_adjustment),
            })),
        }))
    } catch (err) {
        console.error("searchProductsForAppointmentItems error:", err)
        return []
    }
}
