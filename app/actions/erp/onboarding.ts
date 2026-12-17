"use server"

import { getAdminClient } from "@/lib/supabase/admin"
import { requireUser } from "@/lib/auth/authorization"
import { requirePermission } from "@/lib/permissions/access"
import { toBusinessInfoRecord } from "@/lib/business-info"
import { updateTag } from "next/cache"
import { safeRevalidateTag, safeRevalidatePath } from "@/lib/utils/revalidation"
import { TAGS } from "@/lib/utils/revalidation-tags"
import { generateSKUBase, generateSKUWithSuffix } from "@/lib/utils/code-generators"
import { sanitizeInput } from "@/lib/input-validator"
import { sanitizeRichText } from "@/lib/security/rich-text-sanitizer"
import { moderateProductContent } from "@/lib/moderation/product-moderation"

type AdminClient = ReturnType<typeof getAdminClient>

const getBrasiliaTime = () => new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString()

const isUniqueViolation = (error: any) =>
    error?.code === "23505" || String(error?.message || "").toLowerCase().includes("unique")

async function createInitialService(
    admin: AdminClient,
    params: {
        partnerId: string
        storeId: string | null
        name: string
        price: number
        description?: string
        durationMinutes: number
    }
): Promise<{ id?: string; error?: string }> {
    const skuBase = generateSKUBase(params.name)
    const now = getBrasiliaTime()
    const payload: Record<string, any> = {
        partner_id: params.partnerId,
        store_id: params.storeId,
        name: sanitizeInput(params.name, 150),
        description: params.description ? sanitizeRichText(params.description) : null,
        sku: skuBase,
        unit: "Sessão",
        cost_price: 0,
        price: params.price,
        price_type: "fixed",
        billing_unit: "per_service",
        duration_minutes: Math.max(10, Number(params.durationMinutes) || 45),
        buffer_minutes: 0,
        service_type: "in_person",
        show_in_marketplace: true,
        show_price_in_store: true,
        tags: [],
        resources: [],
        assigned_staff: { all: true, staff_ids: [] },
        status: "ativo",
        fulfillment_modes: ["on_site"],
        payment_requirement: "full_payment",
        images: [],
        is_unavailable_type: false,
        moderation_status: "approved",
        created_at: now,
        updated_at: now,
    }

    let lastError: any = null
    for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) payload.sku = generateSKUWithSuffix(skuBase, attempt)
        const { data, error } = await admin.from("services").insert(payload).select("id").single()
        if (!error && data?.id) return { id: data.id }
        if (error && isUniqueViolation(error)) {
            lastError = error
            continue
        }
        return { error: error?.message || "Falha ao cadastrar serviço" }
    }
    return { error: lastError?.message || "Falha ao cadastrar serviço" }
}

async function createInitialProduct(
    admin: AdminClient,
    params: {
        partnerId: string
        storeId: string | null
        name: string
        price: number
        brand?: string
        description?: string
    }
): Promise<{ id?: string; error?: string }> {
    const skuBase = generateSKUBase(params.name)
    const now = getBrasiliaTime()

    let lastError: any = null
    for (let attempt = 0; attempt < 3; attempt++) {
        const sku = attempt > 0 ? generateSKUWithSuffix(skuBase, attempt) : skuBase
        const productPayload = {
            partner_id: params.partnerId,
            store_id: params.storeId || null,
            name: sanitizeInput(params.name, 150),
            description: params.description ? sanitizeRichText(params.description) : null,
            price: params.price,
            promotional_price: null,
            cost_price: 0,
            stock_quantity: 1,
            min_stock: 0,
            max_stock: 0,
            sku,
            brand: params.brand || null,
            condition: "Novo",
            product_type: "Físico",
            status: "ativo",
            images: [],
            is_on_promotion: false,
            show_price_in_store: true,
            show_in_marketplace: true,
            allow_sell_without_stock: false,
            availability_value: 0,
            availability_unit: "Dias",
            technical_specs: {},
            fulfillment_modes: ["delivery", "pickup"],
            tags: [],
            moderation_status: "approved",
            created_at: now,
            updated_at: now,
        }

        const { data, error } = await admin.rpc("create_product_transaction", {
            p_product: productPayload,
            p_variants: [],
            p_suppliers: [],
        })

        if (!error && data?.id) {
            const productId = String(data.id)
            if (params.brand) {
                await admin.from("products").update({ brand: params.brand }).eq("id", productId)
            }
            await admin
                .from("product_fiscal_profiles")
                .upsert(
                    { product_id: productId, cst_ibs_cbs: "000", c_class_trib: "000001" },
                    { onConflict: "product_id" },
                )
            return { id: productId }
        }

        if (error && isUniqueViolation(error)) {
            lastError = error
            continue
        }
        return { error: error?.message || "Falha ao cadastrar produto" }
    }
    return { error: lastError?.message || "Falha ao cadastrar produto" }
}

export type ERPOnboardingWizardInput = {
    partnerId: string
    goals?: string[]
    firstItem?: {
        name: string
        price: number
        itemType?: "service" | "product"
        durationMinutes?: number
        brand?: string
        description?: string
    } | null
}

