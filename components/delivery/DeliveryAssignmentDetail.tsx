"use client"

import React, { useState, useEffect, useCallback, useRef } from "react"
import { useRouter } from "next/navigation"
import { AnimatePresence } from "framer-motion"
import { FadeIn } from "@/components/animations/FadeIn"
import {
    Badge,
    Button,
    FormSection,
    InfoCard,
    ActionsDropdown,
    DropdownItem,
    Pagination,
    ListItem,
    Accordion,
    IconPlaceholder,
    Tooltip,
} from "@/components/reusable"
import BottomSheet from "@/components/BottomSheet"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/reusable/Tabs"
import { HistoryTimeline, type HistoryEntry } from "@/components/erp/shared/HistoryTimeline"
import { useSidebar } from "@/lib/sidebar-context"
import { toast } from "@/hooks/use-notification"
import {
    transitionMyDeliveryAssignmentAction,
    markSingleOrderDeliveredAction,
} from "@/app/actions/delivery-drivers"
import { checkOrderDeliveryOtpRequirementAction } from "@/app/actions/delivery-otp"
import { triggerDriverLocationCapture } from "./DriverLocationBeacon"
import { DeliveryOtpModal } from "@/components/delivery/DeliveryOtpModal"
import {
    ChevronLeftIcon,
    TruckIcon,
    CheckCircleIcon,
    PhoneIcon,
    WhatsappIcon,
    MapPinIcon,
    BoxIcon,
    MoneyIcon,
    StoreIcon,
} from "@/lib/icons"
import { formatCurrency, formatDateTime, formatQuantityWithUnit } from "@/lib/utils"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { formatPaymentMethodLabel } from "@/lib/utils/payment-method-label"
import { getPaymentStatusMeta, getDeliveryStatusMeta } from "@/lib/orders/status"
import { type DeliveryAssignmentItem } from "./DeliveryAssignmentListRow"
import PaymentStatusModal from "@/components/erp/orders/PaymentStatusModal"
import AvailableDeliveriesMap from "./AvailableDeliveriesMap"
import DeliveryOrderDetailSheet from "@/components/erp/deliveries/DeliveryOrderDetailSheet"
import { formatDeliveryItemDimensions } from "./item-dimensions"

const NEXT_STATUS: Record<
    string,
    { status: "picked_up" | "out_for_delivery"; label: string; shortLabel: string }
> = {
    accepted: { status: "picked_up", label: "Confirmar Retirada na Loja", shortLabel: "Confirmar Retirada" },
    picked_up: { status: "out_for_delivery", label: "Iniciar Rota para o Cliente", shortLabel: "Iniciar Rota" },
}

const ITEMS_PER_PAGE = 10

