import { createHash } from "crypto"
import { redirect } from "next/navigation"
import { getCurrentUser } from "@/lib/auth/authorization"
import { createAdminClient } from "@/lib/supabase/server"
import { decryptCpfIfEncrypted } from "@/lib/crypto"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { formatPaymentMethodLabel } from "@/lib/utils/payment-method-label"
import { getDeliveryStatusLabelForType } from "@/lib/orders/status"
import { getReturnReasonLabel } from "@/lib/returns/types"
import { getSlaStatusLabel } from "@/lib/returns/policy"
import PrintLayout from "@/components/erp/shared/PrintLayout"
import OrderSummaryA4Preview, {
    type OrderSummaryA4Data,
    type OrderSummaryPaymentLine,
} from "@/components/marketplace/OrderSummaryA4Preview"

export const dynamic = "force-dynamic"

function formatDateTimeBr(iso?: string | null): string {
    if (!iso) return "-"
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return "-"
    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo",
    }).format(d)
}

function getDeliveryTypeLabel(deliveryType?: string | null): string {
    const key = String(deliveryType || "").toLowerCase().trim()
    switch (key) {
        case "delivery":
        case "shipping":
        case "carrier":
        case "correios":
            return "Entrega"
        case "pickup":
        case "retirada":
        case "store_pickup":
            return "Retirada na loja"
        case "digital":
            return "Entrega digital"
        case "service":
        case "in_person":
        case "presencial":
            return "Atendimento presencial"
        default:
            return key ? "Entrega" : "Não informado"
    }
}

function getPaymentProviderLabel(provider?: string | null): string {
    const key = String(provider || "").toLowerCase().trim()
    switch (key) {
        case "mercadopago":
        case "mercado_pago":
        case "mp":
            return "Mercado Pago"
        case "stripe":
            return "Stripe"
        case "asaas":
            return "Asaas"
        case "pagarme":
        case "pagar_me":
            return "Pagar.me"
        case "direct":
        case "direto":
        case "manual":
        case "store":
        case "":
            return "Pagamento direto na loja"
        default:
            return "Pagamento na plataforma"
    }
}

function getOtpDeliveryModeLabel(deliveryMode?: string | null): string {
    const key = String(deliveryMode || "").toLowerCase().trim()
    switch (key) {
        case "dudit_platform":
        case "dudit":
        case "platform":
            return "Entregador Dudit"
        case "store_own":
        case "own_delivery":
        case "seller":
        case "store":
            return "Entrega própria da loja"
        case "pickup":
        case "retirada":
        case "in_person":
            return "Retirada presencial"
        case "carrier":
        case "shipping":
            return "Transportadora"
        default:
            return "Entrega presencial"
    }
}

function getShipmentStatusLabel(status?: string | null): string {
    const key = String(status || "").toLowerCase().trim()
    switch (key) {
        case "delivered":
        case "entregue":
            return "Entregue"
        case "out_for_delivery":
            return "Saiu para entrega"
        case "in_transit":
            return "Em trânsito"
        case "posted":
        case "shipped":
        case "sent":
            return "Postado"
        case "ready":
        case "label_generated":
        case "paid":
            return "Etiqueta gerada"
        case "pending":
        case "created":
            return "Pendente"
        case "cancelled":
        case "canceled":
            return "Cancelado"
        default:
            return "Em andamento"
    }
}

function getReturnStatusLabel(status?: string | null): string {
    const key = String(status || "").toUpperCase().trim()
    switch (key) {
        case "PENDING_REVIEW":
            return "Pendente"
        case "UNDER_ANALYSIS":
        case "ESCALATED":
            return "Em análise"
        case "APPROVED":
            return "Aprovada"
        case "RESOLVED":
        case "COMPLETED":
            return "Concluída"
        case "CANCELLED":
            return "Cancelada"
        case "REJECTED":
            return "Recusada"
        case "EXPIRED":
            return "Expirada"
        case "WAITING_CUSTOMER":
        case "WAITING_ITEM_RETURN":
            return "Aguardando cliente"
        case "PROCESSING":
            return "Em processamento"
        default:
            return "Em andamento"
    }
}