export async function completeERPOnboardingWizardAction(input: ERPOnboardingWizardInput) {
    try {
        const user = await requireUser()
        if (!user) {
            return { success: false, error: "Não autenticado" }
        }

        const { partnerId, goals, firstItem } = input
        if (!partnerId) {
            return { success: false, error: "Parceiro não informado" }
        }

        // O guia vive no dashboard: basta acesso a ele para concluir. Exigir
        // `products.create` impedia quem desativou o recurso Produtos de
        // finalizar o guia - o botão voltava para a home sem conseguir sair.
        // A criação do primeiro item tem as próprias verificações de permissão.
        await requirePermission(partnerId, "dashboard", "view", user)

        const admin = getAdminClient()

        // 1. Busca dados do parceiro e loja
        const [partnerRes, storeRes] = await Promise.all([
            admin.from("partners").select("id, business_info").eq("id", partnerId).single(),
            admin.from("stores").select("id, name, business_info").eq("partner_id", partnerId).order("is_headquarters", { ascending: false }).limit(1).maybeSingle(),
        ])

        if (partnerRes.error || !partnerRes.data) {
            return { success: false, error: "Parceiro não encontrado" }
        }

        // `business_info` pode chegar como JSONB ou como string JSON. O helper
        // garante que o restante das flags (recursos, vendas, onboarding) não
        // seja apagado ao concluir o guia.
        const rawBusinessInfo = toBusinessInfoRecord(partnerRes.data.business_info)

        // Determinar order_flow padrão e recursos baseado no modo de negócio
        const businessMode = rawBusinessInfo.mode || "erp"
        const isQuickMode = businessMode === "quick" || businessMode === "showcase"
        const isDesapegoMode = businessMode === "desapego"
        const defaultOrderFlow = isQuickMode ? "whatsapp" : "dudit"

        let newActiveResources = Array.isArray(rawBusinessInfo.activeResources)
            ? [...rawBusinessInfo.activeResources]
            : undefined

        if (isDesapegoMode && Array.isArray(goals) && goals.length > 0) {
            const hasProd = goals.includes("products") || goals.includes("product")
            const hasServ = goals.includes("services") || goals.includes("service")
            const active: string[] = ["showcase"]
            if (hasProd) active.push("products")
            if (hasServ) active.push("services")
            if (active.length > 1) {
                newActiveResources = active
            }
        }

        const updatedBusinessInfo = {
            ...rawBusinessInfo,
            ...(newActiveResources ? { activeResources: newActiveResources } : {}),
            onboardingCompleted: true,
            onboardingGoals: goals || [],
            onboardingCompletedAt: new Date().toISOString(),
        }

        const storeId = storeRes.data?.id || null

        // 2. Cadastra o primeiro item se fornecido (antes de marcar o guia como concluído,
        // para que uma falha não faça o usuário achar que o item foi criado).
        let createdItemId: string | null = null
        if (firstItem && firstItem.name?.trim() && Number(firstItem.price) > 0) {
            const trimmedName = firstItem.name.trim()
            const trimmedDescription = firstItem.description?.trim() || undefined
            const trimmedBrand = firstItem.brand?.trim() || undefined
            const numPrice = Number(firstItem.price)
            const itemType = firstItem.itemType || "service"

            await requirePermission(partnerId, itemType === "service" ? "services" : "products", "create", user)

            const moderation = await moderateProductContent({
                name: trimmedName,
                description: trimmedDescription,
                userId: partnerId,
            })
            if (!moderation.valid) {
                return { success: false, error: moderation.error || "Conteúdo não aprovado pela moderação" }
            }

            const result = itemType === "service"
                ? await createInitialService(admin, {
                    partnerId,
                    storeId,
                    name: trimmedName,
                    price: numPrice,
                    description: trimmedDescription,
                    durationMinutes: Math.max(10, Number(firstItem.durationMinutes || 45)),
                })
                : await createInitialProduct(admin, {
                    partnerId,
                    storeId,
                    name: trimmedName,
                    price: numPrice,
                    brand: trimmedBrand,
                    description: trimmedDescription,
                })

            if (result.error || !result.id) {
                console.error("[ONBOARDING] Falha ao criar item inicial:", result.error)
                return { success: false, error: `Não foi possível cadastrar o item: ${result.error || "erro desconhecido"}` }
            }
            createdItemId = result.id
        }

        // 3. Atualiza partners table (e stores table se houver)
        const updatePromises: Promise<any>[] = [
            admin.from("partners").update({
                business_info: updatedBusinessInfo,
                order_flow: defaultOrderFlow,
            }).eq("id", partnerId),
        ]

        if (storeRes.data?.id) {
            const rawStoreBusinessInfo = toBusinessInfoRecord(storeRes.data.business_info)
            updatePromises.push(
                admin.from("stores").update({
                    business_info: {
                        ...rawStoreBusinessInfo,
                        onboardingCompleted: true,
                        onboardingGoals: goals || [],
                        onboardingCompletedAt: new Date().toISOString(),
                    },
                }).eq("id", storeRes.data.id)
            )
        }

        const [partnerUpdateRes] = await Promise.all(updatePromises)

        if (partnerUpdateRes?.error) {
            console.error("[ONBOARDING] Erro ao atualizar business_info do parceiro:", partnerUpdateRes.error)
            return { success: false, error: "Erro ao salvar configurações do negócio" }
        }

        // 4. Invalidação de cache (expiração imediata para read-your-own-writes)
        try {
            updateTag(TAGS.partner(partnerId))
            updateTag(TAGS.products(partnerId))
            updateTag(TAGS.services(partnerId))
            updateTag(TAGS.userAccess(user.id))
        } catch {
            await safeRevalidateTag(TAGS.partner(partnerId))
            await safeRevalidateTag(TAGS.products(partnerId))
            await safeRevalidateTag(TAGS.services(partnerId))
        }
        await safeRevalidatePath("/erp", "layout")
        await safeRevalidatePath("/erp/inicio")

        return {
            success: true,
            createdItemId,
            businessInfo: updatedBusinessInfo,
        }
    } catch (e: any) {
        console.error("[ONBOARDING] Erro inesperado no wizard:", e)
        return { success: false, error: e.message || "Erro ao concluir o onboarding" }
    }
}