export default function DeliveryAssignmentDetail({
    assignment: initial,
    onBack,
}: {
    assignment: DeliveryAssignmentItem & {
        store_name?: string
        store_phone?: string
        store_address?: string
        store_logo_url?: string
        out_for_delivery_at?: string
        failed_at?: string
    }
    onBack?: () => void
}) {
    const router = useRouter()
    const { setHeaderOverride } = useSidebar()
    const [assignment, setAssignment] = useState<any>(initial)
    const [loading, setLoading] = useState(false)
    const [selectedOrderForDetail, setSelectedOrderForDetail] = useState<any>(null)
    const [isOrderDetailSheetOpen, setIsOrderDetailSheetOpen] = useState(false)
    const [orderDeliveredMap, setOrderDeliveredMap] = useState<Record<string, boolean>>({})
    const [showPaymentModal, setShowPaymentModal] = useState(false)
    const [selectedPaymentOrder, setSelectedPaymentOrder] = useState<any>(null)

    const [activeTab, setActiveTab] = useState("resumo")
    const [itemsPage, setItemsPage] = useState(1)

    const [isScrolled, setIsScrolled] = useState(false)
    const scrollContainerRef = useRef<HTMLDivElement>(null)
    const handleScroll = useCallback(() => {
        if (scrollContainerRef.current) setIsScrolled(scrollContainerRef.current.scrollTop > 5)
    }, [])

    const ordersList = React.useMemo(() => {
        if (assignment.orders && assignment.orders.length > 0) {
            return assignment.orders
        }
        return [
            {
                order_id: assignment.order_id,
                order_number: assignment.order_number,
                position: 1,
                customer_name: assignment.customer_name,
                customer_phone: assignment.customer_phone,
                delivery_address: assignment.delivery_address,
                total_amount: assignment.total_amount,
                delivery_fee: assignment.delivery_fee,
                payment_method: assignment.payment_method,
                payment_status: assignment.payment_status,
                items: assignment.items || [],
                notes: assignment.notes,
            },
        ]
    }, [assignment])
    const routeMapOffers = React.useMemo(() => [assignment], [assignment])

    useEffect(() => {
        if (ordersList.length > 0) {
            setOrderDeliveredMap(prev => {
                const next = { ...prev }
                ordersList.forEach((o: any) => {
                    if (o.delivery_status === "delivered" || o.status === "delivered") {
                        next[o.order_id] = true
                    }
                })
                return next
            })
        }
    }, [ordersList])

    const totalRouteDeliveryFee = React.useMemo(() => {
        if (assignment.orders && assignment.orders.length > 0) {
            return assignment.orders.reduce((sum: number, o: any) => sum + Number(o.delivery_fee || 0), 0)
        }
        return Number(assignment.delivery_fee || 0)
    }, [assignment])

    const totalRouteAmount = React.useMemo(() => {
        return ordersList.reduce((sum: number, o: any) => sum + Number(o.total_amount || 0), 0)
    }, [ordersList])

    const selectedOrderIsPaid = ["paid", "concluído", "concluido", "approved", "pago"].includes(
        String(selectedOrderForDetail?.situation || selectedOrderForDetail?.payment_status || "").toLowerCase()
    )

    const hasUnpaidPayment = React.useMemo(() => {
        return ordersList.some((o: any) => {
            const isPaid = ["paid", "concluído", "concluido", "approved", "pago"].includes(
                (o.payment_status || assignment.payment_status || "").toLowerCase()
            ) || ["paid", "concluído", "concluido", "approved", "pago"].includes(
                (o.situation || "").toLowerCase()
            )
            return !isPaid
        })
    }, [ordersList, assignment])

    const isSingleDelivered = React.useMemo(() => {
        if (assignment.status === "delivered") return true
        const firstOrder = ordersList[0]
        if (!firstOrder) return false
        const fId = firstOrder.order_id || firstOrder.id
        return Boolean(
            orderDeliveredMap[fId] ||
            firstOrder.delivery_status === "delivered" ||
            firstOrder.status === "delivered"
        )
    }, [assignment.status, ordersList, orderDeliveredMap])

    const buildOrderForModal = React.useCallback((orderData: any, fallbackAssignment: any) => {
        return {
            id: orderData?.order_id || orderData?.id || fallbackAssignment.order_id,
            order_number: orderData?.order_number || fallbackAssignment.order_number,
            total_amount: Number(orderData?.total_amount || fallbackAssignment.total_amount || 0),
            paid_amount: Number(orderData?.paid_amount || orderData?.amount_paid || fallbackAssignment.paid_amount || 0),
            payment_method: orderData?.payment_method || fallbackAssignment.payment_method,
            situation: orderData?.payment_status || orderData?.situation || fallbackAssignment.payment_status || fallbackAssignment.situation,
            payment_breakdown: orderData?.payment_breakdown || fallbackAssignment.payment_breakdown,
            order_items: orderData?.items || orderData?.order_items || fallbackAssignment.items || [],
            customer_name: orderData?.customer_name || fallbackAssignment.customer_name || "Cliente",
            created_at: orderData?.created_at || fallbackAssignment.created_at || fallbackAssignment.ordered_at,
        }
    }, [])

    const orderNumberDisplay = assignment.order_number
        ? `#${assignment.order_number}`
        : `#${String(assignment.order_id).slice(0, 8)}`

    const cleanStorePhone = (assignment.store_phone || "").replace(/\D/g, "")

    const storeMapsUrl = assignment.store_address
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(assignment.store_address)}`
        : null
    const storeWhatsappUrl = cleanStorePhone ? `https://wa.me/55${cleanStorePhone}` : null

    const pageTitle = `Entrega ${assignment.delivery_number ? `#${assignment.delivery_number}` : orderNumberDisplay}`

    const handleBackClick = useCallback(() => {
        if (onBack) onBack()
        else router.push("/entregadores")
    }, [onBack, router])

    useEffect(() => {
        setHeaderOverride({
            title: pageTitle,
            onBack: handleBackClick,
            isSubPage: true,
        })
        return () => setHeaderOverride(null)
    }, [pageTitle, handleBackClick, setHeaderOverride])

    const [otpModalState, setOtpModalState] = useState<{
        isOpen: boolean
        orderId?: string
        orderNumber?: string
        customerName?: string
    } | null>(null)

    const handleOtpConfirm = async (code: string) => {
        if (!otpModalState) return { success: false, error: "Pedido não selecionado." }

        setLoading(true)
        const res = await markSingleOrderDeliveredAction({
            assignmentId: assignment.assignment_id,
            orderId: otpModalState.orderId!,
            deliveryOtp: code,
        })
        setLoading(false)
        if (!res.success) return { success: false, error: res.error }
        setOrderDeliveredMap((current) => ({ ...current, [otpModalState.orderId!]: true }))
        triggerDriverLocationCapture("status_change")
        toast.success(`Pedido #${otpModalState.orderNumber || ""} entregue com sucesso!`)
        const allDone = ordersList.every((order: any) => String(order.order_id || order.id) === otpModalState.orderId || orderDeliveredMap[String(order.order_id || order.id)])
        if (allDone) setAssignment((current: any) => ({ ...current, status: "delivered", delivered_at: new Date().toISOString() }))
        return { success: true }
    }

    const advance = async () => {
        const next = NEXT_STATUS[assignment.status]
        if (!next) return

        setLoading(true)
        const res = await transitionMyDeliveryAssignmentAction({
            assignmentId: assignment.assignment_id,
            status: next.status,
        })
        setLoading(false)

        if (!res.success) {
            toast.error(res.error || "Não foi possível avançar o status.")
            return
        }

        setAssignment((prev: any) => ({ ...prev, status: next.status }))
        triggerDriverLocationCapture("status_change")
        toast.success(`Status atualizado para "${next.label}"!`)
    }

    // Build history entries explicitly
    const historyEntries: HistoryEntry[] = []
    if (assignment.assigned_at) {
        historyEntries.push({ id: "assigned", actor_name: "Sistema", change_lines: ["Entrega atribuída ao entregador"], created_at: assignment.assigned_at, entry_type: "status" })
    }
    if (assignment.accepted_at) {
        historyEntries.push({ id: "accepted", actor_name: "Você", change_lines: ["Aceitou a entrega"], created_at: assignment.accepted_at, entry_type: "status" })
    }
    if (assignment.picked_up_at) {
        historyEntries.push({ id: "picked_up", actor_name: "Você", change_lines: ["Retirou o pedido no estabelecimento"], created_at: assignment.picked_up_at, entry_type: "status" })
    }
    if (assignment.out_for_delivery_at) {
        historyEntries.push({ id: "out_for_delivery", actor_name: "Você", change_lines: ["Iniciou rota de entrega"], created_at: assignment.out_for_delivery_at, entry_type: "status" })
    }
    if (assignment.delivered_at) {
        historyEntries.push({ id: "delivered", actor_name: "Você", change_lines: ["Entrega confirmada com sucesso"], created_at: assignment.delivered_at, entry_type: "status" })
    }
    if (assignment.failed_at) {
        historyEntries.push({ id: "failed", actor_name: "Você", change_lines: [`Falha registrada: ${assignment.failure_reason || "Não informado"}`], created_at: assignment.failed_at, entry_type: "cancel" })
    }

    // Items pagination
    const items = React.useMemo(() => {
        if (assignment.items && assignment.items.length > 0) return assignment.items
        const list: any[] = []
        for (const order of ordersList) {
            for (const item of (order.items || [])) {
                list.push({
                    ...item,
                    order_number: order.order_number,
                    customer_name: order.customer_name,
                })
            }
        }
        return list
    }, [assignment, ordersList])
    const totalItemPages = Math.ceil(items.length / ITEMS_PER_PAGE) || 1
    const paginatedItems = items.slice((itemsPage - 1) * ITEMS_PER_PAGE, itemsPage * ITEMS_PER_PAGE)

    return (
        <>
            <FadeIn>
                <div className="flex flex-col h-[calc(100vh-65px)] bg-white dark:bg-dark-background overflow-hidden">
                    <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v)} className="flex flex-col h-full w-full">
                        <div ref={scrollContainerRef} onScroll={handleScroll} className="grid flex-1 grid-cols-1 overflow-y-auto w-full relative pb-20 md:pb-0 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">

                            {/* Sticky Header */}
                            <div className="sticky top-0 z-30 w-full max-w-[1300px] mx-auto bg-white dark:bg-dark-surface border-b transition-all duration-500 ease-in-out lg:col-start-1 lg:row-start-1 lg:mx-0 lg:max-w-none">
                                <div className="max-w-[1300px] mx-auto relative px-4 md:px-6 md:pt-4 lg:max-w-none">

                                    <div className="flex items-center justify-between gap-3 py-2 md:py-0">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <Button variant="filled" onClick={handleBackClick} className="h-10 w-10 shrink-0 rounded-full p-0 flex items-center justify-center">
                                                <ChevronLeftIcon className="h-5 w-5 text-brand-inactive-text dark:text-dark-body" />
                                            </Button>
                                            <div className="min-w-0">
                                                <h1 className="truncate text-xl font-bold text-brand-dark dark:text-dark-heading md:text-2xl">{pageTitle}</h1>
                                                <p className="mt-0.5 truncate text-xs text-brand-inactive-text dark:text-dark-body md:text-sm">
                                                                            <span>Criado em {formatDateTime(assignment.created_at || assignment.assigned_at)} • </span>
                                                                            <Tooltip text="Entregador da Rede Dudit">
                                                                                <img src="/images/Icon.png" alt="Dudit" className="inline-block h-3.5 w-3.5 shrink-0 cursor-help object-contain align-[-2px]" />
                                                                            </Tooltip>
                                                                            <span>{assignment.driver_name || assignment.full_name || "Entregador"}</span>
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-2">
                                            {NEXT_STATUS[assignment.status] && (
                                                <Button variant="default" onClick={advance} disabled={loading} isLoading={loading}>
                                                    {NEXT_STATUS[assignment.status].label}
                                                </Button>
                                            )}
                                            <ActionsDropdown>
                                                {storeMapsUrl && <DropdownItem onClick={() => window.open(storeMapsUrl, "_blank")}><MapPinIcon size={16} /> Abrir local de coleta no Maps</DropdownItem>}
                                                {cleanStorePhone && <DropdownItem onClick={() => window.open(`tel:${cleanStorePhone}`, "_self")}><PhoneIcon size={16} /> Ligar para o estabelecimento</DropdownItem>}
                                                {storeWhatsappUrl && <DropdownItem onClick={() => window.open(storeWhatsappUrl, "_blank")}><WhatsappIcon size={16} /> WhatsApp do estabelecimento</DropdownItem>}
                                            </ActionsDropdown>
                                        </div>
                                    </div>
                                    <div className="pt-2 md:pt-4">
                                        <TabsList className="bg-transparent p-0 gap-6 w-full justify-start border-b border-brand-border dark:border-dark-border">
                                            <TabsTrigger value="resumo">Dados Gerais</TabsTrigger>
                                            <TabsTrigger value="itens" className="hidden lg:inline-flex">Itens do Pedido ({items.length})</TabsTrigger>
                                            <TabsTrigger value="historico" className="hidden lg:inline-flex">Histórico</TabsTrigger>
                                            <TabsTrigger value="mapa" className="lg:hidden">Mapa da Rota</TabsTrigger>
                                        </TabsList>
                                    </div>
                                </div>
                            </div>

                            {/* Tab Content */}
                            <div className="min-w-0 px-3 py-4 md:px-6 md:py-6 lg:col-start-1 lg:row-start-2">
                                <AnimatePresence mode="wait">
                                    {activeTab === "resumo" && (
                                        <FadeIn key="resumo" className="block">
                                            <div className="grid grid-cols-1 gap-y-8 relative">
                                                {/* LEFT MAIN COLUMN */}
                                                <div className="col-span-12 space-y-6">
                                                    {assignment.notes && <InfoCard title="Instruções do Pedido" message={assignment.notes} color="orange" />}
                                                    <div className="overflow-hidden rounded-2xl border border-brand-border dark:border-dark-border">
                                                        <div className="border-b border-brand-border bg-brand-gray p-6 dark:border-dark-border dark:bg-dark-border/50">
                                                            <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">Pedidos Vinculados ({ordersList.length})</span>
                                                        </div>
                                                        <div className="divide-y divide-brand-border bg-white dark:divide-dark-border dark:bg-dark-surface">
                                                            {ordersList.map((order: any, idx: number) => {
                                                                const orderId = String(order.order_id || order.id || "")
                                                                const isOrderDelivered = Boolean(orderDeliveredMap[orderId] || order.delivery_status === "delivered" || order.status === "delivered")
                                                                const paymentMeta = getPaymentStatusMeta(order.payment_status || order.situation || "pending")
                                                                const resolvedOrderStatus = isOrderDelivered
                                                                    ? "delivered"
                                                                    : (order.status && !["pending", "not_sent"].includes(String(order.status).toLowerCase()) ? order.status : (order.delivery_status || assignment.status))
                                                                const deliveryMeta = getDeliveryStatusMeta(resolvedOrderStatus)
                                                                const displayId = order.order_number || `#${orderId.slice(0, 8).toUpperCase()}`

                                                                return (
                                                                    <div key={orderId || idx} className="flex items-center justify-between gap-4 p-4 transition-colors hover:bg-gray-50 dark:hover:bg-dark-border/40">
                                                                        <button onClick={() => { setSelectedOrderForDetail(order); setIsOrderDetailSheetOpen(true) }} className="min-w-0 flex-1 text-left">
                                                                            <p className="truncate text-sm font-bold text-brand-dark dark:text-dark-heading">{displayId}</p>
                                                                            <p className="truncate text-xs font-medium text-brand-inactive-text dark:text-dark-body">{order.customer_name || "Cliente"} • {formatCurrency(Number(order.total_amount || 0))}</p>
                                                                            <p className="mt-1 truncate text-xs text-brand-inactive-text dark:text-dark-body">{order.delivery_address || "Endereço de entrega não informado"}</p>
                                                                        </button>
                                                                        <div className="flex shrink-0 items-center gap-2">
                                                                            <Tooltip text={paymentMeta.label}>
                                                                                <span className="inline-flex">
                                                                                    <span className="hidden lg:inline-flex"><Badge variant={paymentMeta.variant} icon={<MoneyIcon />}>{paymentMeta.label}</Badge></span>
                                                                                    <span className="inline-flex lg:hidden"><Badge variant={paymentMeta.variant} icon={<MoneyIcon />} /></span>
                                                                                </span>
                                                                            </Tooltip>
                                                                            <Tooltip text={deliveryMeta.label}>
                                                                                <span className="inline-flex">
                                                                                    <span className="hidden lg:inline-flex"><Badge variant={deliveryMeta.variant} icon={<TruckIcon />}>{deliveryMeta.label}</Badge></span>
                                                                                    <span className="inline-flex lg:hidden"><Badge variant={deliveryMeta.variant} icon={<TruckIcon />} /></span>
                                                                                </span>
                                                                            </Tooltip>

                                                                        </div>
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>
                                                    </div>
                                                    {/* Store Section */}
                                                    <FormSection title="Local de Coleta (Estabelecimento)">
                                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                                            <div className="space-y-1 min-w-0">
                                                                <h3 className="font-bold text-base text-brand-dark dark:text-dark-heading truncate">
                                                                    {assignment.store_name || assignment.partner_name || "Estabelecimento Parceiro"}
                                                                </h3>
                                                                {assignment.store_address && (
                                                                    <p className="text-xs text-brand-inactive-text dark:text-dark-body flex items-start gap-1">
                                                                        <MapPinIcon size={14} className="shrink-0 text-brand-inactive-text mt-0.5" />
                                                                        <span>{assignment.store_address}</span>
                                                                    </p>
                                                                )}
                                                            </div>
                                                            <div className="shrink-0">
                                                                <ActionsDropdown
                                                                    trigger={
                                                                        <Button variant="outline" size="sm">Opções</Button>
                                                                    }
                                                                >
                                                                    {storeMapsUrl && (
                                                                        <DropdownItem onClick={() => window.open(storeMapsUrl, "_blank")}>
                                                                            <MapPinIcon size={16} /> Abrir Rota no Maps
                                                                        </DropdownItem>
                                                                    )}
                                                                    {cleanStorePhone && (
                                                                        <DropdownItem onClick={() => window.open(`tel:${cleanStorePhone}`, "_self")}>
                                                                            <PhoneIcon size={16} /> Ligar para o Estabelecimento
                                                                        </DropdownItem>
                                                                    )}
                                                                    {storeWhatsappUrl && (
                                                                        <DropdownItem onClick={() => window.open(storeWhatsappUrl, "_blank")}>
                                                                            <WhatsappIcon size={16} /> WhatsApp
                                                                        </DropdownItem>
                                                                    )}
                                                                </ActionsDropdown>
                                                            </div>
                                                        </div>
                                                    </FormSection>

                                                </div>

                                                {/* RIGHT SIDEBAR COLUMN with divider */}
                                                <div className="col-span-12 space-y-6">
                                                    <FormSection title="Remuneração e Valores" hasSeparator>
                                                        <InfoCard
                                                            title="Sua Taxa de Entrega (Total)"
                                                            message={formatCurrency(totalRouteDeliveryFee)}
                                                            color="green"
                                                        />
                                                        <div className="space-y-3 text-sm mt-4">
                                                            <div className="flex justify-between items-center text-sm">
                                                                <span className="text-brand-inactive-text dark:text-dark-body font-medium">Total de Paradas</span>
                                                                <span className="font-bold text-brand-dark dark:text-dark-heading">{ordersList.length}</span>
                                                            </div>
                                                            <div className="flex justify-between items-center text-sm">
                                                                <span className="text-brand-inactive-text dark:text-dark-body font-medium">Valor Total dos Pedidos</span>
                                                                <span className="font-bold text-brand-dark dark:text-dark-heading">{formatCurrency(totalRouteAmount)}</span>
                                                            </div>
                                                            {ordersList.length === 1 && (
                                                                <>
                                                                    <div className="flex justify-between items-center text-sm">
                                                                        <span className="text-brand-inactive-text dark:text-dark-body font-medium">Forma de Pagamento</span>
                                                                        <span className="font-bold text-brand-dark dark:text-dark-heading">
                                                                            {formatPaymentMethodLabel(ordersList[0]?.payment_method || assignment.payment_method, null) || "Não informada"}
                                                                        </span>
                                                                    </div>
                                                                    <div className="flex justify-between items-center text-sm">
                                                                        <span className="text-brand-inactive-text dark:text-dark-body font-medium">Situação do Pagamento</span>
                                                                        <span className="font-bold text-brand-dark dark:text-dark-heading">{getPaymentStatusMeta(ordersList[0]?.payment_status || ordersList[0]?.situation || assignment.payment_status).label}</span>
                                                                    </div>
                                                                </>
                                                            )}
                                                        </div>
                                                        {ordersList.length === 1 && hasUnpaidPayment && (
                                                            <div className="pt-3 border-t border-brand-border dark:border-dark-border mt-4">
                                                                {isSingleDelivered ? (
                                                                    assignment.payment_confirmed_at ? (
                                                                        <div className="rounded-xl bg-emerald-50 p-3 text-center text-xs font-semibold text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400">
                                                                            Recebimento confirmado
                                                                        </div>
                                                                    ) : (
                                                                        <Button
                                                                            variant="outline"
                                                                            onClick={() => {
                                                                                setSelectedPaymentOrder(buildOrderForModal(ordersList[0], assignment))
                                                                                setShowPaymentModal(true)
                                                                            }}
                                                                            disabled={loading}
                                                                            className="w-full"
                                                                        >
                                                                            Processar Pagamento
                                                                        </Button>
                                                                    )
                                                                ) : null}
                                                            </div>
                                                        )}
                                                    </FormSection>

                                                    <FormSection title="Informações da Entrega" hasSeparator>
                                                        <div className="space-y-3 text-sm">
                                                            {([
                                                                ["Criada", assignment.assigned_at],
                                                                ["Aceita", assignment.accepted_at],
                                                                ["Retirada na loja", assignment.picked_up_at],
                                                                ["Saída para entrega", assignment.out_for_delivery_at],
                                                                ["Conclusão", assignment.completed_at || assignment.delivered_at],
                                                            ] as const).map(([label, value]) => value ? (
                                                                <div key={label} className="flex items-center justify-between gap-3">
                                                                    <span className="text-brand-inactive-text dark:text-dark-body">{label}</span>
                                                                    <span className="text-right font-medium text-brand-dark dark:text-dark-heading">{formatDateTime(value)}</span>
                                                                </div>
                                                            ) : null)}
                                                        </div>
                                                    </FormSection>
                                                </div>
                                            </div>
                                        </FadeIn>
                                    )}

                                    {activeTab === "mapa" && (
                                        <FadeIn key="mapa" className="h-full lg:hidden">
                                            <div className="h-[calc(100dvh-190px)] w-full overflow-hidden rounded-2xl border border-brand-border bg-white dark:border-dark-border dark:bg-dark-surface">
                                                <AvailableDeliveriesMap offers={routeMapOffers as any} drawRoute includePickup bare />
                                            </div>
                                        </FadeIn>
                                    )}

                                    {activeTab === "itens" && (
                                        <FadeIn key="itens" className="block">
                                            <FormSection title={`Itens do Pedido (${items.length})`}>
                                                {items.length === 0 ? (
                                                    <div className="py-12 flex flex-col items-center justify-center text-center">
                                                        <IconPlaceholder
                                                            icon={BoxIcon}
                                                            title="Nenhum item detalhado"
                                                            subtitle="Os itens individuais não foram especificados para este pedido."
                                                        />
                                                    </div>
                                                ) : ordersList.length > 1 ? (
                                                    <div className="space-y-4">
                                                        {ordersList.map((order: any, oIdx: number) => {
                                                            const orderItems = order.items || []
                                                            return (
                                                                <Accordion
                                                                    key={order.order_id || oIdx}
                                                                    title={
                                                                        <span className="font-bold text-sm text-brand-dark dark:text-dark-heading">
                                                                            Parada {oIdx + 1} · {orderItems.length} {orderItems.length === 1 ? "item" : "itens"}
                                                                        </span>
                                                                    }
                                                                    defaultOpen={oIdx === 0}
                                                                >
                                                                    <div className="divide-y divide-brand-border dark:divide-dark-border pt-2">
                                                                        {orderItems.map((it: any, idx: number) => {
                                                                            const itemImg = getR2ImageUrl(it.product_variants?.variant_options?.image || it.products?.images || it.images || it.image_url || it.image || null, "thumbnail")
                                                                            const qty = Number(it.quantity || 1)
                                                                            const unit = it.unit || it.products?.unit || "un"
                                                                            const dimensions = formatDeliveryItemDimensions(it)

                                                                            return (
                                                                                <div key={it.id || idx} className="py-4 flex items-center gap-4 first:pt-0 last:pb-0">
                                                                                    <div className="flex items-center gap-4 min-w-0">
                                                                                        <div className="w-14 h-14 shrink-0 rounded-full overflow-hidden bg-brand-gray dark:bg-dark-border/50 border border-brand-border dark:border-dark-border flex items-center justify-center">
                                                                                            <img
                                                                                                src={itemImg}
                                                                                                alt={it.name || it.product_name || "Produto"}
                                                                                                className="w-full h-full object-cover"
                                                                                                onError={(e: any) => { e.currentTarget.src = "/images/Placeholder.png" }}
                                                                                            />
                                                                                        </div>
                                                                                        <div className="min-w-0">
                                                                                            <h4 className="font-bold text-base text-brand-dark dark:text-dark-heading truncate">
                                                                                                {it.name || it.product_name || "Produto sem nome"}
                                                                                            </h4>
                                                                                            <div className="mt-1 text-sm text-brand-inactive-text dark:text-dark-body">
                                                                                                {formatQuantityWithUnit(qty, unit)}{dimensions ? ` · ${dimensions}` : ""}
                                                                                            </div>
                                                                                        </div>
                                                                                    </div>
                                                                                </div>
                                                                            )
                                                                        })}
                                                                    </div>
                                                                </Accordion>
                                                            )
                                                        })}
                                                    </div>
                                                ) : (
                                                    <div className="space-y-4">
                                                        <div className="divide-y divide-brand-border dark:divide-dark-border">
                                                            {paginatedItems.map((it: any, idx: number) => {
                                                                const itemImg = getR2ImageUrl(it.product_variants?.variant_options?.image || it.products?.images || it.images || it.image_url || it.image || null, "thumbnail")
                                                                const qty = Number(it.quantity || 1)
                                                                const unit = it.unit || it.products?.unit || "un"
                                                                const dimensions = formatDeliveryItemDimensions(it)

                                                                return (
                                                                    <div key={it.id || idx} className="py-4 flex items-center gap-4 first:pt-0 last:pb-0">
                                                                        <div className="flex items-center gap-4 min-w-0">
                                                                            <div className="w-14 h-14 shrink-0 rounded-full overflow-hidden bg-brand-gray dark:bg-dark-border/50 border border-brand-border dark:border-dark-border flex items-center justify-center">
                                                                                <img
                                                                                    src={itemImg}
                                                                                    alt={it.name || it.product_name || "Produto"}
                                                                                    className="w-full h-full object-cover"
                                                                                    onError={(e: any) => { e.currentTarget.src = "/images/Placeholder.png" }}
                                                                                />
                                                                            </div>
                                                                            <div className="min-w-0">
                                                                                <h4 className="font-bold text-base text-brand-dark dark:text-dark-heading truncate">
                                                                                    {it.name || it.product_name || "Produto sem nome"}
                                                                                </h4>
                                                                                <div className="mt-1 text-sm text-brand-inactive-text dark:text-dark-body">
                                                                                    {formatQuantityWithUnit(qty, unit)}{dimensions ? ` · ${dimensions}` : ""}
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>

                                                        {totalItemPages > 1 && (
                                                            <div className="pt-4 border-t border-brand-border dark:border-dark-border">
                                                                <Pagination
                                                                    currentPage={itemsPage}
                                                                    totalPages={totalItemPages}
                                                                    onPageChange={setItemsPage}
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </FormSection>
                                        </FadeIn>
                                    )}

                                    {activeTab === "historico" && (
                                        <FadeIn key="historico" className="block">
                                            <div className="space-y-6">
                                                <HistoryTimeline entries={historyEntries} />
                                            </div>
                                        </FadeIn>
                                    )}
                                </AnimatePresence>
                            </div>
                            <aside className="hidden h-[calc(100vh-65px)] min-h-0 flex-col overflow-hidden border-l border-brand-border bg-brand-gray dark:border-dark-border dark:bg-dark-border/20 lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:flex">
                                <div className="flex h-full min-h-0 flex-col p-6">
                                    <h3 className="mb-4 shrink-0 text-sm font-bold text-brand-dark dark:text-dark-heading">Mapa da Rota</h3>
                                    <div className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-brand-border bg-white dark:border-dark-border dark:bg-dark-surface">
                                        <AvailableDeliveriesMap offers={routeMapOffers as any} drawRoute includePickup bare />
                                    </div>
                                </div>
                            </aside>
                        </div>
                    </Tabs>

                    {selectedOrderForDetail && (
                        <DeliveryOrderDetailSheet
                            isOpen={isOrderDetailSheetOpen}
                            onClose={() => { setIsOrderDetailSheetOpen(false); setSelectedOrderForDetail(null) }}
                            order={{
                                ...selectedOrderForDetail,
                                id: selectedOrderForDetail.order_id || selectedOrderForDetail.id,
                                situation: selectedOrderForDetail.situation || selectedOrderForDetail.payment_status,
                                order_items: selectedOrderForDetail.items || selectedOrderForDetail.order_items || [],
                                delivery_address: selectedOrderForDetail.delivery_address,
                            }}
                            deliveryStatusOverride={orderDeliveredMap[String(selectedOrderForDetail.order_id || selectedOrderForDetail.id)]
                                ? "delivered"
                                : (selectedOrderForDetail.status && !["pending", "not_sent"].includes(String(selectedOrderForDetail.status).toLowerCase())
                                    ? selectedOrderForDetail.status
                                    : (selectedOrderForDetail.delivery_status || assignment.status))}
                            showCustomerContact={false}
                            footer={(
                                <div className="flex gap-3">
                                    <Button variant={selectedOrderForDetail?.delivery_type !== "pickup" && !selectedOrderIsPaid ? "default" : "outline"} className="h-12 flex-1" onClick={() => {
                                        setSelectedPaymentOrder(buildOrderForModal(selectedOrderForDetail, assignment))
                                        setShowPaymentModal(true)
                                    }}>
                                        {selectedOrderForDetail?.delivery_type !== "pickup" && !selectedOrderIsPaid ? "Receber Pagamento" : "Status de Pagamento"}
                                    </Button>
                                    <Button
                                        variant="outline"
                                        className="h-12 flex-1"
                                        disabled={loading || assignment.status !== "out_for_delivery" || Boolean(orderDeliveredMap[String(selectedOrderForDetail.order_id || selectedOrderForDetail.id)])}
                                        onClick={async () => {
                                            const orderId = String(selectedOrderForDetail.order_id || selectedOrderForDetail.id)
                                            setLoading(true)
                                            const otpCheck = await checkOrderDeliveryOtpRequirementAction({ orderId })
                                            setLoading(false)
                                            if (otpCheck.success && otpCheck.requiresOtp && !otpCheck.isConfirmed) {
                                                setOtpModalState({ isOpen: true, orderId, orderNumber: selectedOrderForDetail.order_number, customerName: selectedOrderForDetail.customer_name })
                                                return
                                            }
                                            setLoading(true)
                                            const result = await markSingleOrderDeliveredAction({ assignmentId: assignment.assignment_id, orderId })
                                            setLoading(false)
                                            if (!result.success) {
                                                toast.error(result.error || "Não foi possível confirmar a entrega do pedido.")
                                                return
                                            }
                                            setOrderDeliveredMap((current) => ({ ...current, [orderId]: true }))
                                            triggerDriverLocationCapture("status_change")
                                            toast.success(`Pedido #${selectedOrderForDetail.order_number || ""} entregue com sucesso!`)
                                            if (ordersList.every((item: any) => String(item.order_id || item.id) === orderId || orderDeliveredMap[String(item.order_id || item.id)])) {
                                                setAssignment((current: any) => ({ ...current, status: "delivered", delivered_at: new Date().toISOString() }))
                                            }
                                        }}
                                    >
                                        Status de Entrega
                                    </Button>
                                </div>
                            )}
                        />
                    )}
                </div>
            </FadeIn>

            <PaymentStatusModal
                isOpen={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                partnerId={assignment.partner_id || ""}
                driverMode={true}
                assignmentId={assignment.assignment_id || assignment.id}
                order={selectedPaymentOrder}
                onSuccess={() => {
                    setShowPaymentModal(false)
                    const paidOrderId = selectedPaymentOrder?.id || selectedPaymentOrder?.order_id
                    setSelectedOrderForDetail((current: any) => {
                        if (!current || String(current.order_id || current.id) !== String(paidOrderId)) return current
                        return { ...current, payment_status: "paid", situation: "paid", paid_amount: current.total_amount }
                    })
                    setAssignment((prev: any) => {
                        const updatedOrders = prev.orders?.map((o: any) => {
                            if (o.order_id === paidOrderId || o.id === paidOrderId) {
                                return {
                                    ...o,
                                    payment_status: "paid",
                                    situation: "paid",
                                    paid_amount: o.total_amount,
                                }
                            }
                            return o
                        })

                        const allPaid = updatedOrders && updatedOrders.length > 0
                            ? updatedOrders.every((o: any) => ["paid", "concluído", "concluido", "approved", "pago"].includes((o.payment_status || o.situation || "").toLowerCase()))
                            : true

                        return {
                            ...prev,
                            orders: updatedOrders || prev.orders,
                            payment_confirmed_at: allPaid ? new Date().toISOString() : prev.payment_confirmed_at,
                            payment_status: allPaid ? "paid" : prev.payment_status,
                            payment_method: selectedPaymentOrder?.payment_method || prev.payment_method,
                        }
                    })
                }}
            />

            <DeliveryOtpModal
                isOpen={Boolean(otpModalState?.isOpen)}
                onClose={() => setOtpModalState(null)}
                onConfirm={handleOtpConfirm}
                orderNumber={otpModalState?.orderNumber}
                customerName={otpModalState?.customerName}
            />
        </>
    )
}
