import "server-only"

import { createAdminClient } from "@/lib/supabase/server"
import { invalidateProductCache } from "@/lib/cache/invalidation"
import { revalidateStockMovements } from "@/lib/utils/revalidation"
import { reserveOrderInventory, releaseOrderInventory, finalizeOrderInventory } from "@/lib/stock/reservations"

/**
 * Internal server-only helper for appointment item inventory transitions.
 * MUST NEVER be exported from a `"use server"` module.
 */
export async function handleAppointmentItemsStockMovement(params: {
    appointmentId: string
    partnerId: string
    oldStatus: string | null
    newStatus: string
    userId: string
    storeId?: string | null
    paymentStatus?: string | null
    paidAmount?: number | null
    price?: number | null
}) {
    const supabase = createAdminClient()
    const { appointmentId, partnerId, newStatus, userId, storeId } = params

    // 1. Movement Classification
    const normalizeStr = (s: string | null | undefined) => String(s || '').trim().toLowerCase()
    const isWaitingOrActive = (s: string | null | undefined) => {
        const norm = normalizeStr(s)
        return ['reservado', 'confirmado', 'aguardando', 'em andamento', 'iniciado', 'in progress', 'pending'].includes(norm)
    }
    const isCompletedStatus = (s: string | null | undefined) => {
        const norm = normalizeStr(s)
        return ['concluído', 'concluido', 'completed', 'finalizado'].includes(norm)
    }
    const isCancelledStatus = (s: string | null | undefined) => {
        const norm = normalizeStr(s)
        return ['cancelado', 'canceled', 'cancelled', 'ausência', 'ausencia', 'absence'].includes(norm)
    }

    // Only allow full stock finalization for consumed items when appointment is fully paid
    const isFullyPaid = (() => {
        const ps = normalizeStr(params.paymentStatus)
        if (ps === 'paid' || ps === 'pago') return true
        const paidAmt = Number(params.paidAmount || 0)
        const totalPrice = Number(params.price || 0)
        if (paidAmt > 0 && totalPrice > 0 && paidAmt >= totalPrice - 0.009) return true
        return false
    })()

    let action: 'reserve' | 'finalize' | 'release' | null = null
    let finalizeConsumed = false

    if (isCancelledStatus(newStatus)) {
        action = 'release'
    } else if (isCompletedStatus(newStatus)) {
        action = 'finalize'
        finalizeConsumed = isFullyPaid
    } else if (isWaitingOrActive(newStatus)) {
        action = 'reserve'
    }

    if (!action) return

    // 2. Fetch items from appointment_items table
    const { data: appointmentItems } = await supabase
        .from("appointment_items")
        .select("product_id, variant_id, quantity, usage_type")
        .eq("appointment_id", appointmentId)

    if (!appointmentItems || appointmentItems.length === 0) return

    // 3. Execute Movements
    if (action === 'reserve') {
        const reservableItems = appointmentItems
            .filter((i: any) => i.product_id)
            .map((i: any) => ({
                product_id: i.product_id,
                variant_id: i.variant_id || null,
                quantity: Number(i.quantity),
            }))

        if (reservableItems.length > 0) {
            const result = await reserveOrderInventory({
                client: supabase,
                partnerId,
                orderId: appointmentId,
                items: reservableItems,
                storeId: storeId || null,
            })
            if (!result.success) {
                console.error(`[appointment_stock] reserve failed for ${appointmentId}:`, result.error)
            }
        }
    } else if (action === 'finalize') {
        if (finalizeConsumed) {
            const consumableItems = appointmentItems
                .filter((i: any) => i.usage_type === 'consumed' && i.product_id)
                .map((i: any) => ({
                    product_id: i.product_id,
                    variant_id: i.variant_id || null,
                    quantity: Number(i.quantity),
                }))

            if (consumableItems.length > 0) {
                const { data: existingMovements } = await supabase
                    .from("stock_movements")
                    .select("id")
                    .eq("partner_id", partnerId)
                    .eq("order_id", appointmentId)
                    .eq("movement_type", "out")
                    .limit(1)

                if (!existingMovements || existingMovements.length === 0) {
                    const result = await finalizeOrderInventory({
                        client: supabase,
                        partnerId,
                        orderId: appointmentId,
                        items: consumableItems,
                        createdBy: userId,
                        reason: "Uso em serviço",
                        notes: `Agendamento concluído e pago`,
                        storeId: storeId || null,
                    })
                    if (!result.success) {
                        console.error(`[appointment_stock] finalize (consumed) failed for ${appointmentId}:`, result.error)
                    }
                }
            }
        }

        const returnableItems = appointmentItems
            .filter((i: any) => i.usage_type === 'returnable' && i.product_id)
            .map((i: any) => ({
                product_id: i.product_id,
                variant_id: i.variant_id || null,
                quantity: Number(i.quantity),
            }))

        if (returnableItems.length > 0) {
            const result = await releaseOrderInventory({
                client: supabase,
                partnerId,
                orderId: appointmentId,
                items: returnableItems,
                storeId: storeId || null,
            })
            if (!result.success) {
                console.error(`[appointment_stock] release (returnable) failed for ${appointmentId}:`, result.error)
            }
        }
    } else if (action === 'release') {
        const allItems = appointmentItems
            .filter((i: any) => i.product_id)
            .map((i: any) => ({
                product_id: i.product_id,
                variant_id: i.variant_id || null,
                quantity: Number(i.quantity),
            }))

        if (allItems.length > 0) {
            const result = await releaseOrderInventory({
                client: supabase,
                partnerId,
                orderId: appointmentId,
                items: allItems,
                storeId: storeId || null,
            })
            if (!result.success) {
                console.error(`[appointment_stock] release failed for ${appointmentId}:`, result.error)
            }
        }
    }

    // 4. Invalidate Caches
    const productIds = Array.from(new Set(appointmentItems.filter((i: any) => i.product_id).map((i: any) => i.product_id))) as string[]
    for (const pid of productIds) {
        try {
            await invalidateProductCache(pid, partnerId, 'update', { silent: true })
        } catch (err) {
            console.error(`[appointment_stock] cache invalidation error for ${pid}:`, err)
        }
    }
    try {
        await revalidateStockMovements(partnerId)
    } catch (err) {
        console.error("[appointment_stock] revalidation error:", err)
    }
}