function getChargebackStatusLabel(status?: string | null): string {
    const key = String(status || "").toLowerCase().trim()
    switch (key) {
        case "open":
            return "Em aberto"
        case "covered":
            return "Coberto pelo Mercado Pago"
        case "pending":
            return "Pendente"
        case "won":
            return "Ganho"
        case "lost":
            return "Perdido"
        case "documentation_required":
            return "Documentação solicitada"
        case "under_review":
            return "Em análise"
        default:
            return "Em análise"
    }
}

interface PageProps {
    params: Promise<{ id: string }>
    searchParams: Promise<{ mode?: string }>
}

export default async function PrintResumoPedidoPage({ params, searchParams }: PageProps) {
    const { id: orderId } = await params
    const resolvedSearchParams = await searchParams
    const requestedMode = resolvedSearchParams.mode || "auto"

    const user = await getCurrentUser()
    if (!user) {
        redirect("/auth/login")
    }

    const admin = createAdminClient()

    const { data: order, error: orderErr } = await admin
        .from("orders")
        .select(`
            id, order_number, partner_id, store_id, buyer_id, customer_id,
            customer_name, delivery_address,
            subtotal_original, total_amount, amount_paid, paid_amount,
            delivery_fee, shipping_total, delivery_payer, delivery_type, delivery_status,
            discount_total, discount_amount, discount_value,
            payment_method_discount_amount, payment_method_extra_amount,
            payment_method_interest_amount, payment_method_fee_amount, payment_method_fixed_fee_amount,
            additional_costs, payment_breakdown,
            situation, payment_method, payment_provider, mp_payment_id,
            posting_deadline_at, created_at, updated_at,
            order_items(id, product_name, quantity, product_price, subtotal),
            order_shipments(id, kind, carrier, service_name, tracking_number, status, created_at, delivered_at)
        `)
        .eq("id", orderId)
        .maybeSingle()

    if (orderErr) {
        console.error("[RESUMO_PEDIDO] Failed to load order:", orderErr)
        return (
            <div className="p-8 text-center text-brand-red font-bold font-sans">
                Não foi possível carregar os dados do pedido.
            </div>
        )
    }

    if (!order) {
        return (
            <div className="p-8 text-center text-brand-red font-bold font-sans">
                Pedido não encontrado.
            </div>
        )
    }

    // Verificar permissão: comprador dono do pedido (direto ou via customers vinculado) OU membro do parceiro
    let isBuyer = String(order.buyer_id || "") === user.id
    if (!isBuyer) {
        const candidateCustomerIds = Array.from(
            new Set([order.customer_id, order.buyer_id].filter((v): v is string => Boolean(v)))
        )
        if (candidateCustomerIds.length > 0) {
            const { data: linkedCustomer } = await admin
                .from("customers")
                .select("id")
                .in("id", candidateCustomerIds)
                .or(`user_id.eq.${user.id},marketplace_user_id.eq.${user.id}`)
                .limit(1)
                .maybeSingle()
            isBuyer = Boolean(linkedCustomer)
        }
    }

    let isPartnerMember = false
    if (order.partner_id) {
        const { data: pu } = await admin
            .from("partner_users")
            .select("role_id")
            .eq("partner_id", order.partner_id)
            .eq("user_id", user.id)
            .maybeSingle()
        isPartnerMember = Boolean(pu)
    }

    if (!isBuyer && !isPartnerMember) {
        return (
            <div className="p-8 text-center text-brand-red font-bold font-sans">
                Acesso negado. Você não possui permissão para visualizar este documento.
            </div>
        )
    }

    const mode: "buyer" | "seller" =
        requestedMode === "seller" && isPartnerMember
            ? "seller"
            : requestedMode === "buyer" && isBuyer
                ? "buyer"
                : isPartnerMember && !isBuyer
                    ? "seller"
                    : "buyer"

    const [storeRes, customerRes, returnsRes, otpRes, assignmentRes, chargebackRes] = await Promise.all([
        order.store_id
            ? admin
                .from("stores")
                .select("id, name, logo_url, cnpj, cpf, phone, inscricao_estadual, ie_isento, inscricao_municipal")
                .eq("id", order.store_id)
                .maybeSingle()
            : order.partner_id
                ? admin
                    .from("stores")
                    .select("id, name, logo_url, cnpj, cpf, phone, inscricao_estadual, ie_isento, inscricao_municipal")
                    .eq("partner_id", order.partner_id)
                    .order("is_headquarters", { ascending: false })
                    .limit(1)
                    .maybeSingle()
                : Promise.resolve({ data: null }),
        order.customer_id
            ? admin
                .from("customers")
                .select("id, name, phone, email")
                .eq("id", order.customer_id)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        admin
            .from("return_requests")
            .select("id, status, reason, reason_category, desired_resolution, sla_status, sla_due_at, sla_expired_at, reported_to_dudit_at, created_at")
            .eq("order_id", order.id)
            .is("deleted_at", null)
            .order("created_at", { ascending: false }),
        admin
            .from("order_delivery_otps")
            .select("delivery_mode, confirmed_at, confirmed_by, created_at")
            .eq("order_id", order.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        admin
            .from("delivery_assignments")
            .select("driver_id, status")
            .eq("order_id", order.id)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        admin
            .from("payment_chargebacks")
            .select("mp_chargeback_id, amount, status, reason, documentation_deadline, created_at")
            .eq("order_id", order.id)
            .order("created_at", { ascending: false })
            .limit(5),
    ])

    const store = storeRes.data as any
    const customer = customerRes.data as any
    const returns = (returnsRes.data || []) as any[]
    const otp = otpRes.data as any
    const assignment = assignmentRes.data as any
    const chargebacks = (chargebackRes.data || []) as any[]

    // Buscar endereço da loja (store_id -> fallback partner_id) + nome do entregador + mensagens
    const effectiveStoreId = store?.id || order.store_id
    const driverUserId = assignment?.driver_id || otp?.confirmed_by || null
    const returnIds = returns.map((r) => r.id)

    const [storeAddrRes, partnerAddrRes, driverProfileRes, messagesRes] = await Promise.all([
        effectiveStoreId
            ? admin
                .from("addresses")
                .select("street, number, complement, neighborhood, city, state, zip_code")
                .eq("store_id", effectiveStoreId)
                .limit(1)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        order.partner_id
            ? admin
                .from("addresses")
                .select("street, number, complement, neighborhood, city, state, zip_code")
                .eq("partner_id", order.partner_id)
                .order("is_default", { ascending: false })
                .limit(1)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        driverUserId
            ? admin
                .from("user_profiles")
                .select("full_name")
                .eq("user_id", driverUserId)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        returnIds.length > 0
            ? admin
                .from("return_messages")
                .select("sender_role, message, created_at")
                .in("return_request_id", returnIds)
                .order("created_at", { ascending: true })
                .limit(50)
            : Promise.resolve({ data: [] }),
    ])

    const messages = (messagesRes.data || []) as any[]

    // Documento do vendedor: CNPJ completo (público) OU CPF sempre mascarado (nunca exposto)
    let taxIdLine = ""
    const rawCnpj = String(store?.cnpj || "").replace(/\D/g, "")
    if (rawCnpj.length === 14) {
        taxIdLine = `CNPJ: ${rawCnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")}`
    } else if (store?.cpf) {
        try {
            const decrypted = String(await decryptCpfIfEncrypted(store.cpf)).replace(/\D/g, "")
            if (decrypted.length === 11) {
                taxIdLine = `CPF: ***.***.***-${decrypted.slice(-2)}`
            } else {
                taxIdLine = "CPF: ***.***.***-**"
            }
        } catch {
            taxIdLine = "CPF: ***.***.***-**"
        }
    }

    const storeAddr = (storeAddrRes.data?.street || storeAddrRes.data?.city)
        ? storeAddrRes.data
        : partnerAddrRes.data
    const hasNumber = storeAddr?.number !== null && storeAddr?.number !== undefined && String(storeAddr.number).trim() !== ""
    const streetLine = storeAddr?.street
        ? hasNumber
            ? `${storeAddr.street}, ${storeAddr.number}`
            : `${storeAddr.street}, S/N`
        : ""
    const cityState = [storeAddr?.city, storeAddr?.state].filter(Boolean).join("/")
    const neighborhoodCityState = [storeAddr?.neighborhood, cityState].filter(Boolean).join(" - ")
    const addressLine = [streetLine, neighborhoodCityState].filter(Boolean).join("\n")

    // Breakdown financeiro completo (itens, descontos, frete, juros, taxas de pagamento, outros custos)
    const items = ((order.order_items as any[]) || []).map((item) => {
        const qty = Number(item.quantity || 0)
        const unitPrice = Number(item.product_price || 0)
        const subtotal = Number(item.subtotal ?? unitPrice * qty)
        return {
            id: String(item.id),
            productName: String(item.product_name || "Item"),
            quantity: qty,
            unitPrice,
            subtotal,
        }
    })

    const computedItemsSum = items.reduce((acc, i) => acc + i.subtotal, 0)
    const itemsSubtotal = Number(order.subtotal_original || 0) > 0 ? Number(order.subtotal_original) : computedItemsSum
    const discountTotal = Math.max(
        Number(order.discount_total || 0),
        Number(order.discount_amount || 0) + Number(order.payment_method_discount_amount || 0)
    )
    const deliveryFee = Number(order.shipping_total ?? order.delivery_fee ?? 0)
    const additionalCosts = Number(order.additional_costs || 0)

    const breakdownArray: any[] = Array.isArray(order.payment_breakdown) ? order.payment_breakdown : []
    let paymentInterestAmount = Number(order.payment_method_interest_amount || 0)
    let paymentFeeAmount =
        Number(order.payment_method_fee_amount || 0) + Number(order.payment_method_fixed_fee_amount || 0)

    if (breakdownArray.length > 0 && paymentInterestAmount <= 0 && paymentFeeAmount <= 0) {
        let sumInterest = 0
        let sumFees = 0
        for (const entry of breakdownArray) {
            const feeBearerCustomer = entry?.feeBearer === "customer"
            const instBearerCustomer = entry?.installmentFeeBearer === "customer" || entry?.adjustmentType === "interest"
            const entryInterest = Number(entry?.interestAmount ?? entry?.installmentCostAmount ?? 0)
            const entryFee = Number(entry?.feeAmount || 0) + Number(entry?.fixedFeeAmount || 0)
            if (instBearerCustomer && entryInterest > 0) sumInterest += entryInterest
            if (feeBearerCustomer && entryFee > 0) sumFees += entryFee
        }
        paymentInterestAmount = sumInterest
        paymentFeeAmount = sumFees
    }

    // Fallback: se existir payment_method_extra_amount maior que a soma detalhada, coloca a diferença em taxas de pagamento
    const extraTotal = Number(order.payment_method_extra_amount || 0)
    if (extraTotal > paymentInterestAmount + paymentFeeAmount + 0.009) {
        paymentFeeAmount = Number((extraTotal - paymentInterestAmount).toFixed(2))
    }

    const paymentLines: OrderSummaryPaymentLine[] = breakdownArray
        .filter((entry) => Number(entry?.amount ?? entry?.effectiveAmount ?? 0) > 0)
        .map((entry) => {
            const baseLabel = formatPaymentMethodLabel(entry?.method, entry?.paymentTypeId) || "Pagamento"
            const installments = Number(entry?.installmentNumber || 0)
            const label = installments > 1 ? `${baseLabel} (${installments}x)` : baseLabel
            return {
                label,
                amount: Number(entry?.amount ?? entry?.effectiveAmount ?? 0),
            }
        })

    const breakdownMpPaymentId = breakdownArray.find((e) => e?.mpPaymentId)?.mpPaymentId
    const mpPaymentId = order.mp_payment_id
        ? String(order.mp_payment_id)
        : breakdownMpPaymentId
            ? String(breakdownMpPaymentId)
            : null

    const breakdownProvider = breakdownArray.find((e) => e?.provider)?.provider
    const effectiveProvider = order.payment_provider || breakdownProvider || (mpPaymentId ? "mercadopago" : null)

    const driverFullName = driverProfileRes.data?.full_name ? String(driverProfileRes.data.full_name).trim() : null
    const otpModeLabel = otp?.delivery_mode ? getOtpDeliveryModeLabel(otp.delivery_mode) : null
    const driverLabel = driverFullName
        ? otpModeLabel
            ? `${driverFullName} (${otpModeLabel})`
            : driverFullName
        : otpModeLabel

    const generatedAt = new Date().toISOString()
    const hashPayload = JSON.stringify({
        orderId: order.id,
        orderNumber: order.order_number,
        mpPaymentId,
        amountPaid: order.amount_paid ?? order.paid_amount ?? order.total_amount,
        taxIdLine,
        otpConfirmedAt: otp?.confirmed_at || null,
        returnsCount: returns.length,
        messagesCount: messages.length,
        generatedAt,
    })
    const integrityHash = createHash("sha256").update(hashPayload).digest("hex").slice(0, 24).toUpperCase()

    const partnerAvatar = store?.logo_url ? getR2ImageUrl(store.logo_url) : undefined
    const partnerName = store?.name || "Loja parceira"
    const orderNumber = String(order.order_number || order.id.slice(0, 8))

    const summaryData: OrderSummaryA4Data = {
        mode,
        orderNumber,
        orderCreatedAtLabel: formatDateTimeBr(order.created_at),
        generatedAtLabel: formatDateTimeBr(generatedAt),
        integrityHash,
        partnerName,
        partnerAvatar,
        partnerHeader: {
            fantasyName: partnerName,
            legalName: "",
            addressLine: addressLine || "Endereço não informado",
            taxIdLine,
            phone: store?.phone || null,
        },
        customerName: customer?.name || order.customer_name || undefined,
        customerPhone: customer?.phone || null,
        customerEmail: customer?.email || null,
        customerAddress: order.delivery_address || null,
        itemsSubtotal,
        discountTotal,
        deliveryFee,
        deliveryPayer: order.delivery_payer || null,
        paymentInterestAmount,
        paymentFeeAmount,
        additionalCosts,
        totalAmount: Number(order.total_amount || 0),
        amountPaid: Number(order.amount_paid ?? order.paid_amount ?? order.total_amount ?? 0),
        paymentLines,
        paymentMethodLabel: formatPaymentMethodLabel(order.payment_method, null) || "Não informado",
        paymentProviderLabel: getPaymentProviderLabel(effectiveProvider),
        mpPaymentId,
        deliveryTypeLabel: getDeliveryTypeLabel(order.delivery_type),
        deliveryStatusLabel: getDeliveryStatusLabelForType(order.delivery_status, order.delivery_type),
        driverLabel,
        postingDeadlineLabel: order.posting_deadline_at ? formatDateTimeBr(order.posting_deadline_at) : null,
        otpConfirmedLabel: otp?.confirmed_at
            ? `Validado em ${formatDateTimeBr(otp.confirmed_at)} (${getOtpDeliveryModeLabel(otp.delivery_mode)})`
            : "Não confirmado por código",
        items,
        shipments: ((order.order_shipments as any[]) || []).map((s) => ({
            id: String(s.id),
            carrierLabel: String(s.carrier || s.service_name || "Transportadora"),
            trackingNumber: String(s.tracking_number || "Não informado"),
            statusLabel: getShipmentStatusLabel(s.status),
            deliveredAtLabel: formatDateTimeBr(s.delivered_at),
        })),
        returns: returns.map((r) => ({
            id: String(r.id),
            createdAtLabel: formatDateTimeBr(r.created_at),
            reasonLabel: getReturnReasonLabel(r.reason_category || r.reason),
            statusLabel: getReturnStatusLabel(r.status),
            slaLabel:
                r.sla_status === "vencido"
                    ? `Prazo vencido em ${formatDateTimeBr(r.sla_expired_at)}`
                    : getSlaStatusLabel(r.sla_status),
        })),
        messages: messages.map((m) => ({
            senderLabel:
                m.sender_role === "customer"
                    ? "Comprador"
                    : m.sender_role === "seller"
                        ? "Vendedor"
                        : "Sistema",
            createdAtLabel: formatDateTimeBr(m.created_at),
            message: String(m.message || ""),
        })),
        chargebacks: chargebacks.map((c) => ({
            chargebackId: String(c.mp_chargeback_id),
            amount: Number(c.amount || 0),
            statusLabel: getChargebackStatusLabel(c.status),
            deadlineLabel: formatDateTimeBr(c.documentation_deadline),
        })),
    }

    return (
        <PrintLayout paperSize="a4">
            <OrderSummaryA4Preview data={summaryData} printMode />
        </PrintLayout>
    )
}
