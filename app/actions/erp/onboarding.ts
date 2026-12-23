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
import { normalizeActiveResources, resolveActiveResources, SYSTEM_RESOURCES_VERSION } from "@/lib/system-resources"
import { applyOnboardingGoalResources } from "@/lib/erp/onboarding-goals"
import { normalizeOpeningHours } from "@/lib/utils/opening-hours"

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

    let defaultFulfillmentModes = ["delivery", "pickup"]
    try {
        const { data: sfIntegration } = await admin
            .from("partner_integrations")
            .select("id")
            .eq("partner_id", params.partnerId)
            .eq("provider", "superfrete")
            .eq("status", "connected")
            .maybeSingle()
        if (sfIntegration?.id) {
            defaultFulfillmentModes = ["delivery", "pickup", "shipping"]
        }
    } catch { }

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
            fulfillment_modes: defaultFulfillmentModes,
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
    /** Objetivos exibidos no passo 1 para o modo atual (permite aplicar só os disponíveis). */
    availableGoals?: string[]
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

        // SECURITY: Mutating active ERP modules, order_flow, and payment methods requires owner/admin role
        const { roleId } = await requirePermission(partnerId, "dashboard", "view", user)
        if (roleId !== "owner" && roleId !== "admin") {
            return { success: false, error: "Apenas proprietários e administradores podem alterar a configuração inicial da empresa." }
        }

        const admin = getAdminClient()

        // 1. Busca dados do parceiro e loja
        const [partnerRes, storeRes] = await Promise.all([
            admin.from("partners").select("id, business_info").eq("id", partnerId).single(),
            admin.from("stores").select("id, name, business_info, opening_hours").eq("partner_id", partnerId).order("is_headquarters", { ascending: false }).limit(1).maybeSingle(),
        ])

        if (partnerRes.error || !partnerRes.data) {
            return { success: false, error: "Parceiro não encontrado" }
        }

        // `business_info` pode chegar como JSONB ou como string JSON. O helper
        // garante que o restante das flags (recursos, vendas, onboarding) não
        // seja apagado ao concluir o guia.
        const rawBusinessInfo = toBusinessInfoRecord(partnerRes.data.business_info)

        // Determinar order_flow padrão e recursos baseado no modo de negócio
        const businessMode = typeof rawBusinessInfo.mode === "string" && rawBusinessInfo.mode
            ? rawBusinessInfo.mode
            : "erp"
        const isQuickMode = businessMode === "quick" || businessMode === "showcase"
        const defaultOrderFlow = isQuickMode ? "whatsapp" : "dudit"

        const hasExplicitGoals = Array.isArray(goals)
        const goalList = (goals || []).filter((goal): goal is string => typeof goal === "string")
        const goalSet = new Set(goalList)
        const availableGoalSet = Array.isArray(input.availableGoals)
            ? new Set(input.availableGoals.filter((goal): goal is string => typeof goal === "string"))
            : null

        // Recursos atuais resolvidos (inclui defaults do modo quando o parceiro
        // ainda não salvou `activeResources`).
        const currentResources = resolveActiveResources(rawBusinessInfo as any)

        let newActiveResources: string[] | undefined
        if (hasExplicitGoals) {
            newActiveResources = normalizeActiveResources(
                applyOnboardingGoalResources({
                    mode: businessMode,
                    currentResources,
                    goals: goalList,
                    availableGoals: input.availableGoals,
                }),
            )
        }

        // No modo Vitrine (quick/showcase) o objetivo "Receber pedidos pela
        // Dudit" controla o fluxo de pedidos: marcado = checkout Dudit;
        // desmarcado = pedidos via WhatsApp.
        let nextOrderFlow = defaultOrderFlow
        if (isQuickMode && hasExplicitGoals) {
            nextOrderFlow = goalSet.has("dudit_orders") ? "dudit" : "whatsapp"
        }

        const completedAt = new Date().toISOString()

        const updatedBusinessInfo = {
            ...rawBusinessInfo,
            ...(newActiveResources
                ? {
                    activeResources: newActiveResources,
                    resourcesVersion: SYSTEM_RESOURCES_VERSION,
                }
                : {}),
            onboardingCompleted: true,
            onboardingGoals: goalList,
            onboardingCompletedAt: completedAt,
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

        // 3. Formas de pagamento (modo Vitrine): o objetivo "Configurar formas
        // de pagamento" liga/desliga a exibição dos métodos ativos na vitrine.
        let paymentMethodsChanged = false
        const paymentGoalAvailable =
            isQuickMode &&
            hasExplicitGoals &&
            (!availableGoalSet || availableGoalSet.has("payment_methods"))

        if (paymentGoalAvailable) {
            if (goalSet.has("payment_methods")) {
                // Garante ao menos um método ativo; não reativa métodos que o
                // lojista desligou individualmente se já existir algum ativo.
                const { data: methods, error: methodsError } = await admin
                    .from("payment_methods")
                    .select("id, is_active, type, payment_type, is_default")
                    .eq("partner_id", partnerId)

                if (methodsError) {
                    console.error("[ONBOARDING] Erro ao consultar formas de pagamento:", methodsError)
                    return { success: false, error: "Erro ao salvar formas de pagamento" }
                }

                const methodList = methods || []
                const hasActive = methodList.some((m: any) => m.is_active !== false)
                if (!hasActive) {
                    const fallback =
                        methodList.find(
                            (m: any) =>
                                m.type === "cash" ||
                                m.payment_type === "dinheiro" ||
                                m.is_default === true,
                        ) || methodList[0]

                    if (fallback?.id) {
                        const { error: activateError } = await admin
                            .from("payment_methods")
                            .update({ is_active: true })
                            .eq("id", fallback.id)
                            .eq("partner_id", partnerId)
                        if (activateError) {
                            console.error("[ONBOARDING] Erro ao ativar forma de pagamento:", activateError)
                            return { success: false, error: "Erro ao salvar formas de pagamento" }
                        }
                    } else {
                        const { error: insertError } = await admin.from("payment_methods").insert({
                            partner_id: partnerId,
                            name: "Dinheiro",
                            payment_type: "dinheiro",
                            type: "cash",
                            is_active: true,
                            is_default: true,
                        })
                        if (insertError) {
                            console.error("[ONBOARDING] Erro ao criar forma de pagamento padrão:", insertError)
                            return { success: false, error: "Erro ao salvar formas de pagamento" }
                        }
                    }
                    paymentMethodsChanged = true
                }
            } else {
                const { error: deactivateError } = await admin
                    .from("payment_methods")
                    .update({ is_active: false })
                    .eq("partner_id", partnerId)
                    .eq("is_active", true)

                if (deactivateError) {
                    console.error("[ONBOARDING] Erro ao desativar formas de pagamento:", deactivateError)
                    return { success: false, error: "Erro ao salvar formas de pagamento" }
                }
                paymentMethodsChanged = true
            }
        }

        // 4. Atualiza partners table (e stores table se houver)
        const updatePromises: Promise<any>[] = [
            admin.from("partners").update({
                business_info: updatedBusinessInfo,
                order_flow: nextOrderFlow,
            }).eq("id", partnerId),
        ]

        if (storeRes.data?.id) {
            const rawStoreBusinessInfo = toBusinessInfoRecord(storeRes.data.business_info)
            const rawOpeningHours = (storeRes.data as any).opening_hours
            const storeHoursMissingOrLegacy =
                rawOpeningHours == null ||
                Array.isArray(rawOpeningHours) ||
                (typeof rawOpeningHours === "object" && Object.keys(rawOpeningHours).length === 0)
            updatePromises.push(
                admin.from("stores").update({
                    business_info: {
                        ...rawStoreBusinessInfo,
                        ...(newActiveResources
                            ? {
                                activeResources: newActiveResources,
                                resourcesVersion: SYSTEM_RESOURCES_VERSION,
                            }
                            : {}),
                        onboardingCompleted: true,
                        onboardingGoals: goalList,
                        onboardingCompletedAt: completedAt,
                    },
                    // Garante expediente padrão na loja criada no cadastro, para
                    // o agendamento público funcionar sem passar por Dados do Negócio.
                    ...(storeHoursMissingOrLegacy
                        ? { opening_hours: normalizeOpeningHours(rawOpeningHours) }
                        : {}),
                }).eq("id", storeRes.data.id)
            )
        }

        const [partnerUpdateRes] = await Promise.all(updatePromises)

        if (partnerUpdateRes?.error) {
            console.error("[ONBOARDING] Erro ao atualizar business_info do parceiro:", partnerUpdateRes.error)
            return { success: false, error: "Erro ao salvar configurações do negócio" }
        }

        // Garante que o dono do negócio exista como profissional agendável.
        try {
            const { ensureOwnerPartnerUser } = await import("@/lib/services/partner-owner")
            await ensureOwnerPartnerUser(partnerId)
        } catch (ownerErr) {
            console.warn("[ONBOARDING] Owner partner user setup skipped:", ownerErr)
        }

        // 5. Invalidação de cache (expiração imediata para read-your-own-writes)
        try {
            updateTag(TAGS.partner(partnerId))
            updateTag(TAGS.products(partnerId))
            updateTag(TAGS.services(partnerId))
            updateTag(TAGS.userAccess(user.id))
            if (paymentMethodsChanged) {
                updateTag("payment-methods")
                updateTag(`payment-methods-${partnerId}`)
            }
        } catch {
            await safeRevalidateTag(TAGS.partner(partnerId))
            await safeRevalidateTag(TAGS.products(partnerId))
            await safeRevalidateTag(TAGS.services(partnerId))
            if (paymentMethodsChanged) {
                await safeRevalidateTag("payment-methods")
                await safeRevalidateTag(`payment-methods-${partnerId}`)
            }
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
