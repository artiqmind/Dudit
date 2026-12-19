"use client"

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
    Button,
    DatePicker,
    FormDropdown,
    Input,
    QuantitySelector,
    MoneyInput,
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
    CustomerCard,
    CustomerMobileBar,
    FormTextarea,
    Badge,
    Checkbox,
    Separator,
    FormSection,
    DefaultModal,
    InfoCard,
    SavingStatusModal,
    AlertModal,
    ActionsDropdown,
    DropdownItem,
    Combobox,
    Tooltip,
    ThreeDotsLoader,
    ListItem,
    Pagination,
} from "@/components/reusable"
import { HorizontalKPICard } from "@/components/erp/dashboard/cards/HorizontalKPICard"
import { FadeIn } from "@/components/animations/FadeIn"
import { GenericAttachmentsTab, type StagedVideoFile } from "../shared/GenericAttachmentsTab"
import { ALLOWED_VIDEO_MIME_TYPES } from "@/lib/r2/config"
import { bytesToBase64, compressVideoIfNeeded, readFirstBytes, resolveVideoMimeType } from "@/lib/video/client"
import { ChevronLeftIcon, SaveIcon, SearchIcon, TrashIcon, AlertCircleIcon, XIcon, PrinterIcon, TruckIcon, StoreIcon, ReturnIcon, ThreeDotsIcon, ShoppingCartIcon, PackageReceiveIcon, PackagePlusIcon, CheckCircleIcon, ClockIcon } from "@/lib/icons"
import { formatCurrency, formatDate, formatDateTime, formatUnit } from "@/lib/utils"
import { confirmReturnStockReceiptAction, fetchReturnOrderBucketAction, getReturnRequestDetailsAction, retryMercadoPagoRefundAction, saveReturnEvidenceAction, updateReturnReverseLogisticsAction, updateReturnStockPlanAction } from "@/app/actions/erp/returns"
import { SellerMpRefundPanel, SellerMpRefundModal } from "@/components/erp/orders/SellerMpRefundPanel"
import { getPartnerReturnPolicyAction } from "@/app/actions/erp/return-policies"
import { getShippingPayerLabel, type ReturnShippingPayer } from "@/lib/returns/policy"
import { getReturnShippingStateAction, createReturnShippingLabelAction, checkoutSuperFreteLabelAction, getReturnShippingQuotesAction, printSuperFreteLabelAction } from "@/app/actions/shipping/superfrete"
import { SUPERFRETE_LABEL_STATUS, type SuperFreteServiceId } from "@/lib/services/shipping/superfrete"
import { fetchPartnerProductsBucket } from "@/app/actions/erp/client-loaders"
import { ReturnRequest, ReturnItem, ReturnEvent } from "./types"
import {
    getReverseLogisticsMethodLabel,
    getReverseLogisticsStatusLabel,
    getReturnReasonLabel,
    getReturnConditionLabel,
    normalizeReturnReason,
    normalizeReturnCondition,
    PRODUCT_RETURN_REASON_OPTIONS,
    SERVICE_RETURN_REASON_OPTIONS,
    CANCELLATION_RETURN_REASON_OPTIONS,
    PRODUCT_RETURN_CONDITION_OPTIONS,
    SERVICE_RETURN_CONDITION_OPTIONS,
    type ReturnCondition,
    type ReverseLogisticsMethod,
    type ReverseLogisticsStatus,
} from "@/lib/returns/types"
import { parseAddressString } from "@/components/erp/orders/CreateOrder"
import { ReturnHistoryTab } from "./ReturnHistoryTab"
import { getReturnStatusMeta } from "./ReturnListRow"
import ReturnStockItemListRow, { RETURN_STOCK_ITEM_COLUMNS } from "./ReturnStockItemListRow"
import { usePickerBucket, useProductBucket, type ProductBucketItem } from "@/components/erp/hooks"
import { ProductSearchResultItem } from "@/components/erp/shared/ProductSearchResultItem"
import { getDeliveryStatusIcon, getPaymentStatusMeta, getDeliveryStatusMeta, getDeliveryStatusLabelForType, getFulfillmentModeLabel } from "@/lib/orders/status"
import { getOrderDeliveryBadgeMeta } from "@/lib/orders/delivery-badge"
import { STANDARD_PAYMENT_METHODS, resolveStandardPaymentMethod, pickBankThenCashDefaultFinanceAccountId } from "@/lib/finance-utils"
import { usePermissions } from "@/lib/permission-context"
import { normalizeBusinessInfo } from "@/lib/business-info"
import { isSystemResourceActive } from "@/lib/system-resources"
import { hasMinimumPlan } from "@/lib/subscription/plan-tier"
import { DEFAULT_SALES_SETTINGS, type SalesSettings } from "@/lib/sales/sales-settings-types"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { useR2Upload } from "@/hooks/use-r2-upload"
import { calculateReturnNetTotal } from "@/lib/returns/calculations"
import { computeItemDisplayPrice } from "@/lib/services/pricing-engine"
import { listActivePromotionsForMarketplaceAction } from "@/app/actions/shared/promotions"
import { useNotification } from "@/hooks/use-notification"
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes"
import { useSidebar } from "@/lib/sidebar-context"
import { UnsavedChangesDialog } from "@/components/reusable/UnsavedChangesDialog"
import SelectCustomerSheet from "@/components/erp/clientes/SelectCustomerSheet"
import SelectProductVariantSheet from "@/components/erp/pdv/SelectProductVariantSheet"
import ReturnPrintModal from "./ReturnPrintModal"
import { RecipientNameModal } from "@/components/erp/orders/RecipientNameModal"

const mapPaymentMethodToPt = (method: string): string => {
    const m = String(method || "").toLowerCase().trim();
    if (m === "dinheiro" || m === "cash") return "Dinheiro";
    if (m === "pix") return "Pix";
    if (m === "credit_card" || m === "cartão de crédito" || m === "cartao de credito") return "Cartão de Crédito";
    if (m === "debit_card" || m === "cartão de débito" || m === "cartao de debito") return "Cartão de Débito";
    if (m === "tef") return "TEF";
    if (m === "other" || m === "outro") return "Outro";
    if (m === "mercado pago" || m === "mercado_pago") return "Mercado Pago";
    return method;
}

/** Converte valores legados (ex.: "pix", "credit_card") para os rótulos padrão do financeiro. */
const normalizeRefundMethod = (method?: string | null): string => {
    const raw = String(method || "").trim()
    if (!raw) return ""
    const resolved = resolveStandardPaymentMethod(raw)
    if (resolved) return resolved
    if (/^(other|outro)$/i.test(raw)) return "Outro"
    if (/^mercado[_\s]?pago$/i.test(raw)) return "Mercado Pago"
    return raw
}

/** Ícone do badge de entrega igual ao usado na lista de pedidos do ERP. */
function getOrderDeliveryBadgeIcon(order: any): React.ReactElement<{ className?: string }> {
    const meta = getOrderDeliveryBadgeMeta(order)
    if (meta.isPickup) return <StoreIcon size={12} />
    if (meta.carrierBrandIcon) {
        return <img src={meta.carrierBrandIcon} alt="Transportadora" className="object-contain" />
    }
    return getDeliveryStatusIcon(order?.delivery_status || order?.deliveryStatus)
}

type ReturnAdminActionContext = {
    reason?: string | null
    riskScore?: number | null
    notifySeller?: boolean
    changedFields?: string[]
}

interface CreateReturnPageProps {
    partnerId: string
    mode: "create" | "edit" | "view"
    returnRequest?: ReturnRequest | null
    onBack: () => void
    onEdit?: () => void
    onSave: (data: Partial<ReturnRequest> & Record<string, any>) => void
    isSaving: boolean
    /** Painel admin: destrava edição de devoluções já finalizadas. */
    adminContext?: boolean
    /** Libera evidências/anexos mesmo no plano Grátis quando o add-on Pacote Venda Online está ativo. */
    allowEvidenceAccess?: boolean
    /** Abas extras no topo do form (ex.: Comprador e Loja). */
    extraTabs?: { value: string; label: string; content: React.ReactNode }[]
    /** Modal de ação administrativa antes de salvar (motivo/risk/notificação). */
    adminActionGate?: (
        changedFields: string[],
    ) => Promise<{ cancelled?: boolean; ctx?: ReturnAdminActionContext }>
    /** Cria um rascunho PENDING_REVIEW antes de abrir o modal real de reembolso (modo create). */
    onCreateDraftForRefund?: (data: Record<string, any>) => Promise<string | null>
    /** Chamado após o reembolso real (OTP + senha + MP) concluir ou ser adiado. */
    onMpRefundFlowDone?: (completed: boolean, createdDraft: boolean) => void
}

interface ReturnItemState extends Omit<ReturnItem, "reason" | "condition"> {
    maxQuantity: number
    checked: boolean
    reason: ReturnItem["reason"]
    condition: ReturnItem["condition"]
    lineType?: string
}

type ReplacementItemState = {
    product: ProductBucketItem
    quantity: number
    variantId?: string | null
    variantName?: string | null
}

function mapToLegacyCondition(condition: string, isService?: boolean): ReturnCondition {
    return normalizeReturnCondition(condition, isService)
}

function mapToLegacyReason(reason: string): string {
    return normalizeReturnReason(reason)
}

function getLegacyReasonLabel(reason: string): string {
    return getReturnReasonLabel(reason)
}

function getLegacyConditionLabel(condition: string, isService?: boolean): string {
    return getReturnConditionLabel(condition, isService)
}

const PaymentRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="flex justify-between items-start text-[14px] gap-4 py-2 border-b border-brand-border/30 dark:border-dark-border/30 last:border-0">
        <span className="text-brand-inactive-text dark:text-dark-body font-medium">{label}</span>
        <div className="text-right font-bold text-brand-dark dark:text-dark-heading">{value}</div>
    </div>
)

const REVERSE_LOGISTICS_STATUS_ORDER: Record<string, number> = {
    pending: 0,
    scheduled: 1,
    in_transit: 2,
    received: 3,
}

const REVERSE_LOGISTICS_STATUS_CHANGE_REASONS = [
    { value: "operational_error", label: "Erro operacional / Clique acidental" },
    { value: "status_correction", label: "Correção de status" },
    { value: "item_not_received", label: "Item ainda não foi recebido" },
    { value: "logistics_issue", label: "Problema logístico / Transporte" },
    { value: "other", label: "Outro" },
]

function isReverseLogisticsStatusRegression(currentStatus: string, nextStatus: string): boolean {
    if (!(currentStatus in REVERSE_LOGISTICS_STATUS_ORDER) || !(nextStatus in REVERSE_LOGISTICS_STATUS_ORDER)) {
        return false
    }
    return REVERSE_LOGISTICS_STATUS_ORDER[nextStatus] < REVERSE_LOGISTICS_STATUS_ORDER[currentStatus]
}

const STOCK_ITEMS_PER_PAGE = 8

export default function CreateReturnPage({
    partnerId,
    mode,
    returnRequest,
    onBack,
    onEdit,
    onSave,
    isSaving,
    adminContext = false,
    allowEvidenceAccess = false,
    extraTabs,
    adminActionGate,
    onCreateDraftForRefund,
    onMpRefundFlowDone,
}: CreateReturnPageProps) {
    const [activeTab, setActiveTab] = useState("general")
    const [selectedOrder, setSelectedOrder] = useState<any>(null)

    const paymentMeta = useMemo(() => getPaymentStatusMeta(selectedOrder?.status), [selectedOrder?.status])
    const deliveryMeta = useMemo(() => getOrderDeliveryBadgeMeta(selectedOrder), [selectedOrder])

    const [isOrderSearchOpen, setIsOrderSearchOpen] = useState(false)
    const searchRef = useRef<HTMLDivElement>(null)
    const replacementSearchRef = useRef<HTMLDivElement>(null)

    const [isScrolled, setIsScrolled] = useState(false)
    const scrollContainerRef = useRef<HTMLDivElement>(null)
    const handleScroll = useCallback(() => {
        if (scrollContainerRef.current) setIsScrolled(scrollContainerRef.current.scrollTop > 5)
    }, [])

    // Checklist table horizontal scroll side shadows
    const checklistScrollRef = useRef<HTMLDivElement>(null)
    const [checklistScroll, setChecklistScroll] = useState({ left: false, right: false })
    const checkChecklistScroll = useCallback(() => {
        const el = checklistScrollRef.current
        if (!el) return
        setChecklistScroll({
            left: el.scrollLeft > 4,
            right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
        })
    }, [])

    const orderPicker = usePickerBucket<any>(
        () => fetchReturnOrderBucketAction(partnerId) as Promise<any[]>,
        (order, q) =>
            String(order.displayId || "").toLowerCase().includes(q) ||
            String(order.order_number || "").toLowerCase().includes(q) ||
            String(order.customer_name || "").toLowerCase().includes(q),
        { pageSize: 10 }
    )
    const productBucket = useProductBucket<ProductBucketItem>(fetchPartnerProductsBucket, { pageSize: 10 })

    const { businessInfo: contextBusinessInfo, planSlug, canRbac } = usePermissions()
    const businessInfo = useMemo(() => normalizeBusinessInfo(contextBusinessInfo), [contextBusinessInfo])
    const hasFinancialModule = useMemo(
        () => hasMinimumPlan(planSlug, "crescer") && isSystemResourceActive(businessInfo, "financial"),
        [planSlug, businessInfo]
    )
    const salesSettings: SalesSettings = useMemo(() => ({
        ...DEFAULT_SALES_SETTINGS,
        ...((businessInfo as any)?.salesSettings || {}),
    }), [businessInfo])

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
                setIsOrderSearchOpen(false)
            }
            if (replacementSearchRef.current && !replacementSearchRef.current.contains(event.target as Node)) {
                setIsReplacementSearchOpen(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [])

    // Form fields state
    const [returnItems, setReturnItems] = useState<ReturnItemState[]>([])
    const [returnDate, setReturnDate] = useState<Date>(new Date())
    const [returnStatus, setReturnStatus] = useState<ReturnRequest["status"]>("PENDING_REVIEW")
    // Reverse logistics label (SuperFrete) state
    const [returnShipping, setReturnShipping] = useState<Record<string, any> | null>(null)
    const [returnShippingGate, setReturnShippingGate] = useState<{ canGenerate: boolean; reason: string | null }>({ canGenerate: false, reason: null })
    const [isReturnShippingOpen, setIsReturnShippingOpen] = useState(false)
    const [isPayingReturnLabel, setIsPayingReturnLabel] = useState(false)
    const [isPrintingReturnLabel, setIsPrintingReturnLabel] = useState(false)
    const [returnQuotes, setReturnQuotes] = useState<{ id: number; label: string; price: number; deliveryDays: number | null }[]>([])
    const [selectedReturnService, setSelectedReturnService] = useState<number | null>(null)
    const [isLoadingQuotes, setIsLoadingQuotes] = useState(false)
    const [returnQuoteError, setReturnQuoteError] = useState<string | null>(null)
    const [returnFreightPayer, setReturnFreightPayer] = useState<ReturnShippingPayer>("seller")
    const [reverseLogisticsMethod, setReverseLogisticsMethod] = useState<ReverseLogisticsMethod>("in_person")
    const [reverseLogisticsStatus, setReverseLogisticsStatus] = useState<ReverseLogisticsStatus>("pending")
    const [reverseLogisticsTrackingCode, setReverseLogisticsTrackingCode] = useState<string>("")
    const [reverseLogisticsNotes, setReverseLogisticsNotes] = useState<string>("")
    const [reverseLogisticsStatusChangeReason, setReverseLogisticsStatusChangeReason] = useState<string | null>(null)
    const [statusRegressionModal, setStatusRegressionModal] = useState<{
        nextStatus: ReverseLogisticsStatus
        reasonValue: string
        customReason: string
    } | null>(null)
    const [isGeneratingReturnLabel, setIsGeneratingReturnLabel] = useState(false)
    const [resolutionType, setResolutionType] = useState<"exchange" | "store_credit" | "refund" | "none" | "rejected">("refund")
    const [refundType, setRefundType] = useState<ReturnRequest["refundType"]>("full")
    const [refundValue, setRefundValue] = useState<number>(0)
    const [refundPaymentMethod, setRefundPaymentMethod] = useState<string>("")
    const [rawReturnRequestData, setRawReturnRequestData] = useState<any>(null)
    const [isRetryingRefund, setIsRetryingRefund] = useState(false)

    const isViewOnly = useMemo(() => {
        if (adminContext) return mode === "view"
        return mode === "view" || !!(returnRequest && ["APPROVED", "REJECTED", "RESOLVED", "EXPIRED"].includes(returnRequest.status))
    }, [mode, returnRequest, adminContext])

    // Even after APPROVED (or while PROCESSING), reverse logistics (physical return tracking/receipt)
    // and internal seller notes can still be updated so the return doesn't get stuck in "Aguardando devolução".
    const canEditReverseLogistics = useMemo(() => {
        if (adminContext) return mode !== "view"
        if (mode === "create") return true
        if (!returnRequest) return false
        if (["REJECTED", "EXPIRED"].includes(returnRequest.status)) return false
        if (mode === "edit") return true
        return ["APPROVED", "PROCESSING"].includes(returnRequest.status)
    }, [adminContext, mode, returnRequest])

    const [isSavingLogistics, setIsSavingLogistics] = useState(false)

    const isMarketplaceRequest = useMemo(() => {
        return !!(returnRequest?.source === "marketplace")
    }, [returnRequest])

    const isCancellationRequest = useMemo(() => {
        const type = rawReturnRequestData?.requestType ?? rawReturnRequestData?.request_type ?? returnRequest?.requestType ?? (returnRequest as any)?.request_type
        return type === "cancellation"
    }, [rawReturnRequestData, returnRequest])

    const isMercadoPagoOrder = useMemo(() => {
        if (!selectedOrder) return false
        const provider = String(selectedOrder.payment_provider || selectedOrder.paymentProvider || "").toLowerCase()
        return Boolean(selectedOrder.mp_payment_id || selectedOrder.mpPaymentId) || provider.includes("mercado")
    }, [selectedOrder])

    useEffect(() => {
        if (isMercadoPagoOrder) {
            setRefundPaymentMethod("Mercado Pago")
        } else if (selectedOrder && mode === "create") {
            setRefundPaymentMethod("Pix")
        }
    }, [isMercadoPagoOrder, selectedOrder, mode])

    const refundMethodOptions = useMemo(() => {
        const options = STANDARD_PAYMENT_METHODS.map((method) => ({ ...method }))
        if (isMercadoPagoOrder) {
            const normalized = options.map((option) =>
                option.value === "Mercado Pago" ? { ...option, label: "Mercado Pago (Automático)" } : { ...option, label: `${option.label} (Manual)` },
            )
            return normalized
        }
        const current = normalizeRefundMethod(refundPaymentMethod)
        if (current && !options.some((option) => option.value === current)) {
            options.unshift({ value: current, label: current })
        }
        return options
    }, [isMercadoPagoOrder, refundPaymentMethod])

    const [creditType, setCreditType] = useState<"full" | "partial">("full")
    const [creditValue, setCreditValue] = useState<number>(0)
    const [replacementProduct, setReplacementProduct] = useState("")
    const [replacementItems, setReplacementItems] = useState<ReplacementItemState[]>([])
    const [isReplacementSearchOpen, setIsReplacementSearchOpen] = useState(false)
    const [isVariantSheetOpen, setIsVariantSheetOpen] = useState(false)
    const [selectedProductForVariant, setSelectedProductForVariant] = useState<any>(null)
    const [showZeroStockAlert, setShowZeroStockAlert] = useState(false)
    const [pendingZeroStockItem, setPendingZeroStockItem] = useState<{ product: { name: string }; callback?: () => void } | null>(null)
    const [exchangeBalanceResolution, setExchangeBalanceResolution] = useState<"store_credit" | "refund">("store_credit")
    const [exchangeDeliveryType, setExchangeDeliveryType] = useState<"delivery" | "pickup">("delivery")
    const [exchangeDeliveryStatus, setExchangeDeliveryStatus] = useState<"not_sent" | "preparing" | "sent" | "pickup_available" | "delivered">("not_sent")
    const [pendingSaveData, setPendingSaveData] = useState<(Partial<ReturnRequest> & Record<string, any>) | null>(null)
    const [isStockPlanModalOpen, setIsStockPlanModalOpen] = useState(false)
    const [stockPlanQuantities, setStockPlanQuantities] = useState<Record<string, number>>({})
    const [stockTabPlan, setStockTabPlan] = useState<Record<string, number>>({})
    const [stockTabReceipt, setStockTabReceipt] = useState<Record<string, number>>({})
    const [stockItemsPage, setStockItemsPage] = useState(1)
    const [stockReceiptNotes, setStockReceiptNotes] = useState("")
    const [isSavingStockPlan, setIsSavingStockPlan] = useState(false)
    const [isConfirmingStockReceipt, setIsConfirmingStockReceipt] = useState(false)
    const [isSellerRefundModalOpen, setIsSellerRefundModalOpen] = useState(false)
    const [sellerRefundTargetRequestId, setSellerRefundTargetRequestId] = useState<string | null>(null)
    const [sellerRefundTargetAmount, setSellerRefundTargetAmount] = useState<number | null>(null)
    const [sellerRefundTargetReason, setSellerRefundTargetReason] = useState<string>("")
    const [sellerRefundCreatedDraft, setSellerRefundCreatedDraft] = useState(false)
    const [pendingLogisticsAfterRefund, setPendingLogisticsAfterRefund] = useState<Record<string, any> | null>(null)
    const [pendingStockPlanAfterRefund, setPendingStockPlanAfterRefund] = useState<{ id: string; quantity: number }[] | null>(null)
    const [isPreparingSellerRefund, setIsPreparingSellerRefund] = useState(false)
    const [evidenceImages, setEvidenceImages] = useState<(string | File)[]>([])
    const [evidenceVideos, setEvidenceVideos] = useState<StagedVideoFile[]>([])
    const [evidenceUploads, setEvidenceUploads] = useState<any[]>([])
    const [evidenceRefreshKey, setEvidenceRefreshKey] = useState(0)
    const [observations, setObservations] = useState("")
    const [returnEvents, setReturnEvents] = useState<ReturnEvent[]>([])
    const [historyLoading, setHistoryLoading] = useState(false)

    const [promotions, setPromotions] = useState<any[]>([])

    useEffect(() => {
        if (!partnerId || mode === "view") return
        listActivePromotionsForMarketplaceAction(partnerId).then(res => {
            if (Array.isArray(res)) setPromotions(res)
        }).catch(() => { })
    }, [partnerId, mode])

    const { success: notifySuccess, error: notifyError } = useNotification()
    const [isUploading, setIsUploading] = useState(false)
    const [isCustomerSheetOpen, setIsCustomerSheetOpen] = useState(false)
    const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
    const [isSenderNameModalOpen, setIsSenderNameModalOpen] = useState(false)
    const [incompleteSenderName, setIncompleteSenderName] = useState<string | undefined>(undefined)
    const [financeAccountId, setFinanceAccountId] = useState<string>("")
    const [financeAccounts, setFinanceAccounts] = useState<{ id: string; name: string; type: string; is_active?: boolean | null; is_default?: boolean | null }[]>([])

    const accountOptions = useMemo(
        () => financeAccounts.map((account) => ({ value: account.id, label: account.name })),
        [financeAccounts],
    )

    useEffect(() => {
        if (!partnerId || mode === "view" || !hasFinancialModule) {
            setFinanceAccounts([])
            setFinanceAccountId("")
            return
        }
        let cancelled = false
        import("@/app/actions/erp/finance-accounts").then(mod =>
            mod.getFinanceAccountsAction(partnerId).then(res => {
                if (cancelled) return
                const accounts = (res as any)?.data?.accounts || (res as any)?.data || []
                if (!Array.isArray(accounts)) return
                // Caixa, banco e demais carteiras: mostra todas as contas ativas.
                const active = accounts.filter((a: any) => a.is_active !== false)
                setFinanceAccounts(active)
                const defaultId = pickBankThenCashDefaultFinanceAccountId(active)
                if (defaultId) setFinanceAccountId((current) => current || defaultId)
            }).catch(() => { })
        ).catch(() => { })
        return () => { cancelled = true }
    }, [partnerId, mode, hasFinancialModule])

    const isConsumidorFinal = useMemo(() => {
        if (!selectedOrder) return false
        const name = String(selectedOrder.customer_name || selectedOrder.customer?.name || "").toLowerCase()
        return name.includes("consumidor final") || name === "consumidor"
    }, [selectedOrder])

    const checkedItems = useMemo(() => returnItems.filter(item => item.checked), [returnItems])

    const hasServices = useMemo(() => returnItems.some(item => item.lineType === "service_booking"), [returnItems])
    const hasOnlyServices = useMemo(() => returnItems.length > 0 && returnItems.every(item => item.lineType === "service_booking"), [returnItems])

    const stockEligibleItems = useMemo(
        () => returnItems.filter((item) =>
            item.checked &&
            (item.lineType || "product") !== "service_booking" &&
            !item.serviceId &&
            Boolean(item.productId)
        ),
        [returnItems]
    )
    const allStockEligibleItems = useMemo(
        () => returnItems.filter((item) =>
            (item.lineType || "product") !== "service_booking" &&
            !item.serviceId &&
            Boolean(item.productId)
        ),
        [returnItems]
    )
    const stockReceipts = useMemo(
        () => (rawReturnRequestData?.stockReceipts ?? returnRequest?.stockReceipts ?? []) as import("@/lib/returns/types").ReturnStockReceipt[],
        [rawReturnRequestData, returnRequest]
    )
    const RETURN_STOCK_ALLOWED_STATUSES = ["APPROVED", "WAITING_ITEM_RETURN", "PROCESSING", "RESOLVED"]
    const isReturnStockStatus = RETURN_STOCK_ALLOWED_STATUSES.includes(returnStatus)
    const canManageReturnStock = mode !== "create" && Boolean(returnRequest) && isReturnStockStatus && (adminContext || canRbac("orders.can_refund"))
    const shouldAskStockPlanOnSave =
        !hasOnlyServices &&
        stockEligibleItems.length > 0 &&
        ["APPROVED", "PROCESSING", "RESOLVED"].includes(returnStatus)
    const stockTotals = useMemo(() => {
        let planned = 0
        let received = 0
        let pending = 0
        for (const item of allStockEligibleItems) {
            const p = Math.max(0, Number(item.stockReturnPlannedQty ?? 0))
            const r = Math.max(0, Number(item.stockReturnReceivedQty ?? 0))
            planned += p
            received += r
            pending += Math.max(0, p - r)
        }
        return { planned, received, pending }
    }, [allStockEligibleItems])
    const stockPlanDirty = useMemo(
        () => allStockEligibleItems.some((item) =>
            Number(stockTabPlan[item.id] ?? item.stockReturnPlannedQty ?? 0) !== Number(item.stockReturnPlannedQty ?? 0)
        ),
        [allStockEligibleItems, stockTabPlan]
    )
    const stockItemsTotalPages = Math.max(1, Math.ceil(allStockEligibleItems.length / STOCK_ITEMS_PER_PAGE))
    const paginatedStockItems = useMemo(() => {
        const start = (stockItemsPage - 1) * STOCK_ITEMS_PER_PAGE
        return allStockEligibleItems.slice(start, start + STOCK_ITEMS_PER_PAGE)
    }, [allStockEligibleItems, stockItemsPage])

    useEffect(() => {
        if (stockItemsPage > stockItemsTotalPages) {
            setStockItemsPage(stockItemsTotalPages)
        }
    }, [stockItemsPage, stockItemsTotalPages])

    useEffect(() => {
        setStockItemsPage(1)
    }, [activeTab, returnRequest?.id])

    const isPickupOrder = useMemo(() => {
        const dt = String(
            selectedOrder?.delivery_type ||
            rawReturnRequestData?.deliveryType ||
            returnRequest?.deliveryType ||
            ""
        ).toLowerCase()
        return dt === "pickup"
    }, [selectedOrder?.delivery_type, rawReturnRequestData?.deliveryType, returnRequest?.deliveryType])

    const showReturnShippingButton = useMemo(() => {
        if (mode !== "view" || !returnRequest) return false
        if (reverseLogisticsMethod !== "carrier_label") return false
        const hasActiveReturnShipping = Boolean(returnShipping && returnShipping.status !== "cancelled")
        if (hasOnlyServices && !hasActiveReturnShipping) return false
        return ["APPROVED", "WAITING_ITEM_RETURN", "PROCESSING"].includes(returnStatus) || hasActiveReturnShipping
    }, [mode, returnRequest, hasOnlyServices, returnStatus, returnShipping, reverseLogisticsMethod])

    const hasStagedEvidence = useMemo(
        () => evidenceImages.some((img) => img instanceof File) || evidenceVideos.length > 0 || evidenceUploads.some((u: any) => u?.file instanceof File),
        [evidenceImages, evidenceVideos, evidenceUploads],
    )

    const isDirty = useMemo(() => {
        if (isViewOnly || isSaving || isUploading) return false
        if (mode === "create") {
            return selectedOrder !== null || observations !== "" || evidenceImages.length > 0 || evidenceVideos.length > 0 || evidenceUploads.length > 0 || replacementItems.length > 0
        }
        if (mode === "edit" && returnRequest) {
            const statusChanged = returnStatus !== returnRequest.status
            const resolutionTypeChanged = resolutionType !== (returnRequest.approvedResolution || returnRequest.desiredResolution || "refund")
            const observationsChanged = observations !== (returnRequest.sellerNotes || "")
            const reverseLogisticsChanged =
                reverseLogisticsMethod !== (returnRequest.reverseLogisticsMethod || (isPickupOrder ? "in_person" : "carrier_label")) ||
                reverseLogisticsStatus !== (returnRequest.reverseLogisticsStatus || "pending") ||
                reverseLogisticsTrackingCode !== (returnRequest.reverseLogisticsTrackingCode || "") ||
                reverseLogisticsNotes !== (returnRequest.reverseLogisticsNotes || "")

            const itemsChanged = returnItems.some(item => {
                const orig = returnRequest.items.find(i => i.id === item.id)
                if (!orig) return true
                return !item.checked || item.quantity !== orig.quantity || item.reason !== mapToLegacyReason(orig.reason || "outro") || item.condition !== mapToLegacyCondition(orig.condition || "aberto")
            })

            return statusChanged || resolutionTypeChanged || observationsChanged || reverseLogisticsChanged || itemsChanged || hasStagedEvidence
        }
        return false
    }, [mode, isSaving, isUploading, selectedOrder, observations, evidenceImages, evidenceVideos, evidenceUploads, replacementItems.length, returnRequest, returnStatus, resolutionType, returnItems, hasStagedEvidence, reverseLogisticsMethod, reverseLogisticsStatus, reverseLogisticsTrackingCode, reverseLogisticsNotes, isPickupOrder])

    const { showConfirmDialog, confirmNavigation, cancelNavigation, handleNavigation } = useUnsavedChanges(isDirty)
    const handleBack = useCallback(() => handleNavigation(onBack), [handleNavigation, onBack])

    const { setHeaderOverride } = useSidebar()

    useEffect(() => {
        const title = mode === "create"
            ? "Nova devolução"
            : mode === "edit"
                ? `Editar devolução DVL-${returnRequest?.id.slice(0, 6).toUpperCase()}`
                : `Detalhes da devolução DVL-${returnRequest?.id.slice(0, 6).toUpperCase()}`
        setHeaderOverride({
            title,
            onBack: handleBack,
            isSubPage: true
        })
        return () => setHeaderOverride(null)
    }, [mode, returnRequest?.id, handleBack, setHeaderOverride])

    // Load return events for edit/view modes
    useEffect(() => {
        if ((mode === "edit" || mode === "view") && returnRequest?.id) {
            setHistoryLoading(true)
            getReturnRequestDetailsAction(partnerId, returnRequest.id, { adminBypass: adminContext })
                .then((res: any) => {
                    if (res.success && res.data) {
                        setRawReturnRequestData(res.data)
                        if (Array.isArray(res.data.evidenceUploads)) {
                            setEvidenceUploads(res.data.evidenceUploads)
                        }
                        if (res.data.returnEvents) {
                            setReturnEvents(res.data.returnEvents)
                        }
                    }
                })
                .catch(console.error)
                .finally(() => setHistoryLoading(false))
        }
    }, [mode, returnRequest?.id, partnerId, adminContext])

    // Sync default exchange delivery type and reverse logistics method when selecting an order in create mode
    useEffect(() => {
        if (mode === "create" && selectedOrder?.delivery_type) {
            const dt = String(selectedOrder.delivery_type).toLowerCase()
            setExchangeDeliveryType(dt === "pickup" ? "pickup" : "delivery")
            setReverseLogisticsMethod(dt === "pickup" ? "in_person" : "carrier_label")
        }
    }, [mode, selectedOrder?.delivery_type])

    const exchangeDeliveryStatusOptions = useMemo(() => {
        if (exchangeDeliveryType === "pickup") {
            return [
                { value: "not_sent", label: "Não preparado" },
                { value: "preparing", label: "Em preparação" },
                { value: "pickup_available", label: "Pronto para retirada" },
                { value: "delivered", label: "Retirado" },
            ]
        }
        return [
            { value: "not_sent", label: "Não enviado" },
            { value: "preparing", label: "Em preparação" },
            { value: "sent", label: "Enviado" },
            { value: "delivered", label: "Entregue" },
        ]
    }, [exchangeDeliveryType])

    // Load existing return data for edit/view modes
    useEffect(() => {
        const sourceRequest = (rawReturnRequestData && returnRequest && rawReturnRequestData.id === returnRequest.id)
            ? { ...returnRequest, ...rawReturnRequestData }
            : returnRequest

        if ((mode === "edit" || mode === "view") && sourceRequest) {
            // Setup order info mock
            const parsedOrderAddress = sourceRequest.customerAddress
                ? (typeof sourceRequest.customerAddress === "string"
                    ? parseAddressString(sourceRequest.customerAddress)
                    : sourceRequest.customerAddress)
                : null
            const resolvedCustomerAddresses =
                Array.isArray(sourceRequest.customerAddresses) && sourceRequest.customerAddresses.length > 0
                    ? sourceRequest.customerAddresses
                    : (parsedOrderAddress ? [parsedOrderAddress] : [])

            setSelectedOrder({
                id: sourceRequest.orderId,
                displayId: sourceRequest.orderNumber,
                order_number: sourceRequest.orderNumber,
                buyer_id: sourceRequest.customerId || undefined,
                customer_name: sourceRequest.customerName,
                customer: {
                    id: sourceRequest.customerId || undefined,
                    name: sourceRequest.customerName,
                    email: sourceRequest.customerEmail || "",
                    phone: sourceRequest.customerPhone || "",
                    image_url: sourceRequest.customerAvatarUrl || null,
                    addresses: resolvedCustomerAddresses,
                },
                delivery_address: parsedOrderAddress || sourceRequest.customerAddress,
                orderDate: sourceRequest.createdAt,
                status: sourceRequest.orderStatus || "paid",
                deliveryStatus: sourceRequest.deliveryStatus || "delivered",
                delivery_status: sourceRequest.deliveryStatus || "delivered",
                delivery_type: sourceRequest.deliveryType || "delivery",
                situation: sourceRequest.orderStatus || "paid",
                totalAmount: sourceRequest.orderTotal || sourceRequest.orderPaidAmount || 0,
                payment_provider: sourceRequest.paymentProvider,
                paymentProvider: sourceRequest.paymentProvider,
                mp_payment_id: sourceRequest.mpPaymentId,
                mpPaymentId: sourceRequest.mpPaymentId,
            })

            // Setup items checklist - use orderedQuantity for max if available
            const items = (sourceRequest.items || []).map((item: any) => {
                const isServiceItem = item.lineType === "service_booking" || Boolean(item.serviceId)
                return {
                    id: item.id,
                    orderItemId: item.orderItemId || item.id,
                    productId: item.productId || "",
                    serviceId: item.serviceId || null,
                    lineType: item.lineType || (isServiceItem ? "service_booking" : "product"),
                    productName: item.productName,
                    sku: item.sku || "",
                    image: item.image ? getR2ImageUrl(item.image, "thumb") : "",
                    price: item.price,
                    netItemValue: item.netItemValue ?? item.price,
                    quantity: item.quantity,
                    maxQuantity: item.orderedQuantity || item.quantity,
                    stockReturnPlannedQty: Number(item.stockReturnPlannedQty ?? item.stock_return_planned_qty ?? 0),
                    stockReturnReceivedQty: Number(item.stockReturnReceivedQty ?? item.stock_return_received_qty ?? 0),
                    stockReturnPlannedAt: item.stockReturnPlannedAt ?? item.stock_return_planned_at ?? null,
                    stockReturnLastReceivedAt: item.stockReturnLastReceivedAt ?? item.stock_return_last_received_at ?? null,
                    checked: true,
                    reason: mapToLegacyReason(item.reason || "other"),
                    condition: mapToLegacyCondition(item.condition || (isServiceItem ? "not_performed" : "opened"), isServiceItem),
                }
            })
            setReturnItems(items)
            const nextStockPlan: Record<string, number> = {}
            for (const item of items) {
                nextStockPlan[item.id] = Number(item.stockReturnPlannedQty ?? 0)
            }
            setStockTabPlan(nextStockPlan)
            setStockTabReceipt({})
            setStockReceiptNotes("")

            const itemsTotal = calculateReturnNetTotal(
                items.map((item: any) => ({
                    netItemValue: item.netItemValue,
                    price: item.price,
                    quantity: item.quantity,
                    orderedQuantity: item.maxQuantity,
                }))
            )

            // Setup exchange items from snapshot
            if (sourceRequest.exchangeItemsSnapshot && sourceRequest.exchangeItemsSnapshot.length > 0) {
                const needsProductEnrichment = sourceRequest.exchangeItemsSnapshot.some((ei: any) => !ei.product_name)
                if (needsProductEnrichment && productBucket.bucket.length === 0) {
                    productBucket.loadBucket()
                }

                const snapItems: ReplacementItemState[] = sourceRequest.exchangeItemsSnapshot.map((ei: any) => ({
                    product: {
                        id: ei.product_id,
                        name: ei.product_name || "",
                        sku: ei.sku || "",
                        gtin: null,
                        price: Number(ei.unit_price || 0),
                        stock: 0,
                        allow_sell_without_stock: false,
                        image: ei.image || null,
                        has_variants: false,
                    },
                    quantity: Number(ei.quantity || 1),
                    variantId: ei.variant_id || null,
                }))
                // Enrich missing metadata from product bucket while preserving snapshot unit_price
                if (productBucket.bucket.length > 0) {
                    const enriched = snapItems.map((si) => {
                        const found = productBucket.bucket.find((p) => p.id === si.product.id)
                        if (found) {
                            return {
                                ...si,
                                product: {
                                    ...found,
                                    price: si.product.price > 0 ? si.product.price : found.price,
                                    name: si.product.name || found.name,
                                    sku: si.product.sku || found.sku,
                                    image: si.product.image || found.image,
                                },
                            }
                        }
                        return si
                    })
                    setReplacementItems(enriched)
                } else {
                    setReplacementItems(snapItems)
                }
            } else {
                setReplacementItems([])
            }

            // Setup details
            setReturnDate(new Date(sourceRequest.returnDate || sourceRequest.createdAt))
            setReturnStatus(sourceRequest.status)
            const isCancellation = sourceRequest.requestType === "cancellation" || (sourceRequest as any).request_type === "cancellation"
            const effectiveResolution =
                isCancellation && !sourceRequest.approvedResolution && (!sourceRequest.desiredResolution || sourceRequest.desiredResolution === "none")
                    ? "refund"
                    : (sourceRequest.approvedResolution || sourceRequest.desiredResolution || "refund")
            setResolutionType(effectiveResolution as any)

            const loadedRefundValue = sourceRequest.refundValue || (rawReturnRequestData?.return_refunds && rawReturnRequestData.return_refunds[0]?.amount ? Number(rawReturnRequestData.return_refunds[0].amount) : 0) || (effectiveResolution === "refund" ? itemsTotal : 0)
            const isFullRefund = isCancellation || sourceRequest.refundType === "full" || (loadedRefundValue > 0 && sourceRequest.orderPaidAmount && Math.abs(loadedRefundValue - sourceRequest.orderPaidAmount) < 0.01)

            setRefundType(isCancellation ? "full" : (sourceRequest.refundType || (isFullRefund ? "full" : (effectiveResolution === "store_credit" ? "store_credit" : effectiveResolution === "refund" ? "partial" : "none"))))
            setRefundValue(isCancellation ? (sourceRequest.orderPaidAmount || loadedRefundValue) : loadedRefundValue)
            setRefundPaymentMethod(normalizeRefundMethod(sourceRequest.refundPaymentMethod))
            setCreditValue(sourceRequest.storeCreditValue || (sourceRequest.desiredResolution === "store_credit" ? itemsTotal : 0))
            const resolvedExDeliveryType = String(sourceRequest.exchangeOrderDeliveryType || sourceRequest.deliveryType || "delivery").toLowerCase()
            setExchangeDeliveryType(resolvedExDeliveryType === "pickup" ? "pickup" : "delivery")
            const rawExDeliveryStatus = String(sourceRequest.exchangeOrderDeliveryStatus || "").toLowerCase()
            if (["not_sent", "preparing", "sent", "pickup_available", "delivered"].includes(rawExDeliveryStatus)) {
                setExchangeDeliveryStatus(rawExDeliveryStatus as any)
            } else {
                const sub = String(sourceRequest.exchangeSubstatus || "").toLowerCase()
                if (sub === "entregue" || sub === "concluido" || sub === "completed") setExchangeDeliveryStatus("delivered")
                else if (sub === "enviado" || sub === "sent") setExchangeDeliveryStatus("sent")
                else if (sub === "separando" || sub === "reserved") setExchangeDeliveryStatus("preparing")
                else setExchangeDeliveryStatus("not_sent")
            }
            setExchangeBalanceResolution(sourceRequest.exchangeBalanceResolution || "store_credit")
            setReplacementProduct((sourceRequest as any).replacementProduct || "")
            setObservations(sourceRequest.sellerNotes || "")

            // Load reverse logistics state
            const defaultMethod: ReverseLogisticsMethod =
                String(sourceRequest.deliveryType || "").toLowerCase() === "pickup" ? "in_person" : "carrier_label"
            const loadedMethod = (sourceRequest.reverseLogisticsMethod as ReverseLogisticsMethod | null) || defaultMethod
            setReverseLogisticsMethod(loadedMethod)
            setReverseLogisticsStatus(
                (sourceRequest.reverseLogisticsStatus as ReverseLogisticsStatus | null) ||
                (loadedMethod === "not_required" ? "not_required" : "pending")
            )
            if (sourceRequest.returnFreightPayer) {
                setReturnFreightPayer(sourceRequest.returnFreightPayer as ReturnShippingPayer)
            }
            setReverseLogisticsTrackingCode(sourceRequest.reverseLogisticsTrackingCode || "")
            setReverseLogisticsNotes(sourceRequest.reverseLogisticsNotes || "")
        }
    }, [mode, returnRequest, rawReturnRequestData, productBucket.bucket])

    // Load reverse logistics label state (SuperFrete) for this return
    useEffect(() => {
        let active = true
        if ((mode === "view" || mode === "edit") && returnRequest?.id) {
            getReturnShippingStateAction({ returnRequestId: returnRequest.id })
                .then((res) => {
                    if (!active) return
                    if (res.success) {
                        setReturnShipping(res.shipment)
                        setReturnShippingGate({ canGenerate: res.canGenerate, reason: res.reason })
                    }
                })
                .catch(() => { })
        }
        return () => { active = false }
    }, [mode, returnRequest?.id])

    const handleOpenReturnShipping = async () => {
        setIsReturnShippingOpen(true)
        if (returnShipping || !returnRequest?.id || returnShippingGate.reason) return
        setIsLoadingQuotes(true)
        setReturnQuoteError(null)
        try {
            const [policyRes, quotesRes] = await Promise.allSettled([
                getPartnerReturnPolicyAction(partnerId),
                getReturnShippingQuotesAction({ returnRequestId: returnRequest.id }),
            ])

            // Padrão de quem paga o frete = configuração de Trocas e Devoluções
            // ("A combinar" vira "Vendedor", o caso mais comum).
            if (policyRes.status === "fulfilled" && policyRes.value.success) {
                const cfg = policyRes.value.data.policy.shippingPayer as ReturnShippingPayer
                setReturnFreightPayer(cfg === "case_by_case" ? "seller" : cfg)
            }

            if (quotesRes.status === "fulfilled") {
                const qr = quotesRes.value
                if (qr.success) {
                    const quotes = qr.quotes
                    setReturnQuotes(quotes)
                    const cheapest = quotes.length > 0
                        ? quotes.reduce((a, b) => (a.price <= b.price ? a : b))
                        : null
                    setSelectedReturnService(cheapest ? cheapest.id : null)
                } else {
                    setReturnQuotes([])
                    setSelectedReturnService(null)
                    setReturnQuoteError(qr.error)
                }
            } else {
                setReturnQuotes([])
                setSelectedReturnService(null)
                setReturnQuoteError("Erro ao cotar o frete de devolução.")
            }
        } catch (err: any) {
            setReturnQuotes([])
            setSelectedReturnService(null)
            setReturnQuoteError(err?.message || "Erro ao cotar o frete de devolução.")
        } finally {
            setIsLoadingQuotes(false)
        }
    }

    const handleGenerateReturnLabel = async () => {
        if (!returnRequest?.id || isGeneratingReturnLabel) return
        setIsGeneratingReturnLabel(true)
        try {
            const res = await createReturnShippingLabelAction({
                returnRequestId: returnRequest.id,
                service: selectedReturnService != null ? (selectedReturnService as SuperFreteServiceId) : undefined,
                freightPayer: returnFreightPayer,
            })
            if (!res.success) {
                if (res.code === "incomplete_sender_name" && returnRequest.orderId) {
                    setIncompleteSenderName(res.currentSenderName)
                    setIsSenderNameModalOpen(true)
                    return
                }
                throw new Error(res.error)
            }
            const state = await getReturnShippingStateAction({ returnRequestId: returnRequest.id })
            if (state.success) {
                setReturnShipping(state.shipment)
                setReturnShippingGate({ canGenerate: state.canGenerate, reason: state.reason })
            }
            if (res.paid) {
                notifySuccess(
                    res.simulated
                        ? "Etiqueta de devolução gerada e paga em modo simulado (sandbox)!"
                        : "Etiqueta de devolução gerada e paga com sucesso!",
                )
            } else {
                notifySuccess("Etiqueta de devolução gerada!")
                notifyError(
                    res.paymentError
                        ? `Pagamento da etiqueta falhou: ${res.paymentError}`
                        : 'Pagamento da etiqueta falhou. Clique em "Pagar etiqueta" para concluir.',
                )
            }
        } catch (err: any) {
            notifyError(err?.message || "Erro ao gerar etiqueta de devolução.")
        } finally {
            setIsGeneratingReturnLabel(false)
        }
    }

    const handlePayReturnLabel = async () => {
        if (!returnRequest?.id || !returnShipping?.external_label_id || isPayingReturnLabel) return
        setIsPayingReturnLabel(true)
        try {
            const res = await checkoutSuperFreteLabelAction({
                partnerId,
                orderId: returnRequest.orderId || "",
                labelId: returnShipping.external_label_id,
            })
            if (!res.success) throw new Error(res.error)
            const state = await getReturnShippingStateAction({ returnRequestId: returnRequest.id })
            if (state.success) {
                setReturnShipping(state.shipment)
                setReturnShippingGate({ canGenerate: state.canGenerate, reason: state.reason })
            }
            notifySuccess(
                res.result.simulated
                    ? "Etiqueta de devolução paga em modo simulado (sandbox)!"
                    : "Etiqueta de devolução paga com sucesso!",
            )
        } catch (err: any) {
            notifyError(err?.message || "Erro ao pagar a etiqueta de devolução.")
        } finally {
            setIsPayingReturnLabel(false)
        }
    }

    const handlePrintReturnLabel = async () => {
        if (!returnShipping?.external_label_id || isPrintingReturnLabel) return
        setIsPrintingReturnLabel(true)
        try {
            const res = await printSuperFreteLabelAction({ partnerId, labelId: returnShipping.external_label_id })
            if (res.success) {
                window.open(res.url, "_blank")
            } else if (returnShipping.label_url) {
                window.open(returnShipping.label_url, "_blank")
            } else {
                notifyError(res.error || "Erro ao gerar a impressão da etiqueta.")
            }
        } catch (err: any) {
            notifyError(err?.message || "Erro ao gerar a impressão da etiqueta.")
        } finally {
            setIsPrintingReturnLabel(false)
        }
    }

    useEffect(() => {
        setReplacementProduct(replacementItems.map(item => item.product.name).join(", "))
    }, [replacementItems])

    const failedOrPendingRefund = useMemo(() => {
        if (!rawReturnRequestData?.return_refunds) return null;
        return rawReturnRequestData.return_refunds.find(
            (r: any) => (r.status === "FAILED" || r.status === "PENDING") && (r.payment_method === "Mercado Pago" || selectedOrder?.mpPaymentId || selectedOrder?.mp_payment_id)
        );
    }, [rawReturnRequestData, selectedOrder]);

    const handleRetryRefund = async () => {
        if (!failedOrPendingRefund || !returnRequest?.id) return
        // Seller flow must always go through the real OTP + password + checkbox + REEMBOLSAR modal
        if (!adminContext && canRbac("orders.can_refund") && selectedOrder?.id) {
            setSellerRefundTargetRequestId(returnRequest.id)
            setSellerRefundTargetAmount(Number(failedOrPendingRefund.amount || refundValue || 0) || null)
            setSellerRefundTargetReason(observations.trim())
            setSellerRefundCreatedDraft(false)
            setPendingLogisticsAfterRefund(null)
            setPendingStockPlanAfterRefund(null)
            setIsSellerRefundModalOpen(true)
            return
        }
        setIsRetryingRefund(true)
        try {
            const res = await retryMercadoPagoRefundAction(partnerId, failedOrPendingRefund.id, returnRequest.id)
            if (res.success) {
                notifySuccess("Reembolso via Mercado Pago processado com sucesso!")
                getReturnRequestDetailsAction(partnerId, returnRequest.id, { adminBypass: adminContext }).then((detailRes: any) => {
                    if (detailRes.success && detailRes.data) {
                        setRawReturnRequestData(detailRes.data)
                        if (detailRes.data.returnEvents) {
                            setReturnEvents(detailRes.data.returnEvents)
                        }
                    }
                })
            } else {
                notifyError(res.error || "Erro ao reprocessar reembolso.")
            }
        } catch (err: any) {
            notifyError(err?.message || "Erro inesperado ao reprocessar reembolso.")
        } finally {
            setIsRetryingRefund(false)
        }
    }

    const evidenceUploader = useR2Upload({
        endpoint: "/api/r2/returns-evidence",
        allowedTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf", ...ALLOWED_VIDEO_MIME_TYPES],
    })

    const customerAddress = useMemo(() => {
        if (!selectedOrder) return null

        // If order has buyer customer address
        const customerAddr =
            selectedOrder.customer?.addresses?.find((a: any) => a.address_type === "primary" || a.is_default) ||
            selectedOrder.customer?.addresses?.[0]
        if (customerAddr) {
            return {
                street: customerAddr.street || "",
                number: customerAddr.number || "",
                complement: customerAddr.complement || "",
                neighborhood: customerAddr.neighborhood || "",
                city: customerAddr.city || "",
                state: customerAddr.state || customerAddr.uf || "",
                zipCode: customerAddr.zip_code || customerAddr.zipCode || "",
            }
        }

        // Fallback to order's delivery_address
        if (selectedOrder.delivery_address) {
            if (typeof selectedOrder.delivery_address === "object") {
                const addr = selectedOrder.delivery_address
                return {
                    street: addr.street || addr.logradouro || "",
                    number: addr.number || addr.numero || "",
                    complement: addr.complement || addr.complemento || "",
                    neighborhood: addr.neighborhood || addr.bairro || "",
                    city: addr.city || addr.localidade || "",
                    state: addr.state || addr.uf || "",
                    zipCode: addr.zipCode || addr.zip_code || addr.cep || "",
                }
            }
            return {
                street: selectedOrder.delivery_address,
            }
        }

        return null
    }, [selectedOrder])

    // Automatically calculate refund value based on checked items
    const calculatedRefundValue = useMemo(() => {
        return calculateReturnNetTotal(
            returnItems
                .filter(item => item.checked)
                .map(item => ({
                    netItemValue: item.netItemValue,
                    price: item.price,
                    quantity: item.quantity,
                    orderedQuantity: item.maxQuantity,
                }))
        )
    }, [returnItems])

    const replacementTotal = useMemo(() => {
        return replacementItems.reduce((sum, item) => sum + Number(item.product.price || 0) * item.quantity, 0)
    }, [replacementItems])

    const exchangeDifference = useMemo(() => Math.max(0, replacementTotal - calculatedRefundValue), [calculatedRefundValue, replacementTotal])
    const exchangeSurplus = useMemo(() => Math.max(0, calculatedRefundValue - replacementTotal), [calculatedRefundValue, replacementTotal])

    useEffect(() => {
        if (resolutionType === "refund") {
            if (refundType === "full") {
                if (isCancellationRequest) {
                    const orderPaid = Number(rawReturnRequestData?.orderPaidAmount || returnRequest?.orderPaidAmount || selectedOrder?.totalAmount || 0)
                    setRefundValue(orderPaid > 0 ? orderPaid : calculatedRefundValue)
                } else {
                    setRefundValue(calculatedRefundValue)
                }
            }
        } else if (resolutionType === "exchange" && exchangeBalanceResolution === "refund") {
            setRefundValue(exchangeSurplus)
        } else {
            setRefundValue(0)
        }

        if (resolutionType === "store_credit") {
            if (creditType === "full") {
                setCreditValue(calculatedRefundValue)
            }
        } else if (resolutionType === "exchange" && exchangeBalanceResolution === "store_credit") {
            setCreditValue(exchangeSurplus)
        } else {
            setCreditValue(0)
        }
    }, [calculatedRefundValue, creditType, refundType, resolutionType, exchangeBalanceResolution, exchangeSurplus, isCancellationRequest, rawReturnRequestData?.orderPaidAmount, returnRequest?.orderPaidAmount, selectedOrder?.totalAmount])

    const getReplacementStock = useCallback((product: ProductBucketItem) => {
        if (product.has_variants) {
            return (product.variants || []).reduce((sum: number, v: any) => sum + Number(v.stock || 0), 0)
        }
        return Number(product.stock || 0)
    }, [])

    const getReplacementMaxQty = useCallback((product: ProductBucketItem) => {
        if (product.allow_sell_without_stock) return undefined
        if (salesSettings.allowNegativeStock !== false) return undefined
        return Math.max(0, getReplacementStock(product))
    }, [salesSettings.allowNegativeStock, getReplacementStock])

    const addReplacementProduct = useCallback((product: ProductBucketItem, opts?: { variantId?: string | null; variantName?: string | null; qty?: number }) => {
        const variantId = opts?.variantId || null
        const variantName = opts?.variantName || null
        const addQty = Math.max(1, Number(opts?.qty || 1))

        const proceed = () => {
            setReplacementItems(prev => {
                const existingIdx = prev.findIndex(
                    item => item.product.id === product.id && (item.variantId || null) === variantId
                )
                if (existingIdx >= 0) {
                    return prev.map((item, idx) =>
                        idx === existingIdx ? { ...item, quantity: item.quantity + addQty } : item
                    )
                }
                return [...prev, { product, quantity: addQty, variantId, variantName }]
            })
            productBucket.setSearchQuery("")
            setIsReplacementSearchOpen(false)
        }

        const availableStock = getReplacementStock(product)
        if (!product.allow_sell_without_stock && addQty > availableStock) {
            if (salesSettings.allowNegativeStock === false) {
                notifyError(`O produto "${product.name}" está sem estoque e as configurações da empresa não permitem vendas com estoque negativo.`)
                return
            }
            setPendingZeroStockItem({ product: { name: product.name }, callback: proceed })
            setShowZeroStockAlert(true)
            return
        }

        proceed()
    }, [productBucket, getReplacementStock, salesSettings.allowNegativeStock, notifyError])

    const handleSelectReplacementProduct = useCallback((product: ProductBucketItem) => {
        const prodAny = product as any
        const variantsList = prodAny.variants || prodAny.product_variants || []
        const hasVariants = Boolean(product.has_variants || (Array.isArray(variantsList) && variantsList.length > 0))

        if (hasVariants) {
            setSelectedProductForVariant(product)
            setIsVariantSheetOpen(true)
            setIsReplacementSearchOpen(false)
            return
        }

        const promoPrice = prodAny.promotional_price
        const categoryId = prodAny.category_id
        const pr = computeItemDisplayPrice(
            Number(product.price || 0),
            promoPrice && Number(promoPrice) < Number(product.price || 0) ? Number(promoPrice) : null,
            promotions,
            { productId: product.id, categoryId: categoryId || undefined }
        )

        addReplacementProduct({
            ...product,
            price: pr.bestPrice,
        })
    }, [promotions, addReplacementProduct])

    const handleReplacementVariantsConfirm = useCallback((
        selections: Array<{ variantId: string; qty: number }>
    ) => {
        const product = selectedProductForVariant
        if (!product) return
        const variantsList = product.variants || product.product_variants || []

        for (const sel of selections) {
            if (!sel.qty || sel.qty <= 0) continue
            const variant = variantsList.find((v: any) => v.id === sel.variantId)
            if (!variant) continue
            const variantLabel = variant.variant_name || variant.name || ""
            const variantPrice = Number(variant.price ?? variant.sale_price ?? product.price ?? 0)
            const variantPromo = variant.promotional_price ?? product.promotional_price
            const pr = computeItemDisplayPrice(
                variantPrice,
                variantPromo && Number(variantPromo) < variantPrice ? Number(variantPromo) : null,
                promotions,
                { productId: product.id, categoryId: product.category_id || undefined }
            )
            const variantStock = Number(variant.stock_available ?? variant.stock_quantity ?? variant.stock ?? 0)
            const variantImage = variant.variant_options?.image || variant.image || product.image || null

            addReplacementProduct(
                {
                    ...product,
                    name: variantLabel ? `${product.name} - ${variantLabel}` : product.name,
                    sku: variant.sku || product.sku,
                    price: pr.bestPrice,
                    stock: variantStock,
                    image: variantImage,
                    has_variants: false,
                },
                { variantId: variant.id, variantName: variantLabel, qty: sel.qty }
            )
        }

        setIsVariantSheetOpen(false)
        setSelectedProductForVariant(null)
        productBucket.setSearchQuery("")
    }, [selectedProductForVariant, promotions, addReplacementProduct, productBucket])

    const updateReplacementQty = useCallback((index: number, quantity: number) => {
        const item = replacementItems[index]
        if (!item) return

        const nextQty = Math.max(1, quantity)
        const applyQty = () => setReplacementItems(prev => prev.map((prevItem, prevIndex) => (
            prevIndex === index ? { ...prevItem, quantity: nextQty } : prevItem
        )))

        const availableStock = getReplacementStock(item.product)
        if (nextQty > item.quantity && !item.product.allow_sell_without_stock && nextQty > availableStock) {
            if (salesSettings.allowNegativeStock === false) {
                notifyError(`Estoque insuficiente de "${item.product.name}" (${availableStock} disponíveis). A empresa não permite vendas com estoque negativo.`)
                return
            }
            setPendingZeroStockItem({ product: { name: item.product.name }, callback: applyQty })
            setShowZeroStockAlert(true)
            return
        }

        applyQty()
    }, [replacementItems, getReplacementStock, salesSettings.allowNegativeStock, notifyError])

    const removeReplacementProduct = useCallback((index: number) => {
        setReplacementItems(prev => prev.filter((_, itemIndex) => itemIndex !== index))
    }, [])

    const computeChangedFields = useCallback((data: Partial<ReturnRequest> & Record<string, any>) => {
        if (!returnRequest) return []
        const fields: string[] = []

        if (data.status && data.status !== returnRequest.status) fields.push("status")

        const originalResolution = returnRequest.approvedResolution || returnRequest.desiredResolution || "refund"
        if (data.resolutionType && data.resolutionType !== originalResolution) fields.push("resolução")
        if (Number(data.refundValue || 0) !== Number(returnRequest.refundValue || 0)) fields.push("valor do reembolso")
        if (Number(data.storeCreditValue || 0) !== Number(returnRequest.storeCreditValue || 0)) fields.push("vale-compra")
        if ((data.observations || "") !== (returnRequest.sellerNotes || "")) fields.push("observações")
        if (data.refundPaymentMethod && normalizeRefundMethod(data.refundPaymentMethod) !== normalizeRefundMethod(returnRequest.refundPaymentMethod)) {
            fields.push("método de reembolso")
        }

        const originalItems = returnRequest.items || []
        const nextItems = data.items || []
        if (nextItems.length !== originalItems.length) {
            fields.push("itens")
        } else {
            const itemsChanged = nextItems.some((item: any) => {
                const original = originalItems.find((i: any) => i.id === item.id)
                if (!original) return true
                return (
                    Number(item.quantity) !== Number(original.quantity) ||
                    item.reason !== original.reason ||
                    item.condition !== original.condition
                )
            })
            if (itemsChanged) fields.push("itens")
        }

        // Evidências já existentes são geridas direto na aba; aqui só entram as novas.
        if ((data.evidence?.length || 0) > 0) fields.push("evidências")

        return fields
    }, [returnRequest])

    /**
     * Em modo admin, abre o modal "Salvar alterações" (motivo/risk/notificação)
     * antes de persistir e envia o contexto para o server action.
     */
    const saveWithAdminGate = useCallback(async (data: Partial<ReturnRequest> & Record<string, any>) => {
        if (!adminContext || !adminActionGate) {
            onSave(data)
            return
        }
        const changedFields = computeChangedFields(data)
        const gate = await adminActionGate(changedFields)
        if (gate?.cancelled) return
        onSave({ ...data, adminActionCtx: gate?.ctx ?? null })
    }, [adminContext, adminActionGate, computeChangedFields, onSave])

    const handleReverseLogisticsStatusSelect = useCallback((val: string) => {
        const nextStatus = val as ReverseLogisticsStatus
        if (isReverseLogisticsStatusRegression(reverseLogisticsStatus, nextStatus)) {
            setStatusRegressionModal({
                nextStatus,
                reasonValue: "",
                customReason: "",
            })
            return
        }
        setReverseLogisticsStatusChangeReason(null)
        setReverseLogisticsStatus(nextStatus)
    }, [reverseLogisticsStatus])

    const confirmReverseLogisticsStatusRegression = useCallback(() => {
        if (!statusRegressionModal) return
        const { nextStatus, reasonValue, customReason } = statusRegressionModal
        const foundLabel = REVERSE_LOGISTICS_STATUS_CHANGE_REASONS.find((r) => r.value === reasonValue)?.label
        const finalReason = reasonValue === "other"
            ? `Outro: ${customReason.trim()}`
            : (foundLabel || reasonValue)
        setReverseLogisticsStatusChangeReason(finalReason)
        setReverseLogisticsStatus(nextStatus)
        setStatusRegressionModal(null)
    }, [statusRegressionModal])

    const reloadReturnDetails = useCallback(async () => {
        if (!returnRequest?.id) return
        const detailRes: any = await getReturnRequestDetailsAction(partnerId, returnRequest.id, { adminBypass: adminContext })
        if (detailRes.success && detailRes.data) {
            setRawReturnRequestData(detailRes.data)
            if (detailRes.data.returnEvents) {
                setReturnEvents(detailRes.data.returnEvents)
            }
        }
    }, [returnRequest?.id, partnerId, adminContext])

    const persistPostApprovalLogistics = useCallback(async () => {
        if (!returnRequest?.id) return
        setIsSavingLogistics(true)
        try {
            const res = await updateReturnReverseLogisticsAction({
                partnerId,
                requestId: returnRequest.id,
                reverseLogisticsMethod: hasOnlyServices ? "not_required" : reverseLogisticsMethod,
                reverseLogisticsStatus: hasOnlyServices || reverseLogisticsMethod === "not_required" ? "not_required" : reverseLogisticsStatus,
                returnFreightPayer: hasOnlyServices || reverseLogisticsMethod === "not_required" || reverseLogisticsMethod === "in_person" ? null : returnFreightPayer,
                reverseLogisticsTrackingCode: hasOnlyServices || reverseLogisticsMethod === "not_required" ? null : (reverseLogisticsTrackingCode.trim() || null),
                reverseLogisticsNotes: hasOnlyServices ? null : (reverseLogisticsNotes.trim() || null),
                reverseLogisticsStatusChangeReason: reverseLogisticsStatusChangeReason || undefined,
                sellerNotes: observations,
            })
            if (!res.success) throw new Error(res.error)
            setReverseLogisticsStatusChangeReason(null)
            notifySuccess("Logística reversa atualizada com sucesso!")
            await reloadReturnDetails()
        } catch (err: any) {
            notifyError(err?.message || "Erro ao atualizar logística reversa.")
        } finally {
            setIsSavingLogistics(false)
        }
    }, [
        returnRequest?.id,
        partnerId,
        hasOnlyServices,
        reverseLogisticsMethod,
        reverseLogisticsStatus,
        returnFreightPayer,
        reverseLogisticsTrackingCode,
        reverseLogisticsNotes,
        reverseLogisticsStatusChangeReason,
        observations,
        reloadReturnDetails,
        notifySuccess,
        notifyError,
    ])

    const handleSavePostApprovalLogistics = useCallback(async () => {
        if (!returnRequest?.id || isSavingLogistics) return
        await persistPostApprovalLogistics()
    }, [returnRequest?.id, isSavingLogistics, persistPostApprovalLogistics])

    const launchSellerRefundFlow = useCallback(async (
        payload: Partial<ReturnRequest> & Record<string, any>,
        stockPlanItems: { id: string; quantity: number }[] | null,
    ) => {
        setIsPreparingSellerRefund(true)
        try {
            let targetRequestId = returnRequest?.id || null
            let createdDraft = false

            if (!targetRequestId) {
                if (!onCreateDraftForRefund) {
                    notifyError("Não foi possível iniciar o fluxo de reembolso agora. Salve a solicitação primeiro.")
                    return
                }
                const draftId = await onCreateDraftForRefund(payload)
                if (!draftId) return
                targetRequestId = draftId
                createdDraft = true
            }

            const targetAmount =
                resolutionType === "exchange" && exchangeSurplus > 0 && exchangeBalanceResolution === "refund"
                    ? Number(exchangeSurplus)
                    : Number(payload.refundValue || refundValue || 0)

            setSellerRefundTargetRequestId(targetRequestId)
            setSellerRefundTargetAmount(targetAmount > 0 ? targetAmount : null)
            setSellerRefundTargetReason(String(payload.observations || observations || "").trim())
            setSellerRefundCreatedDraft(createdDraft)
            setPendingStockPlanAfterRefund(stockPlanItems)
            setPendingLogisticsAfterRefund({
                reverseLogisticsMethod: payload.reverseLogisticsMethod ?? null,
                reverseLogisticsStatus: payload.reverseLogisticsStatus ?? null,
                returnFreightPayer: payload.returnFreightPayer ?? null,
                reverseLogisticsTrackingCode: payload.reverseLogisticsTrackingCode ?? null,
                reverseLogisticsNotes: payload.reverseLogisticsNotes ?? null,
                sellerNotes: payload.observations ?? undefined,
            })
            setIsSellerRefundModalOpen(true)
        } finally {
            setIsPreparingSellerRefund(false)
        }
    }, [
        returnRequest?.id,
        onCreateDraftForRefund,
        notifyError,
        resolutionType,
        exchangeSurplus,
        exchangeBalanceResolution,
        refundValue,
        observations,
    ])

    const completeSave = useCallback(async (returnToInventoryItems: { id: string; quantity: number }[]) => {
        if (!pendingSaveData) return
        const shouldLaunchRealMpRefund =
            !adminContext &&
            canRbac("orders.can_refund") &&
            Boolean(pendingSaveData.__launchSellerMpRefund)

        if (shouldLaunchRealMpRefund) {
            const cleanPayload = { ...pendingSaveData }
            delete cleanPayload.__launchSellerMpRefund
            setIsStockPlanModalOpen(false)
            setPendingSaveData(null)
            await launchSellerRefundFlow(cleanPayload, returnToInventoryItems)
            return
        }

        await saveWithAdminGate({
            ...pendingSaveData,
            returnToInventory: returnToInventoryItems.length > 0,
            returnToInventoryItems,
        })
        setPendingSaveData(null)
        setIsStockPlanModalOpen(false)
    }, [pendingSaveData, saveWithAdminGate, adminContext, canRbac, launchSellerRefundFlow])

    const handleSaveStockPlan = useCallback(async () => {
        if (!returnRequest?.id || !canManageReturnStock) return
        const planItems: { returnItemId: string; quantity: number }[] = []
        for (const item of allStockEligibleItems) {
            const planned = Math.max(0, Number(stockTabPlan[item.id] ?? item.stockReturnPlannedQty ?? 0))
            const received = Number(item.stockReturnReceivedQty ?? 0)
            if (planned < received) {
                notifyError(`O item "${item.productName}" já teve ${received} unidade(s) recebida(s). O planejado não pode ser menor que o recebido.`)
                return
            }
            if (planned > item.quantity) {
                notifyError(`O item "${item.productName}" permite planejar no máximo ${item.quantity} unidade(s).`)
                return
            }
            if (planned > 0) {
                planItems.push({ returnItemId: item.id, quantity: Math.trunc(planned) })
            }
        }
        setIsSavingStockPlan(true)
        try {
            const res: any = await updateReturnStockPlanAction(
                { partnerId, requestId: returnRequest.id, items: planItems },
                { adminBypass: adminContext },
            )
            if (!res.success) throw new Error(res.error)
            const totalPlanned = Number(res.data?.totalPlanned ?? 0)
            notifySuccess(
                totalPlanned > 0
                    ? `Planejamento salvo: ${totalPlanned} unidade(s) prevista(s) para retorno ao estoque.`
                    : "Planejamento salvo: nenhum item será reposto ao estoque."
            )
            await reloadReturnDetails()
        } catch (err: any) {
            notifyError(err?.message || "Erro ao salvar planejamento de estoque.")
        } finally {
            setIsSavingStockPlan(false)
        }
    }, [returnRequest?.id, canManageReturnStock, allStockEligibleItems, stockTabPlan, partnerId, adminContext, notifySuccess, notifyError, reloadReturnDetails])

    const handleConfirmStockReceipt = useCallback(async () => {
        if (!returnRequest?.id || !canManageReturnStock) return
        const receiptItems: { returnItemId: string; quantity: number }[] = []
        for (const item of allStockEligibleItems) {
            const qty = Math.trunc(Number(stockTabReceipt[item.id] ?? 0))
            if (!Number.isFinite(qty) || qty <= 0) continue
            const planned = Number(item.stockReturnPlannedQty ?? 0)
            const received = Number(item.stockReturnReceivedQty ?? 0)
            const pending = Math.max(0, planned - received)
            if (planned <= 0) {
                notifyError(`O item "${item.productName}" ainda não foi planejado para retorno ao estoque.`)
                return
            }
            if (qty > pending) {
                notifyError(`O item "${item.productName}" possui apenas ${pending} unidade(s) pendente(s) de recebimento.`)
                return
            }
            receiptItems.push({ returnItemId: item.id, quantity: qty })
        }
        if (receiptItems.length === 0) {
            notifyError("Informe a quantidade recebida de ao menos um item para confirmar a chegada.")
            return
        }
        setIsConfirmingStockReceipt(true)
        try {
            const res: any = await confirmReturnStockReceiptAction(
                {
                    partnerId,
                    requestId: returnRequest.id,
                    items: receiptItems,
                    notes: stockReceiptNotes.trim() || null,
                },
                { adminBypass: adminContext },
            )
            if (!res.success) throw new Error(res.error)
            const stockMode = res.data?.stockMode
            notifySuccess(
                stockMode === "in"
                    ? "Recebimento confirmado e entrada no estoque gerada com sucesso!"
                    : "Recebimento confirmado e reservas do pedido liberadas com sucesso!"
            )
            setStockReceiptNotes("")
            await reloadReturnDetails()
        } catch (err: any) {
            notifyError(err?.message || "Erro ao confirmar recebimento no estoque.")
        } finally {
            setIsConfirmingStockReceipt(false)
        }
    }, [returnRequest?.id, canManageReturnStock, allStockEligibleItems, stockTabReceipt, stockReceiptNotes, partnerId, adminContext, notifySuccess, notifyError, reloadReturnDetails])

    const handleSelectCustomer = useCallback((customer: any) => {
        setSelectedOrder((prev: any) => {
            if (!prev) return null
            return {
                ...prev,
                buyer_id: customer.id,
                customer_name: customer.name,
                customer: {
                    ...prev.customer,
                    id: customer.id,
                    name: customer.name,
                    email: customer.email || "",
                    phone: customer.phone || "",
                    image_url: customer.image_url || customer.avatar_url || null,
                }
            }
        })
        setIsCustomerSheetOpen(false)
    }, [])

    const handleRemoveCustomer = useCallback(() => {
        setSelectedOrder((prev: any) => {
            if (!prev) return null
            return {
                ...prev,
                buyer_id: null,
                customer_name: "Consumidor Final",
                customer: null,
            }
        })
    }, [])

    const openStockPlanModal = useCallback(() => {
        const initialQty: Record<string, number> = {}
        stockEligibleItems.forEach((item) => {
            const existingPlan = Number(item.stockReturnPlannedQty ?? 0)
            initialQty[item.id] = existingPlan > 0 ? Math.min(existingPlan, item.quantity) : item.quantity
        })
        setStockPlanQuantities(initialQty)
        setIsStockPlanModalOpen(true)
    }, [stockEligibleItems])

    const handleFormSubmit = async () => {
        if (checkedItems.length === 0) return

        if (salesSettings.allowNegativeStock === false) {
            const invalidReplacement = replacementItems.find(item =>
                !item.product.allow_sell_without_stock && item.quantity > getReplacementStock(item.product)
            )
            if (invalidReplacement) {
                notifyError(`O produto "${invalidReplacement.product.name}" não possui estoque suficiente (${getReplacementStock(invalidReplacement.product)} disponíveis) e as configurações da empresa bloqueiam vendas com estoque negativo.`)
                return
            }
        }

        setIsUploading(true)

        try {
            const finalEvidenceUploads: any[] = []
            const finalEvidenceImages: string[] = []
            const uploadedFiles: { file: File; upload: any }[] = []

            // Imagens, vídeos e documentos pendentes são enviados em paralelo ao salvar.
            const stagedImageFiles = evidenceImages.filter((img): img is File => img instanceof File)
            const stagedDocFiles = evidenceUploads
                .filter((u: any) => u?.file instanceof File)
                .map((u: any) => u.file as File)
            const filesToUpload = [...stagedImageFiles, ...stagedDocFiles]

            const fileUploadTasks = filesToUpload.map(async (file) => {
                try {
                    const uploaded = await evidenceUploader.uploadFile(file)
                    const uploadObj = {
                        file_url: uploaded.publicUrl,
                        file_key: uploaded.key,
                        file_name: file.name,
                        file_type: uploaded.contentType || file.type,
                        file_size: file.size,
                        file_hash: uploaded.sha256 || undefined,
                        metadata: { originalName: file.name },
                    }
                    finalEvidenceUploads.push(uploadObj)
                    uploadedFiles.push({ file, upload: uploadObj })
                    if (file.type.startsWith("image/")) {
                        finalEvidenceImages.push(uploaded.publicUrl ?? "")
                    }
                } catch (uploadErr) {
                    console.error("Error uploading evidence file:", file.name, uploadErr)
                    notifyError(`Falha ao enviar "${file.name}". Verifique se o formato é permitido (imagens, vídeos de 10s a 60s e PDF).`)
                }
            })

            const videoUploadTasks = evidenceVideos.map(async (videoItem) => {
                try {
                    const finalVideoFile = await compressVideoIfNeeded(videoItem.file, videoItem.duration)
                    const resolvedMime = resolveVideoMimeType(finalVideoFile)
                    const firstBytes = await readFirstBytes(finalVideoFile)
                    const uploaded = await evidenceUploader.uploadFile(finalVideoFile, {
                        contentType: resolvedMime,
                        duration: videoItem.duration,
                        firstBytesBase64: bytesToBase64(firstBytes),
                    })
                    const uploadObj = {
                        file_url: uploaded.publicUrl,
                        file_key: uploaded.key,
                        file_name: finalVideoFile.name,
                        file_type: uploaded.contentType || resolvedMime,
                        file_size: finalVideoFile.size,
                        file_hash: uploaded.sha256 || undefined,
                        metadata: {
                            originalName: finalVideoFile.name,
                            duration: Math.round(videoItem.duration),
                        },
                    }
                    finalEvidenceUploads.push(uploadObj)
                    uploadedFiles.push({ file: videoItem.file, upload: uploadObj })
                } catch (uploadErr: any) {
                    console.error("Error uploading video evidence:", videoItem.file.name, uploadErr)
                    notifyError(uploadErr?.message || `Falha ao enviar o vídeo "${videoItem.file.name}".`)
                }
            })

            await Promise.all([...fileUploadTasks, ...videoUploadTasks])

            const cleanEvidenceImages = finalEvidenceImages.filter(Boolean)
            const cleanEvidenceUploads = finalEvidenceUploads.filter(Boolean)

            // Em edição a evidência já é persistida direto na solicitação existente.
            if (mode === "edit" && returnRequest?.id && uploadedFiles.length > 0) {
                const persistedFiles = new Set<File>()
                await Promise.all(
                    uploadedFiles.map(async ({ file, upload }) => {
                        try {
                            const saved = await saveReturnEvidenceAction(
                                partnerId,
                                returnRequest.id,
                                upload.file_key,
                                upload.file_name,
                                upload.file_type,
                                upload.file_size,
                                upload.file_hash,
                                typeof upload.metadata?.duration === "number" ? upload.metadata.duration : undefined,
                            )
                            if (saved.success) {
                                persistedFiles.add(file)
                            } else {
                                notifyError((saved as any).error || `Erro ao salvar a evidência "${upload.file_name}".`)
                            }
                        } catch (saveErr) {
                            console.error("Error persisting evidence:", upload.file_name, saveErr)
                            notifyError(`Erro ao salvar a evidência "${upload.file_name}".`)
                        }
                    })
                )

                // Evita reenviar/duplicar evidências já persistidas em um novo salvamento.
                if (persistedFiles.size > 0) {
                    setEvidenceImages((prev) =>
                        prev.filter((img) => !(img instanceof File && persistedFiles.has(img))),
                    )
                    setEvidenceVideos((prev) => {
                        prev.forEach((v) => {
                            if (persistedFiles.has(v.file) && v.previewUrl) URL.revokeObjectURL(v.previewUrl)
                        })
                        return prev.filter((v) => !persistedFiles.has(v.file))
                    })
                    setEvidenceUploads((prev) =>
                        prev.filter((row: any) => !(row?.file instanceof File && persistedFiles.has(row.file))),
                    )
                    setEvidenceRefreshKey((k) => k + 1)
                }
            }

            const payload = {
                orderId: selectedOrder.id,
                orderNumber: selectedOrder.order_number,
                customerId: selectedOrder.buyer_id || selectedOrder.customer?.id || "",
                customerName: selectedOrder.customer_name || selectedOrder.customer?.name || "Cliente",
                customerEmail: selectedOrder.customer?.email || "",
                customerPhone: selectedOrder.customer?.phone || "",
                customerAddress: customerAddress ? `${customerAddress.street}, ${customerAddress.number || ""} - ${customerAddress.city || ""}` : "",
                desiredResolution: resolutionType,
                resolutionType,
                refundType,
                creditType,
                status: returnStatus,
                refundValue,
                refundPaymentMethod,
                accountId: hasFinancialModule ? (financeAccountId || null) : null,
                storeCreditValue: creditValue,
                replacementProduct,
                exchangeDeliveryType,
                exchangeDeliveryStatus,
                exchangeItems: replacementItems.map(item => ({
                    product_id: item.product.id,
                    variant_id: item.variantId || null,
                    quantity: item.quantity,
                    unit_price: Number(item.product.price || 0),
                    product_name: item.product.name || "",
                    sku: item.product.sku || "",
                    image: item.product.image || null,
                })),
                exchangeBalanceResolution: (resolutionType === "exchange" && exchangeSurplus > 0) ? exchangeBalanceResolution : null,
                reverseLogisticsMethod: hasOnlyServices ? "not_required" : reverseLogisticsMethod,
                reverseLogisticsStatus: hasOnlyServices || reverseLogisticsMethod === "not_required" ? "not_required" : reverseLogisticsStatus,
                returnFreightPayer: hasOnlyServices || reverseLogisticsMethod === "not_required" || reverseLogisticsMethod === "in_person" ? null : returnFreightPayer,
                reverseLogisticsTrackingCode: hasOnlyServices || reverseLogisticsMethod === "not_required" ? null : (reverseLogisticsTrackingCode.trim() || null),
                reverseLogisticsNotes: hasOnlyServices ? null : (reverseLogisticsNotes.trim() || null),
                reverseLogisticsStatusChangeReason: reverseLogisticsStatusChangeReason || undefined,
                returnDate: returnDate.toISOString(),
                observations,
                evidenceImages: cleanEvidenceImages,
                evidence: cleanEvidenceUploads,
                items: checkedItems.map(item => ({
                    id: item.id,
                    productId: item.productId,
                    productName: item.productName,
                    sku: item.sku,
                    image: item.image,
                    price: item.price,
                    netItemValue: item.netItemValue,
                    quantity: item.quantity,
                    reason: item.reason,
                    condition: item.condition,
                    lineType: item.lineType,
                })),
            }

            const isMpAutomaticRefund =
                ["APPROVED", "RESOLVED"].includes(returnStatus) &&
                (resolutionType === "refund" || (resolutionType === "exchange" && exchangeSurplus > 0 && exchangeBalanceResolution === "refund")) &&
                refundPaymentMethod === "Mercado Pago" &&
                isMercadoPagoOrder

            if (isMpAutomaticRefund && !adminContext) {
                if (!canRbac("orders.can_refund")) {
                    notifyError("Você não possui permissão para executar reembolsos nesta loja.")
                    return
                }
                if (shouldAskStockPlanOnSave) {
                    setPendingSaveData({ ...payload, __launchSellerMpRefund: true })
                    openStockPlanModal()
                    return
                }
                const isApprovedStockStatus = ["APPROVED", "PROCESSING", "RESOLVED"].includes(returnStatus)
                const emptyPlanForApproval = isApprovedStockStatus && !hasOnlyServices && stockEligibleItems.length === 0 ? [] : null
                await launchSellerRefundFlow(payload, emptyPlanForApproval)
                return
            }

            if (shouldAskStockPlanOnSave) {
                setPendingSaveData(payload)
                openStockPlanModal()
                return
            }

            const isApprovedStockStatus = ["APPROVED", "PROCESSING", "RESOLVED"].includes(returnStatus)
            const emptyPlanForApproval = isApprovedStockStatus && !hasOnlyServices && stockEligibleItems.length === 0 ? [] : null
            await saveWithAdminGate({ ...payload, returnToInventory: false, returnToInventoryItems: emptyPlanForApproval })
        } catch (err) {
            console.error("Error saving return request:", err)
        } finally {
            setIsUploading(false)
        }
    }

    const isSaveDisabled =
        isSaving ||
        isUploading ||
        isPreparingSellerRefund ||
        !selectedOrder ||
        returnItems.filter(item => item.checked).length === 0 ||
        isViewOnly ||
        (isConsumidorFinal && (resolutionType === "store_credit" || (resolutionType === "exchange" && exchangeSurplus > 0 && exchangeBalanceResolution === "store_credit")))

    const pageTitle = mode === "create"
        ? "Nova devolução"
        : mode === "edit"
            ? `Editar devolução DVL-${returnRequest?.id.slice(0, 6).toUpperCase()}`
            : `Detalhes da devolução DVL-${returnRequest?.id.slice(0, 6).toUpperCase()}`

    const showGeneralSidebar = activeTab === "general"
    const showDeliverySidebar = activeTab === "delivery" && !hasOnlyServices && Boolean(returnRequest || selectedOrder)
    const showStockSidebar =
        activeTab === "stock" &&
        mode !== "create" &&
        Boolean(returnRequest) &&
        !["REJECTED", "EXPIRED"].includes(returnStatus) &&
        isReturnStockStatus &&
        allStockEligibleItems.length > 0
    const showSidebar = showGeneralSidebar || showDeliverySidebar || showStockSidebar

    return (
        <FadeIn className="h-full">
            <div className="flex flex-col h-full bg-white dark:bg-dark-background overflow-hidden">
                <Tabs value={activeTab} onValueChange={setActiveTab} className="flex flex-col h-full w-full">
                    <div ref={scrollContainerRef} onScroll={handleScroll} className="flex-1 overflow-y-auto custom-scrollbar w-full relative pb-20 md:pb-0">

                        {/* Sticky Header */}
                        <div className="sticky top-0 z-30 w-full max-w-[1300px] mx-auto bg-white dark:bg-dark-surface border-b transition-all duration-500 ease-in-out">
                            <div className="max-w-[1300px] mx-auto relative px-4 md:px-6 md:pt-4">

                                {/* Back button - desktop only */}
                                <div className={`absolute -left-12 top-7 h-full hidden lg:flex justify-center transition-all duration-500 ${isScrolled ? "scale-90" : "scale-100"}`}>
                                    <Button variant="filled" onClick={handleBack} className="w-10 h-10 p-0 flex items-center justify-center">
                                        <ChevronLeftIcon className="w-5 h-5 text-brand-inactive-text dark:text-dark-body" />
                                    </Button>
                                </div>

                                {/* Title row */}
                                <div className="hidden md:flex items-start justify-between md:py-0 md:mb-0">
                                    <div className="flex flex-col gap-1 overflow-hidden min-w-0">
                                        <h1 className={`font-bold transition-all duration-500 ease-in-out flex flex-wrap items-center gap-3 ${isScrolled ? "text-xl" : "text-xl md:text-3xl"}`}>
                                            <span className="hidden md:inline truncate">{pageTitle}</span>
                                            {mode !== "create" && returnRequest && (
                                                <>
                                                    <Badge variant={getReturnStatusMeta(returnStatus).variant}>
                                                        {getReturnStatusMeta(returnStatus).label}
                                                    </Badge>
                                                    {(Boolean(returnRequest.reportedToDuditAt) || returnStatus === "ESCALATED") &&
                                                        !["RESOLVED", "EXPIRED"].includes(returnStatus) &&
                                                        returnStatus !== "ESCALATED" && (
                                                            <Badge variant="purple">
                                                                Em mediação Dudit
                                                            </Badge>
                                                        )}
                                                </>
                                            )}
                                        </h1>
                                        <div className={`hidden md:block text-brand-inactive-text dark:text-dark-body text-[15px] font-medium transition-all duration-500 ease-in-out overflow-hidden ${isScrolled ? "max-h-0 opacity-0" : "max-h-20 opacity-100"}`}>
                                            {mode === "create"
                                                ? "Crie uma nova solicitação de devolução vinculada a um pedido."
                                                : "Gerencie e atualize a solicitação de devolução de produtos."}
                                        </div>
                                    </div>

                                    {/* Desktop action buttons only */}
                                    <div className="hidden md:flex items-center gap-3 shrink-0 ml-3">
                                        {isViewOnly ? (
                                            (showReturnShippingButton || returnRequest || onEdit) && (
                                                <ActionsDropdown
                                                    onEdit={onEdit}
                                                    onPrint={returnRequest ? () => setIsPrintModalOpen(true) : undefined}
                                                >
                                                    {showReturnShippingButton && (
                                                        <DropdownItem onClick={handleOpenReturnShipping}>
                                                            <TruckIcon size={18} /> Etiqueta de devolução
                                                        </DropdownItem>
                                                    )}
                                                </ActionsDropdown>
                                            )
                                        ) : (
                                            <>
                                                <Button variant="outline" onClick={handleBack} disabled={isSaving || isUploading}>
                                                    Cancelar
                                                </Button>
                                                {showReturnShippingButton && (
                                                    <ActionsDropdown>
                                                        <DropdownItem onClick={handleOpenReturnShipping}>
                                                            <TruckIcon size={18} /> Etiqueta de devolução
                                                        </DropdownItem>
                                                    </ActionsDropdown>
                                                )}
                                                <Button onClick={handleFormSubmit} disabled={isSaveDisabled} leftIcon={<SaveIcon size={18} />}>
                                                    {isSaving || isUploading ? "Salvando..." : "Salvar"}
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {/* Tabs */}
                                <div className={`w-full transition-all duration-500 ${isScrolled ? "md:mt-2" : "md:mt-4"}`}>
                                    <TabsList className="bg-transparent p-0 gap-6 w-full justify-start border-b-0">
                                        <TabsTrigger value="general">Dados gerais</TabsTrigger>
                                        {!hasOnlyServices && (
                                            <TabsTrigger value="delivery">Logística reversa</TabsTrigger>
                                        )}
                                        {mode !== "create" && Boolean(returnRequest) && (
                                            <TabsTrigger value="stock">Estoque</TabsTrigger>
                                        )}
                                        {!adminContext &&
                                            mode !== "create" &&
                                            Boolean(returnRequest?.id) &&
                                            Boolean(selectedOrder?.id) &&
                                            canRbac("orders.can_refund") && (
                                                <TabsTrigger value="mp_refund">Reembolso</TabsTrigger>
                                            )}
                                        {extraTabs?.map((tab) => (
                                            <TabsTrigger key={tab.value} value={tab.value}>{tab.label}</TabsTrigger>
                                        ))}
                                        <TabsTrigger value="evidence">Evidências</TabsTrigger>
                                        <TabsTrigger value="observations">Observações</TabsTrigger>
                                        {mode !== "create" && (
                                            <TabsTrigger value="history">Histórico</TabsTrigger>
                                        )}
                                    </TabsList>
                                </div>
                            </div>
                        </div>

                        {/* Content Area */}
                        <div className="px-3 md:px-6 py-6 max-w-[1300px] mx-auto min-h-[400px]">
                            <div className={showSidebar ? "grid grid-cols-12 gap-y-8 md:gap-y-0" : "grid grid-cols-1"}>
                                <div className={showSidebar ? "col-span-12 lg:col-span-8 pr-0 lg:pr-12" : "col-span-12"}>
                                    <TabsContent value="general" className="mt-0">
                                        <FadeIn key="general" className="space-y-8">
                                            {/* Cliente - Mobile/Tablet only */}
                                            {selectedOrder && (
                                                <div className="lg:hidden">
                                                    <CustomerMobileBar
                                                        customer={selectedOrder.customer || {
                                                            name: selectedOrder.customer_name || selectedOrder.customer?.name || "Cliente",
                                                            email: selectedOrder.customer?.email || "",
                                                            phone: selectedOrder.customer?.phone || "",
                                                        }}
                                                        address={customerAddress}
                                                        showMap={false}
                                                        onSelect={!isViewOnly && !isMarketplaceRequest ? () => setIsCustomerSheetOpen(true) : undefined}
                                                        onRemove={!isViewOnly && !isMarketplaceRequest ? handleRemoveCustomer : undefined}
                                                    />
                                                </div>
                                            )}
                                            {/* Search / Order Selection */}
                                            <FormSection title="Pedido Origem">
                                                <div className="space-y-4">
                                                    {mode === "create" ? (
                                                        <div ref={searchRef} className="relative">
                                                            <Input
                                                                placeholder="Pesquise pelo número do pedido..."
                                                                value={orderPicker.searchQuery}
                                                                onChange={(event) => {
                                                                    orderPicker.setSearchQuery(event.target.value)
                                                                    setIsOrderSearchOpen(true)
                                                                }}
                                                                onFocus={() => {
                                                                    setIsOrderSearchOpen(true)
                                                                    void orderPicker.loadBucket()
                                                                }}
                                                                prefix={<SearchIcon size={18} className="shrink-0 text-brand-inactive-text" />}
                                                                label="Buscar Pedido"
                                                                variant="full-rounded"
                                                            />

                                                            {isOrderSearchOpen && orderPicker.searchQuery.trim() && (
                                                                <motion.div
                                                                    initial={{ opacity: 0, y: 5 }}
                                                                    animate={{ opacity: 1, y: 0 }}
                                                                    exit={{ opacity: 0, y: 5 }}
                                                                    className="absolute left-0 right-0 top-full z-[9999] mt-2 max-h-72 overflow-y-auto rounded-xl border border-brand-border bg-white shadow-xl dark:border-dark-border dark:bg-dark-surface custom-scrollbar"
                                                                    onScroll={(e: React.UIEvent<HTMLDivElement>) => {
                                                                        const target = e.currentTarget
                                                                        if (target.scrollHeight - target.scrollTop - target.clientHeight < 20) {
                                                                            orderPicker.loadMore()
                                                                        }
                                                                    }}
                                                                >
                                                                    {orderPicker.displayed.map((order) => {
                                                                        const searchPaymentMeta = getPaymentStatusMeta(order.status)
                                                                        const searchDeliveryMeta = getOrderDeliveryBadgeMeta(order)
                                                                        const hasReturnHistory = Number(order.returnCount || order.return_count || 0) > 0

                                                                        return (
                                                                            <div
                                                                                key={order.id}
                                                                                className="flex items-center gap-4 p-3.5 border-b border-brand-border dark:border-dark-border last:border-0 transition-colors hover:bg-gray-50 dark:hover:bg-dark-border cursor-pointer"
                                                                                onClick={() => {
                                                                                    setSelectedOrder(order)
                                                                                    orderPicker.setSearchQuery(order.displayId)
                                                                                    setIsOrderSearchOpen(false)
                                                                                    // Map order items to returns checklist items
                                                                                    const mappedItems = (order.order_items || []).map((item: any) => {
                                                                                        const isServiceItem = !!item.service_id || item.line_type === "service_booking"
                                                                                        const variantImgKey = item.product_variants?.variant_options?.image || null
                                                                                        const imgKey = Array.isArray(item.products?.images) && item.products.images[0]
                                                                                            ? item.products.images[0]
                                                                                            : (variantImgKey || item.products?.video_thumbnail || item.products?.images
                                                                                                || (Array.isArray(item.services?.images) && item.services.images[0]
                                                                                                    ? item.services.images[0]
                                                                                                    : item.services?.video_thumbnail || item.services?.images || null))
                                                                                        const remainingQty = typeof item.remainingQuantity === "number" ? item.remainingQuantity : item.quantity || 1
                                                                                        return {
                                                                                            id: item.id,
                                                                                            productId: item.product_id || item.services?.id || item.id,
                                                                                            productName: item.product_name || item.products?.name || item.services?.name || (isServiceItem ? "Serviço" : "Produto"),
                                                                                            sku: item.products?.sku || item.services?.sku || "",
                                                                                            image: getR2ImageUrl(imgKey, "thumb"),
                                                                                            price: item.product_price || 0,
                                                                                            netItemValue: item.net_item_value || item.subtotal || item.product_price || 0,
                                                                                            quantity: Math.min(item.quantity || 1, remainingQty),
                                                                                            maxQuantity: remainingQty,
                                                                                            checked: false,
                                                                                            reason: isServiceItem ? "service_not_performed" : "defective",
                                                                                            condition: isServiceItem ? "not_performed" : "opened",
                                                                                            lineType: item.line_type || (isServiceItem ? "service_booking" : "product"),
                                                                                        }
                                                                                    })
                                                                                    setReturnItems(mappedItems)
                                                                                }}
                                                                            >
                                                                                <div className="w-12 h-12 rounded-full bg-brand-gray dark:bg-dark-border shrink-0 flex items-center justify-center border border-brand-border dark:border-dark-border">
                                                                                    <ShoppingCartIcon className="w-6 h-6 text-brand-inactive-text dark:text-dark-body" />
                                                                                </div>

                                                                                <div className="min-w-0 flex-1">
                                                                                    <div className="text-sm font-bold text-brand-dark dark:text-dark-heading truncate">
                                                                                        {order.displayId}
                                                                                    </div>
                                                                                    <div className="text-[11px] font-medium text-brand-inactive-text mt-0.5 tracking-wider uppercase truncate">
                                                                                        {order.customer_name || "Cliente"} • {order.orderDate ? formatDate(order.orderDate) : "-"}
                                                                                    </div>
                                                                                </div>

                                                                                <div className="flex shrink-0 flex-col items-end gap-1">
                                                                                    <div className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                                                                                        {formatCurrency(order.totalAmount || 0)}
                                                                                    </div>
                                                                                    <div className="flex items-center gap-1">
                                                                                        {hasReturnHistory && (
                                                                                            <Tooltip text="Possui histórico de trocas/devoluções">
                                                                                                <Badge variant="purple" icon={<ReturnIcon />} className="scale-90 whitespace-nowrap" />
                                                                                            </Tooltip>
                                                                                        )}
                                                                                        <Badge variant={searchPaymentMeta.variant} className="scale-90 whitespace-nowrap">
                                                                                            {searchPaymentMeta.label}
                                                                                        </Badge>
                                                                                        <Badge variant={searchDeliveryMeta.variant} icon={getOrderDeliveryBadgeIcon(order)} className="scale-90 whitespace-nowrap">
                                                                                            {searchDeliveryMeta.label}
                                                                                        </Badge>
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                        )
                                                                    })}
                                                                </motion.div>
                                                            )}
                                                        </div>
                                                    ) : null}

                                                    {selectedOrder && (
                                                        <div className="overflow-hidden rounded-2xl border border-brand-border dark:border-dark-border">
                                                            <div className="border-b border-brand-border bg-brand-gray p-6 dark:border-dark-border dark:bg-dark-border/50">
                                                                <div className="flex flex-wrap items-center justify-between gap-3">
                                                                    <div className="flex items-center gap-1">
                                                                        <span className="text-sm font-medium text-brand-inactive-text dark:text-dark-body">
                                                                            Pedido:
                                                                        </span>
                                                                        <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                                                                            {selectedOrder.displayId || selectedOrder.order_number}
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            </div>

                                                            <div className="bg-white dark:bg-dark-surface">
                                                                <div className="grid grid-cols-1 divide-y divide-brand-border dark:divide-dark-border md:grid-cols-4 md:divide-x md:divide-y-0">
                                                                    <div className="p-5">
                                                                        <p className="text-sm font-medium text-brand-inactive-text dark:text-dark-body mb-3">
                                                                            Data
                                                                        </p>
                                                                        <p className="text-2xl font-bold text-brand-dark dark:text-dark-heading">
                                                                            {selectedOrder.orderDate ? formatDate(selectedOrder.orderDate) : "-"}
                                                                        </p>
                                                                    </div>

                                                                    <div className="p-5">
                                                                        <p className="text-sm font-medium text-brand-inactive-text dark:text-dark-body mb-3">
                                                                            Pagamento
                                                                        </p>
                                                                        <Badge variant={paymentMeta.variant}>{paymentMeta.label}</Badge>
                                                                    </div>

                                                                    <div className="p-5">
                                                                        <p className="text-sm font-medium text-brand-inactive-text dark:text-dark-body mb-3">
                                                                            Entrega
                                                                        </p>
                                                                        <Badge variant={deliveryMeta.variant} icon={getOrderDeliveryBadgeIcon(selectedOrder)}>{deliveryMeta.label}</Badge>
                                                                    </div>

                                                                    <div className="p-5">
                                                                        <p className="text-sm font-medium text-brand-inactive-text dark:text-dark-body mb-3">
                                                                            Total
                                                                        </p>
                                                                        <p className="text-2xl font-bold text-brand-dark dark:text-dark-heading">
                                                                            {formatCurrency(selectedOrder.totalAmount || selectedOrder.total_amount || 0)}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </FormSection>

                                            {/* Return Item Checklist */}
                                            {selectedOrder && (
                                                <FormSection hasSeparator title={hasServices ? "Itens para Devolução" : "Produtos para Devolução"}>
                                                    {isViewOnly ? (
                                                        <div className="flex flex-col gap-6">
                                                            {returnItems.filter(item => item.checked).map((item) => {
                                                                const netVal = Number(item.netItemValue || 0);
                                                                const unitPrice = item.price > 0 ? item.price : (netVal > 0 && item.quantity > 0 ? netVal / item.quantity : 0);
                                                                const lineTotal = netVal > 0 ? netVal : (unitPrice * item.quantity);
                                                                return (
                                                                    <div key={item.id} className="flex items-start gap-4">
                                                                        <div className="w-16 h-16 overflow-hidden shrink-0 rounded-full border border-brand-border dark:border-dark-border">
                                                                            <img
                                                                                src={item.image || "/images/Placeholder.png"}
                                                                                className="w-full h-full object-cover rounded-full"
                                                                                alt={item.productName}
                                                                                onError={(e: any) => {
                                                                                    e.target.src = "/images/Placeholder.png"
                                                                                }}
                                                                            />
                                                                        </div>
                                                                        <div className="flex-1 min-w-0">
                                                                            <div className="flex justify-between items-start mb-1 gap-3">
                                                                                <h4 className="font-bold text-[14px] md:text-[15px] text-brand-dark dark:text-dark-heading truncate">{item.productName}</h4>
                                                                                <span className="font-bold text-[14px] md:text-[15px] text-brand-dark dark:text-dark-heading shrink-0">
                                                                                    {formatCurrency(lineTotal)}
                                                                                </span>
                                                                            </div>
                                                                            <div className="text-xs text-brand-inactive-text dark:text-dark-body uppercase mb-2">SKU: {item.sku || "Sem SKU"}</div>
                                                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-brand-inactive-text dark:text-dark-body">
                                                                                <span>
                                                                                    Qtd devolvida: <strong className="text-brand-dark dark:text-dark-heading">{item.quantity}</strong> de {item.maxQuantity} {formatUnit(item.unit)}
                                                                                </span>
                                                                                <span>•</span>
                                                                                <span>
                                                                                    Preço unitário: <strong className="text-brand-dark dark:text-dark-heading">{formatCurrency(unitPrice)}</strong>
                                                                                </span>
                                                                                <span>•</span>
                                                                                <span>
                                                                                    Motivo: <strong className="text-brand-dark dark:text-dark-heading">{getLegacyReasonLabel(item.reason)}</strong>
                                                                                </span>
                                                                                <span>•</span>
                                                                                <span>
                                                                                    Condição: <strong className="text-brand-dark dark:text-dark-heading">{getLegacyConditionLabel(item.condition, item.lineType === "service_booking")}</strong>
                                                                                </span>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-4">
                                                            {/* Desktop listrow-style table */}
                                                            <div className="hidden md:block w-full overflow-x-auto pb-4 custom-scrollbar">
                                                                <table className="w-full text-left border-separate border-spacing-0">
                                                                    <thead>
                                                                        <tr className="bg-brand-gray dark:bg-dark-border/50">
                                                                            <th className="py-3 pl-6 pr-2 text-[13px] font-medium text-gray-500 dark:text-dark-body rounded-l-lg w-12"></th>
                                                                            <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body">Item</th>
                                                                            <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body w-28">Preço</th>
                                                                            <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body text-center w-28">Comprado</th>
                                                                            <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body w-40 text-center">Motivo</th>
                                                                            <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body w-40 text-center">Condição</th>
                                                                            <th className="py-3 pl-4 pr-6 text-[13px] font-medium text-gray-500 dark:text-dark-body text-center w-36 rounded-r-lg">Qtd Devolver</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody>
                                                                        {returnItems.map((item, idx) => (
                                                                            <tr key={item.id} className="group hover:bg-brand-gray/10 transition-colors bg-white dark:bg-dark-background">
                                                                                <td className="py-4 pl-6 pr-2 border-b border-brand-border dark:border-dark-border align-middle">
                                                                                    <Checkbox
                                                                                        checked={item.checked}
                                                                                        disabled={isMarketplaceRequest || item.maxQuantity <= 0}
                                                                                        onChange={(checked: boolean) => {
                                                                                            setReturnItems(prev => {
                                                                                                const next = [...prev]
                                                                                                next[idx] = { ...next[idx], checked: !!checked }
                                                                                                return next
                                                                                            })
                                                                                        }}
                                                                                    />
                                                                                </td>
                                                                                <td className="py-4 px-4 border-b border-brand-border dark:border-dark-border align-middle">
                                                                                    <div className="flex items-center gap-3">
                                                                                        {item.image ? (
                                                                                            <div className="w-10 h-10 rounded-full bg-brand-gray dark:bg-dark-border shrink-0 flex items-center justify-center border border-brand-border dark:border-dark-border">
                                                                                                <img
                                                                                                    src={item.image}
                                                                                                    alt={item.productName}
                                                                                                    className="w-full h-full object-cover rounded-full"
                                                                                                />
                                                                                            </div>
                                                                                        ) : (
                                                                                            <div className="w-10 h-10 rounded-full bg-brand-gray dark:bg-dark-border shrink-0 flex items-center justify-center border border-brand-border dark:border-dark-border">
                                                                                                <AlertCircleIcon className="w-5 h-5 text-brand-inactive-text" />
                                                                                            </div>
                                                                                        )}
                                                                                        <div className="flex flex-col text-left min-w-0">
                                                                                            <span className="font-bold text-[13px] text-brand-dark dark:text-dark-heading truncate max-w-[200px]" title={item.productName}>
                                                                                                {item.productName}
                                                                                                {item.maxQuantity <= 0 && (
                                                                                                    <span className="ml-1.5 text-xs text-red-500 font-bold">(Já devolvido)</span>
                                                                                                )}
                                                                                            </span>
                                                                                            <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body truncate">
                                                                                                {item.sku ? `SKU: ${item.sku}` : "Sem SKU"}
                                                                                            </span>
                                                                                        </div>
                                                                                    </div>
                                                                                </td>
                                                                                <td className="py-4 px-4 border-b border-brand-border dark:border-dark-border align-middle">
                                                                                    <span className="text-sm font-medium text-brand-dark dark:text-dark-heading">
                                                                                        {formatCurrency(item.price)}
                                                                                    </span>
                                                                                </td>
                                                                                <td className="py-4 px-4 border-b border-brand-border dark:border-dark-border text-center align-middle">
                                                                                    <span className="text-sm font-semibold text-brand-inactive-text dark:text-dark-body">
                                                                                        {item.maxQuantity}
                                                                                    </span>
                                                                                </td>
                                                                                <td className="py-4 px-4 border-b border-brand-border dark:border-dark-border align-middle">
                                                                                    <FormDropdown
                                                                                        disabled={!item.checked || isMarketplaceRequest}
                                                                                        value={item.reason}
                                                                                        setValue={(val) => {
                                                                                            setReturnItems(prev => {
                                                                                                const next = [...prev]
                                                                                                next[idx] = { ...next[idx], reason: val as any }
                                                                                                return next
                                                                                            })
                                                                                        }}
                                                                                        options={(isCancellationRequest ? CANCELLATION_RETURN_REASON_OPTIONS : item.lineType === "service_booking" ? SERVICE_RETURN_REASON_OPTIONS : PRODUCT_RETURN_REASON_OPTIONS) as unknown as { value: string; label: string }[]}
                                                                                    />
                                                                                </td>
                                                                                <td className="py-4 px-4 border-b border-brand-border dark:border-dark-border align-middle">
                                                                                    <FormDropdown
                                                                                        disabled={!item.checked || isMarketplaceRequest}
                                                                                        value={item.condition}
                                                                                        setValue={(val) => {
                                                                                            setReturnItems(prev => {
                                                                                                const next = [...prev]
                                                                                                next[idx] = { ...next[idx], condition: val as any }
                                                                                                return next
                                                                                            })
                                                                                        }}
                                                                                        options={(item.lineType === "service_booking" ? SERVICE_RETURN_CONDITION_OPTIONS : PRODUCT_RETURN_CONDITION_OPTIONS) as unknown as { value: string; label: string }[]}
                                                                                    />
                                                                                </td>
                                                                                <td className="py-4 pl-4 pr-6 border-b border-brand-border dark:border-dark-border align-middle">
                                                                                    <div className="flex justify-center">
                                                                                        <QuantitySelector
                                                                                            value={item.quantity}
                                                                                            onChange={(val) => {
                                                                                                setReturnItems(prev => {
                                                                                                    const next = [...prev]
                                                                                                    next[idx] = { ...next[idx], quantity: val }
                                                                                                    return next
                                                                                                })
                                                                                            }}
                                                                                            min={1}
                                                                                            max={item.maxQuantity}
                                                                                            size="md"
                                                                                            disabled={!item.checked || isMarketplaceRequest}
                                                                                        />
                                                                                    </div>
                                                                                </td>
                                                                            </tr>
                                                                        ))}
                                                                    </tbody>
                                                                </table>
                                                            </div>

                                                            {/* Mobile/Tablet list view */}
                                                            <div className="md:hidden space-y-4">
                                                                {returnItems.map((item, idx) => (
                                                                    <div key={item.id} className="flex flex-col gap-4">
                                                                        <div className="flex items-center gap-3">
                                                                            <Checkbox
                                                                                checked={item.checked}
                                                                                disabled={isMarketplaceRequest || item.maxQuantity <= 0}
                                                                                onChange={(checked: boolean) => {
                                                                                    setReturnItems(prev => {
                                                                                        const next = [...prev]
                                                                                        next[idx] = { ...next[idx], checked: !!checked }
                                                                                        return next
                                                                                    })
                                                                                }}
                                                                            />
                                                                            {item.image ? (
                                                                                <div className="w-12 h-12 rounded-full bg-brand-gray dark:bg-dark-border shrink-0 flex items-center justify-center border border-brand-border dark:border-dark-border">
                                                                                    <img
                                                                                        src={item.image}
                                                                                        alt={item.productName}
                                                                                        className="w-full h-full object-cover rounded-full"
                                                                                    />
                                                                                </div>
                                                                            ) : (
                                                                                <div className="w-12 h-12 rounded-full bg-brand-gray dark:bg-dark-border shrink-0 flex items-center justify-center border border-brand-border dark:border-dark-border">
                                                                                    <AlertCircleIcon className="w-5 h-5 text-brand-inactive-text" />
                                                                                </div>
                                                                            )}
                                                                            <div className="flex-1 min-w-0">
                                                                                <p className="font-bold text-[14px] text-brand-dark dark:text-dark-heading truncate">
                                                                                    {item.productName}
                                                                                    {item.maxQuantity <= 0 && (
                                                                                        <span className="ml-1.5 text-xs text-red-500 font-bold">(Já devolvido)</span>
                                                                                    )}
                                                                                </p>
                                                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body truncate mt-0.5">
                                                                                    {item.sku ? `SKU: ${item.sku}` : "Sem SKU"}
                                                                                </p>
                                                                            </div>
                                                                        </div>

                                                                        {/* Price and Purchased qty metadata row */}
                                                                        <div className="grid grid-cols-2 gap-4 pl-7 text-xs border-t border-brand-border/30 dark:border-dark-border/30 pt-2">
                                                                            <div>
                                                                                <span className="text-brand-inactive-text dark:text-dark-body block font-medium">Preço</span>
                                                                                <span className="font-bold text-brand-dark dark:text-dark-heading">{formatCurrency(item.price)}</span>
                                                                            </div>
                                                                            <div>
                                                                                <span className="text-brand-inactive-text dark:text-dark-body block font-medium">Qtd. Comprada</span>
                                                                                <span className="font-bold text-brand-dark dark:text-dark-heading">{item.maxQuantity}</span>
                                                                            </div>
                                                                        </div>

                                                                        {/* Input elements only visible/interactive when checked */}
                                                                        {item.checked && (
                                                                            <div className="grid gap-4 pl-7 grid-cols-2">
                                                                                <FormDropdown
                                                                                    label="Motivo"
                                                                                    disabled={!item.checked || isMarketplaceRequest}
                                                                                    value={item.reason}
                                                                                    setValue={(val) => {
                                                                                        setReturnItems(prev => {
                                                                                            const next = [...prev]
                                                                                            next[idx] = { ...next[idx], reason: val as any }
                                                                                            return next
                                                                                        })
                                                                                    }}
                                                                                    options={(isCancellationRequest ? CANCELLATION_RETURN_REASON_OPTIONS : item.lineType === "service_booking" ? SERVICE_RETURN_REASON_OPTIONS : PRODUCT_RETURN_REASON_OPTIONS) as unknown as { value: string; label: string }[]}
                                                                                />
                                                                                <FormDropdown
                                                                                    label="Condição"
                                                                                    disabled={!item.checked || isMarketplaceRequest}
                                                                                    value={item.condition}
                                                                                    setValue={(val) => {
                                                                                        setReturnItems(prev => {
                                                                                            const next = [...prev]
                                                                                            next[idx] = { ...next[idx], condition: val as any }
                                                                                            return next
                                                                                        })
                                                                                    }}
                                                                                    options={(item.lineType === "service_booking" ? SERVICE_RETURN_CONDITION_OPTIONS : PRODUCT_RETURN_CONDITION_OPTIONS) as unknown as { value: string; label: string }[]}
                                                                                />
                                                                                <div className="flex flex-col">
                                                                                    <span className="text-sm font-medium text-brand-dark dark:text-dark-heading mb-1.5">Qtd Devolver</span>
                                                                                    <QuantitySelector
                                                                                        value={item.quantity}
                                                                                        onChange={(val) => {
                                                                                            setReturnItems(prev => {
                                                                                                const next = [...prev]
                                                                                                next[idx] = { ...next[idx], quantity: val }
                                                                                                return next
                                                                                            })
                                                                                        }}
                                                                                        min={1}
                                                                                        max={item.maxQuantity}
                                                                                        size="md"
                                                                                        disabled={!item.checked || isMarketplaceRequest}
                                                                                    />
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                        {idx < returnItems.length - 1 && <Separator className="opacity-50 my-2" />}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                </FormSection>
                                            )}
                                            {/* Replacement Products (View Only for Exchange) */}
                                            {isViewOnly && resolutionType === "exchange" && replacementItems.length > 0 && (
                                                <FormSection
                                                    hasSeparator
                                                    title={
                                                        rawReturnRequestData?.exchangeOrderNumber
                                                            ? `Produtos Substitutos (Pedido ${rawReturnRequestData.exchangeOrderNumber})`
                                                            : "Produtos Substitutos"
                                                    }
                                                >
                                                    <div className="flex flex-col gap-6">
                                                        {replacementItems.map((item, idx) => {
                                                            const unitPrice = Number(item.product.price || 0)
                                                            const lineTotal = unitPrice * Number(item.quantity || 1)
                                                            const imgUrl = item.product.image ? getR2ImageUrl(item.product.image, "thumb") : ""
                                                            return (
                                                                <div key={`${item.product.id}-${idx}`} className="flex items-start gap-4">
                                                                    <div className="w-16 h-16 overflow-hidden shrink-0 rounded-full border border-brand-border dark:border-dark-border">
                                                                        <img
                                                                            src={imgUrl || "/images/Placeholder.png"}
                                                                            className="w-full h-full object-cover rounded-full"
                                                                            alt={item.product.name || "Produto substituto"}
                                                                            onError={(e: any) => {
                                                                                e.target.src = "/images/Placeholder.png"
                                                                            }}
                                                                        />
                                                                    </div>
                                                                    <div className="flex-1 min-w-0">
                                                                        <div className="flex justify-between items-start mb-1 gap-3">
                                                                            <h4 className="font-bold text-[14px] md:text-[15px] text-brand-dark dark:text-dark-heading truncate">
                                                                                {item.product.name || "Produto substituto"}
                                                                            </h4>
                                                                            <span className="font-bold text-[14px] md:text-[15px] text-brand-dark dark:text-dark-heading shrink-0">
                                                                                {formatCurrency(lineTotal)}
                                                                            </span>
                                                                        </div>
                                                                        <div className="text-xs text-brand-inactive-text dark:text-dark-body uppercase mb-2">
                                                                            SKU: {item.product.sku || "Sem SKU"}
                                                                        </div>
                                                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-brand-inactive-text dark:text-dark-body">
                                                                            <span>
                                                                                Quantidade: <strong className="text-brand-dark dark:text-dark-heading">{item.quantity}</strong> un.
                                                                            </span>
                                                                            <span>•</span>
                                                                            <span>
                                                                                Preço unitário: <strong className="text-brand-dark dark:text-dark-heading">{formatCurrency(unitPrice)}</strong>
                                                                            </span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            )
                                                        })}
                                                    </div>
                                                </FormSection>
                                            )}

                                            {/* Refund/Exchange status details */}
                                            {(returnRequest || selectedOrder) && (
                                                <FormSection hasSeparator title="Resolução da devolução">
                                                    {isViewOnly ? (
                                                        <div className="space-y-1">
                                                            <PaymentRow
                                                                label="Status da solicitação"
                                                                value={
                                                                    <Badge variant={getReturnStatusMeta(returnStatus).variant}>
                                                                        {getReturnStatusMeta(returnStatus).label}
                                                                    </Badge>
                                                                }
                                                            />
                                                            <PaymentRow label="Data" value={formatDateTime(returnDate)} />
                                                            <PaymentRow
                                                                label="Tipo de resolução"
                                                                value={
                                                                    resolutionType === "refund" ? "Reembolso" :
                                                                        resolutionType === "store_credit" ? "Vale-compra" :
                                                                            resolutionType === "exchange" ? "Troca" :
                                                                                resolutionType === "rejected" ? "Recusada" : "Sem resolução"
                                                                }
                                                            />

                                                            {resolutionType === "refund" && (
                                                                <>
                                                                    <PaymentRow
                                                                        label="Tipo de reembolso"
                                                                        value={
                                                                            refundType === "full" ? "Integral" :
                                                                                refundType === "partial" ? "Parcial" : "Sem reembolso"
                                                                        }
                                                                    />
                                                                    <PaymentRow label="Valor do reembolso" value={formatCurrency(refundValue)} />
                                                                    {refundPaymentMethod && (
                                                                        <PaymentRow label="Método de reembolso" value={mapPaymentMethodToPt(refundPaymentMethod)} />
                                                                    )}
                                                                    {failedOrPendingRefund && (
                                                                        <div className="mt-4 p-4 bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-900/30 rounded-xl space-y-3">
                                                                            <div className="flex items-start gap-2.5">
                                                                                <AlertCircleIcon className="w-5 h-5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
                                                                                <div className="text-xs text-left text-orange-900 dark:text-orange-200">
                                                                                    <p className="font-bold mb-1">Reembolso via Mercado Pago Pendente/Com Falha</p>
                                                                                    <p>Este reembolso ainda não foi efetivado no Mercado Pago. Clique abaixo para executar o estorno real com verificação por e-mail e senha.</p>
                                                                                    {failedOrPendingRefund.error_message && (
                                                                                        <p className="mt-1 font-mono text-[10px] bg-white/50 dark:bg-black/20 p-1.5 rounded">
                                                                                            Erro: {failedOrPendingRefund.error_message}
                                                                                        </p>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                            <Button
                                                                                size="sm"
                                                                                variant="outline"
                                                                                className="text-orange-700 hover:text-orange-800 dark:text-orange-300 border-orange-300 dark:border-orange-900 w-full md:w-auto"
                                                                                onClick={handleRetryRefund}
                                                                                isLoading={isRetryingRefund}
                                                                                type="button"
                                                                            >
                                                                                Executar reembolso via Mercado Pago
                                                                            </Button>
                                                                        </div>
                                                                    )}
                                                                </>
                                                            )}

                                                            {resolutionType === "store_credit" && (
                                                                <>
                                                                    <PaymentRow
                                                                        label="Tipo de crédito"
                                                                        value={
                                                                            creditType === "full" ? "Integral" : "Parcial"
                                                                        }
                                                                    />
                                                                    <PaymentRow label="Valor do vale-compra" value={formatCurrency(creditValue)} />
                                                                </>
                                                            )}

                                                            {resolutionType === "exchange" && (
                                                                <>
                                                                    {rawReturnRequestData?.exchangeOrderNumber && (
                                                                        <PaymentRow
                                                                            label="Pedido de troca"
                                                                            value={rawReturnRequestData.exchangeOrderNumber}
                                                                        />
                                                                    )}
                                                                    <PaymentRow
                                                                        label="Entrega do pedido de troca"
                                                                        value={getFulfillmentModeLabel(
                                                                            rawReturnRequestData?.exchangeOrderDeliveryType || exchangeDeliveryType
                                                                        )}
                                                                    />
                                                                    <PaymentRow
                                                                        label="Status do envio da troca"
                                                                        value={(() => {
                                                                            const effectiveType = rawReturnRequestData?.exchangeOrderDeliveryType || exchangeDeliveryType
                                                                            const effectiveStatus = rawReturnRequestData?.exchangeOrderDeliveryStatus || exchangeDeliveryStatus
                                                                            const meta = getDeliveryStatusMeta(effectiveStatus)
                                                                            return (
                                                                                <Badge variant={meta.variant}>
                                                                                    {getDeliveryStatusLabelForType(effectiveStatus, effectiveType)}
                                                                                </Badge>
                                                                            )
                                                                        })()}
                                                                    />
                                                                    <PaymentRow label="Total dos substitutos" value={formatCurrency(replacementTotal)} />
                                                                    <PaymentRow label="Crédito disponível" value={formatCurrency(calculatedRefundValue)} />
                                                                    {exchangeDifference > 0.009 ? (
                                                                        <PaymentRow label="Diferença a cobrar" value={formatCurrency(exchangeDifference)} />
                                                                    ) : exchangeSurplus > 0.009 ? (
                                                                        <>
                                                                            <PaymentRow label="Saldo restante" value={formatCurrency(exchangeSurplus)} />
                                                                            <PaymentRow
                                                                                label="Destino do saldo"
                                                                                value={
                                                                                    exchangeBalanceResolution === "store_credit" ? "Gerar vale-compra" : "Gerar reembolso"
                                                                                }
                                                                            />
                                                                        </>
                                                                    ) : null}
                                                                </>
                                                            )}

                                                            <div className="pt-4 border-t border-brand-border dark:border-dark-border mt-3 flex justify-between items-center">
                                                                <span className="font-bold text-lg text-brand-dark dark:text-dark-heading">Total da Resolução</span>
                                                                <span className="font-bold text-2xl tracking-tight text-brand-dark dark:text-dark-heading">
                                                                    {formatCurrency(
                                                                        resolutionType === "refund" ? refundValue :
                                                                            resolutionType === "store_credit" ? creditValue :
                                                                                resolutionType === "exchange" ? calculatedRefundValue :
                                                                                    calculatedRefundValue
                                                                    )}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                                            <DatePicker
                                                                label="Data"
                                                                disabled={isViewOnly}
                                                                value={returnDate}
                                                                onChange={(d) => d && setReturnDate(d)}
                                                            />

                                                            <FormDropdown
                                                                label="Status da solicitação"
                                                                disabled={isViewOnly}
                                                                value={returnStatus}
                                                                setValue={(val) => setReturnStatus(val as ReturnRequest["status"])}
                                                                options={adminContext ? [
                                                                    { value: "PENDING_REVIEW", label: "Pendente" },
                                                                    { value: "UNDER_ANALYSIS", label: "Em análise" },
                                                                    { value: "WAITING_CUSTOMER", label: "Aguardando cliente" },
                                                                    { value: "WAITING_ITEM_RETURN", label: "Aguardando devolução do item" },
                                                                    { value: "APPROVED", label: "Aprovada" },
                                                                    { value: "PROCESSING", label: "Em processamento" },
                                                                    { value: "RESOLVED", label: "Concluída" },
                                                                    { value: "REJECTED", label: "Recusada" },
                                                                    { value: "EXPIRED", label: "Expirada" },
                                                                    { value: "ESCALATED", label: "Escalada para moderação" },
                                                                ] : [
                                                                    { value: "PENDING_REVIEW", label: "Pendente" },
                                                                    { value: "UNDER_ANALYSIS", label: "Em análise" },
                                                                    { value: "WAITING_CUSTOMER", label: "Aguardando cliente" },
                                                                    { value: "APPROVED", label: "Aprovada" },
                                                                    { value: "REJECTED", label: "Recusada" },
                                                                ]}
                                                            />

                                                            <FormDropdown
                                                                label="Tipo de resolução"
                                                                disabled={isViewOnly || (isMarketplaceRequest && !adminContext)}
                                                                value={resolutionType}
                                                                setValue={(val) => setResolutionType(val as any)}
                                                                options={[
                                                                    { value: "refund", label: "Reembolso" },
                                                                    { value: "store_credit", label: "Vale-compra" },
                                                                    { value: "exchange", label: "Troca" },
                                                                    { value: "none", label: "Sem resolução" },
                                                                ]}
                                                            />

                                                            {resolutionType === "refund" && (
                                                                <>
                                                                    <FormDropdown
                                                                        label="Tipo de reembolso"
                                                                        disabled={isViewOnly}
                                                                        value={refundType || "partial"}
                                                                        setValue={(val) => setRefundType(val as ReturnRequest["refundType"])}
                                                                        options={[
                                                                            { value: "full", label: "Integral" },
                                                                            { value: "partial", label: "Parcial" },
                                                                            { value: "none", label: "Sem reembolso" }
                                                                        ]}
                                                                    />
                                                                    <MoneyInput
                                                                        label="Valor do reembolso"
                                                                        disabled={refundType === "full" || refundType === "none" || isViewOnly}
                                                                        value={refundValue}
                                                                        onChange={(val) => {
                                                                            const orderPaid = Number(rawReturnRequestData?.orderPaidAmount || returnRequest?.orderPaidAmount || selectedOrder?.totalAmount || 0)
                                                                            const maxAllowed = isCancellationRequest && orderPaid > 0 ? orderPaid : calculatedRefundValue
                                                                            setRefundValue(Math.min(Number(val || 0), maxAllowed))
                                                                        }}
                                                                    />
                                                                    <Combobox
                                                                        label="Método de reembolso"
                                                                        disabled={isViewOnly || isMercadoPagoOrder}
                                                                        value={normalizeRefundMethod(refundPaymentMethod)}
                                                                        onChange={(val) => setRefundPaymentMethod(normalizeRefundMethod(val))}
                                                                        options={refundMethodOptions}
                                                                        placeholder="Selecione o método"
                                                                    />
                                                                    {hasFinancialModule && financeAccounts.length > 0 && refundPaymentMethod !== "Mercado Pago" && (
                                                                        <Combobox
                                                                            label="Conta de origem"
                                                                            disabled={isViewOnly}
                                                                            value={financeAccountId}
                                                                            onChange={(val) => setFinanceAccountId(val)}
                                                                            options={accountOptions}
                                                                            placeholder="Selecione a conta"
                                                                        />
                                                                    )}
                                                                </>
                                                            )}

                                                            {resolutionType === "store_credit" && (
                                                                <>
                                                                    <FormDropdown
                                                                        label="Tipo do vale-compra"
                                                                        disabled={isViewOnly}
                                                                        value={creditType}
                                                                        setValue={(val) => setCreditType(val as "full" | "partial")}
                                                                        options={[
                                                                            { value: "full", label: "Integral" },
                                                                            { value: "partial", label: "Parcial" }
                                                                        ]}
                                                                    />
                                                                    <MoneyInput
                                                                        label="Valor do vale-compra"
                                                                        disabled={creditType === "full" || isViewOnly}
                                                                        value={creditValue}
                                                                        onChange={(val) => setCreditValue(Math.min(Number(val || 0), calculatedRefundValue))}
                                                                    />
                                                                </>
                                                            )}

                                                            {resolutionType === "exchange" && (
                                                                <>
                                                                    <FormDropdown
                                                                        label="Entrega do pedido de troca"
                                                                        disabled={isViewOnly}
                                                                        value={exchangeDeliveryType}
                                                                        setValue={(val) => {
                                                                            const nextType = val === "pickup" ? "pickup" : "delivery"
                                                                            setExchangeDeliveryType(nextType)
                                                                            if (nextType === "pickup" && exchangeDeliveryStatus === "sent") {
                                                                                setExchangeDeliveryStatus("pickup_available")
                                                                            } else if (nextType === "delivery" && exchangeDeliveryStatus === "pickup_available") {
                                                                                setExchangeDeliveryStatus("sent")
                                                                            }
                                                                        }}
                                                                        options={[
                                                                            { value: "delivery", label: "Entrega" },
                                                                            { value: "pickup", label: "Retirada na loja" },
                                                                        ]}
                                                                    />

                                                                    <FormDropdown
                                                                        label="Status do envio da troca"
                                                                        disabled={isViewOnly}
                                                                        value={exchangeDeliveryStatus}
                                                                        setValue={(val) => setExchangeDeliveryStatus(val as any)}
                                                                        options={exchangeDeliveryStatusOptions}
                                                                    />

                                                                    <div ref={replacementSearchRef} className="relative md:col-span-2">
                                                                        <Input
                                                                            label="Produtos de reposição"
                                                                            disabled={isViewOnly}
                                                                            value={productBucket.searchQuery}
                                                                            onChange={(event) => {
                                                                                productBucket.setSearchQuery(event.target.value)
                                                                                setIsReplacementSearchOpen(true)
                                                                            }}
                                                                            onFocus={() => {
                                                                                setIsReplacementSearchOpen(true)
                                                                                void productBucket.loadBucket()
                                                                            }}
                                                                            placeholder="Buscar itens para adicionar..."
                                                                            prefix={<SearchIcon size={18} className="text-brand-inactive-text" />}
                                                                            variant="full-rounded"
                                                                        />

                                                                        <AnimatePresence>
                                                                            {isReplacementSearchOpen && productBucket.searchQuery && (
                                                                                <motion.div
                                                                                    initial={{ opacity: 0, y: 5 }}
                                                                                    animate={{ opacity: 1, y: 0 }}
                                                                                    exit={{ opacity: 0, y: 5 }}
                                                                                    className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-xl shadow-xl z-[9999] max-h-72 overflow-y-auto custom-scrollbar"
                                                                                    onScroll={(e) => {
                                                                                        const target = e.currentTarget
                                                                                        if (target.scrollHeight - target.scrollTop - target.clientHeight < 20) {
                                                                                            productBucket.loadMore()
                                                                                        }
                                                                                    }}
                                                                                >
                                                                                    {productBucket.isLoading ? (
                                                                                        <ThreeDotsLoader />
                                                                                    ) : productBucket.filteredResults.length > 0 ? (
                                                                                        productBucket.filteredResults.map((product) => (
                                                                                            <ProductSearchResultItem
                                                                                                key={product.id}
                                                                                                item={product}
                                                                                                promotions={promotions}
                                                                                                onClick={() => handleSelectReplacementProduct(product)}
                                                                                            />
                                                                                        ))
                                                                                    ) : (
                                                                                        <div className="p-4 text-center text-sm text-brand-inactive-text">Nenhum produto encontrado.</div>
                                                                                    )}
                                                                                </motion.div>
                                                                            )}
                                                                        </AnimatePresence>
                                                                    </div>

                                                                    {replacementItems.length > 0 && (
                                                                        <>
                                                                            {/* Items List - Desktop Table */}
                                                                            <div className="hidden md:block md:col-span-2 w-full overflow-x-auto pb-4 custom-scrollbar">
                                                                                <table className="w-full text-left border-separate border-spacing-0">
                                                                                    <thead>
                                                                                        <tr className="bg-brand-gray dark:bg-dark-border/50">
                                                                                            <th className="py-3 pl-6 pr-4 text-[13px] font-medium text-gray-500 dark:text-dark-body rounded-l-lg">Produto</th>
                                                                                            <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body w-28">Preço</th>
                                                                                            <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body text-center w-36">Qtd.</th>
                                                                                            <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body text-right w-28">Total</th>
                                                                                            <th className="py-3 px-4 text-[13px] font-medium text-gray-500 dark:text-dark-body text-center w-24 rounded-r-lg">Ações</th>
                                                                                        </tr>
                                                                                    </thead>
                                                                                    <tbody>
                                                                                        {replacementItems.map((item, index) => {
                                                                                            const itemStock = getReplacementStock(item.product)
                                                                                            const unitPrice = Number(item.product.price || 0)
                                                                                            const lineTotal = unitPrice * Number(item.quantity || 1)
                                                                                            return (
                                                                                                <tr key={`${item.product.id}-${item.variantId || index}`} className="group hover:bg-brand-gray/20 dark:hover:bg-dark-border/10 transition-colors">
                                                                                                    <td className="py-4 pl-6 pr-4 border-b border-brand-border dark:border-dark-border">
                                                                                                        <div className="flex items-center gap-3">
                                                                                                            <div className="w-10 h-10 rounded-full bg-brand-gray dark:bg-dark-border shrink-0 flex items-center justify-center border border-brand-border dark:border-dark-border">
                                                                                                                <img src={getR2ImageUrl(item.product.image, "thumbnail") || "/images/Placeholder.png"} className={`w-full h-full rounded-full ${!item.product.image ? 'object-contain' : 'object-cover'}`} alt="" />
                                                                                                            </div>
                                                                                                            <div className="flex flex-col text-left flex-1 min-w-0">
                                                                                                                <span className="font-bold text-[13px] text-brand-dark dark:text-dark-heading mb-0.5 truncate max-w-[250px]">
                                                                                                                    {item.product.name}
                                                                                                                </span>
                                                                                                                <div className="flex items-center gap-2">
                                                                                                                    <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body truncate">{item.product.sku || "Sem SKU"}</span>
                                                                                                                    <span className="w-1 h-1 rounded-full bg-brand-inactive-text opacity-40"></span>
                                                                                                                    <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body">Estoque: <strong className="text-brand-dark dark:text-dark-heading font-bold">{itemStock}</strong></span>
                                                                                                                </div>
                                                                                                            </div>
                                                                                                        </div>
                                                                                                    </td>
                                                                                                    <td className="py-4 px-4 border-b border-brand-border dark:border-dark-border align-middle">
                                                                                                        <span className="text-sm font-medium text-brand-dark dark:text-dark-heading">
                                                                                                            {formatCurrency(unitPrice)}
                                                                                                        </span>
                                                                                                    </td>
                                                                                                    <td className="py-4 px-4 border-b border-brand-border dark:border-dark-border">
                                                                                                        <div className="flex justify-center">
                                                                                                            <QuantitySelector
                                                                                                                value={item.quantity}
                                                                                                                onChange={(val) => updateReplacementQty(index, val)}
                                                                                                                min={1}
                                                                                                                max={getReplacementMaxQty(item.product)}
                                                                                                                size="md"
                                                                                                                disabled={isViewOnly}
                                                                                                            />
                                                                                                        </div>
                                                                                                    </td>
                                                                                                    <td className="py-4 px-4 border-b border-brand-border dark:border-dark-border text-right align-middle">
                                                                                                        <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                                                                                                            {formatCurrency(lineTotal)}
                                                                                                        </span>
                                                                                                    </td>
                                                                                                    <td className="py-4 px-4 border-b border-brand-border dark:border-dark-border">
                                                                                                        <div className="flex justify-center">
                                                                                                            <button
                                                                                                                type="button"
                                                                                                                onClick={() => removeReplacementProduct(index)}
                                                                                                                disabled={isViewOnly}
                                                                                                                className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-red-50 dark:hover:bg-red-900/10 text-brand-red transition-colors disabled:opacity-40"
                                                                                                                title="Remover item"
                                                                                                            >
                                                                                                                <TrashIcon size={18} />
                                                                                                            </button>
                                                                                                        </div>
                                                                                                    </td>
                                                                                                </tr>
                                                                                            )
                                                                                        })}
                                                                                    </tbody>
                                                                                </table>
                                                                            </div>

                                                                            {/* Items List - Mobile */}
                                                                            <div className="block md:hidden md:col-span-2 space-y-2">
                                                                                {replacementItems.map((item, index) => {
                                                                                    const itemStock = getReplacementStock(item.product)
                                                                                    const unitPrice = Number(item.product.price || 0)
                                                                                    const lineTotal = unitPrice * Number(item.quantity || 1)
                                                                                    return (
                                                                                        <div key={`${item.product.id}-${item.variantId || index}`} className="flex items-center gap-4 py-4 border-b border-brand-border dark:border-dark-border last:border-0">
                                                                                            <div className="w-12 h-12 rounded-full bg-brand-gray dark:bg-dark-border shrink-0 overflow-hidden flex items-center justify-center">
                                                                                                <img src={getR2ImageUrl(item.product.image, "thumbnail") || "/images/Placeholder.png"} className={`w-full h-full ${!item.product.image ? 'object-contain' : 'object-cover'}`} alt="" />
                                                                                            </div>
                                                                                            <div className="flex-1 min-w-0">
                                                                                                <div className="flex justify-between items-start mb-0.5">
                                                                                                    <h4 className="font-bold text-[13px] text-brand-dark dark:text-dark-heading truncate pr-2">
                                                                                                        {item.product.name}
                                                                                                    </h4>
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={() => removeReplacementProduct(index)}
                                                                                                        disabled={isViewOnly}
                                                                                                        className="w-8 h-8 flex items-center justify-center text-brand-red hover:bg-red-50 dark:hover:bg-red-900/10 rounded-full transition-colors shrink-0 disabled:opacity-40"
                                                                                                    >
                                                                                                        <TrashIcon size={14} />
                                                                                                    </button>
                                                                                                </div>
                                                                                                <p className="text-[11px] font-medium text-brand-inactive-text truncate mb-1">
                                                                                                    {item.product.sku || "Sem SKU"} • Estoque: {itemStock}
                                                                                                </p>
                                                                                                <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                                                                                                    <span className="text-brand-inactive-text dark:text-dark-body">
                                                                                                        Unit.: <strong className="text-brand-dark dark:text-dark-heading">{formatCurrency(unitPrice)}</strong>
                                                                                                    </span>
                                                                                                    <span className="font-bold text-brand-dark dark:text-dark-heading">
                                                                                                        {formatCurrency(lineTotal)}
                                                                                                    </span>
                                                                                                </div>
                                                                                                <QuantitySelector
                                                                                                    value={item.quantity}
                                                                                                    onChange={(val) => updateReplacementQty(index, val)}
                                                                                                    min={1}
                                                                                                    max={getReplacementMaxQty(item.product)}
                                                                                                    size="md"
                                                                                                    disabled={isViewOnly}
                                                                                                />
                                                                                            </div>
                                                                                        </div>
                                                                                    )
                                                                                })}
                                                                            </div>
                                                                        </>
                                                                    )}

                                                                    <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                                                                        <div className="rounded-xl border border-brand-border dark:border-dark-border p-4">
                                                                            <p className="text-brand-inactive-text dark:text-dark-body">Total dos substitutos</p>
                                                                            <p className="font-bold text-brand-dark dark:text-dark-heading">{formatCurrency(replacementTotal)}</p>
                                                                        </div>
                                                                        <div className="rounded-xl border border-brand-border dark:border-dark-border p-4">
                                                                            <p className="text-brand-inactive-text dark:text-dark-body">Crédito disponível</p>
                                                                            <p className="font-bold text-brand-dark dark:text-dark-heading">{formatCurrency(calculatedRefundValue)}</p>
                                                                        </div>
                                                                        <div className="rounded-xl border border-brand-border dark:border-dark-border p-4">
                                                                            <p className="text-brand-inactive-text dark:text-dark-body">{exchangeDifference > 0 ? "Diferença a cobrar" : "Saldo restante"}</p>
                                                                            <p className="font-bold text-brand-dark dark:text-dark-heading">{formatCurrency(exchangeDifference > 0 ? exchangeDifference : exchangeSurplus)}</p>
                                                                        </div>
                                                                    </div>
                                                                    {exchangeSurplus > 0 && (
                                                                        <>
                                                                            <FormDropdown
                                                                                label="Destino do saldo"
                                                                                disabled={isViewOnly}
                                                                                value={exchangeBalanceResolution}
                                                                                setValue={(val) => setExchangeBalanceResolution(val as "store_credit" | "refund")}
                                                                                options={[
                                                                                    { value: "store_credit", label: "Gerar vale-compra" },
                                                                                    { value: "refund", label: "Gerar reembolso" }
                                                                                ]}
                                                                            />
                                                                            {exchangeBalanceResolution === "refund" && (
                                                                                <>
                                                                                    <FormDropdown
                                                                                        label="Tipo de reembolso"
                                                                                        disabled={true}
                                                                                        value="full"
                                                                                        setValue={() => { }}
                                                                                        options={[
                                                                                            { value: "full", label: "Integral (Saldo restante)" },
                                                                                            { value: "partial", label: "Parcial" }
                                                                                        ]}
                                                                                    />
                                                                                    <MoneyInput
                                                                                        label="Valor do reembolso"
                                                                                        disabled={true}
                                                                                        value={exchangeSurplus}
                                                                                        onChange={() => { }}
                                                                                    />
                                                                                    <Combobox
                                                                                        label="Método de reembolso"
                                                                                        disabled={isViewOnly || isMercadoPagoOrder}
                                                                                        value={normalizeRefundMethod(refundPaymentMethod)}
                                                                                        onChange={(val) => setRefundPaymentMethod(normalizeRefundMethod(val))}
                                                                                        options={refundMethodOptions}
                                                                                        placeholder="Selecione o método"
                                                                                    />
                                                                                    {hasFinancialModule && financeAccounts.length > 0 && refundPaymentMethod !== "Mercado Pago" && (
                                                                                        <Combobox
                                                                                            label="Conta de origem"
                                                                                            disabled={isViewOnly}
                                                                                            value={financeAccountId}
                                                                                            onChange={(val) => setFinanceAccountId(val)}
                                                                                            options={accountOptions}
                                                                                            placeholder="Selecione a conta"
                                                                                        />
                                                                                    )}
                                                                                </>
                                                                            )}
                                                                        </>
                                                                    )}
                                                                </>
                                                            )}

                                                            {isConsumidorFinal && (resolutionType === "store_credit" || (resolutionType === "exchange" && exchangeSurplus > 0 && exchangeBalanceResolution === "store_credit")) && (
                                                                <div className="md:col-span-2">
                                                                    <InfoCard
                                                                        title="Cliente não cadastrado"
                                                                        message="Este pedido está vinculado a um 'Consumidor Final'. Para gerar vale-compra (crédito), é necessário vincular um cliente registrado no sistema."
                                                                        color="orange"
                                                                        bottomElement={
                                                                            <Button
                                                                                variant="link"
                                                                                onClick={() => setIsCustomerSheetOpen(true)}
                                                                                type="button"
                                                                            >
                                                                                Vincular Cliente
                                                                            </Button>
                                                                        }
                                                                    />
                                                                </div>
                                                            )}

                                                            <div className="md:col-span-2 rounded-xl border border-brand-border dark:border-dark-border p-4 text-sm text-brand-inactive-text dark:text-dark-body">
                                                                Valor pago proporcional selecionado: <strong className="text-brand-dark dark:text-dark-heading">{formatCurrency(calculatedRefundValue)}</strong>
                                                            </div>
                                                        </div>
                                                    )}
                                                </FormSection>
                                            )}
                                        </FadeIn>
                                    </TabsContent>

                                    {!hasOnlyServices && (
                                        <TabsContent value="delivery" className="mt-0">
                                            <FadeIn key="delivery" className="space-y-8">
                                                {(returnRequest || selectedOrder) ? (
                                                    <FormSection title="Logística reversa (devolução do item)">
                                                        {!canEditReverseLogistics ? (
                                                            <div className="space-y-1">
                                                                <PaymentRow
                                                                    label="Como o item será devolvido"
                                                                    value={getReverseLogisticsMethodLabel(reverseLogisticsMethod)}
                                                                />
                                                                {reverseLogisticsMethod !== "not_required" && (
                                                                    <>
                                                                        <PaymentRow
                                                                            label="Status da devolução física"
                                                                            value={getReverseLogisticsStatusLabel(reverseLogisticsStatus)}
                                                                        />
                                                                        {(reverseLogisticsMethod === "carrier_label" || reverseLogisticsMethod === "customer_shipping" || reverseLogisticsMethod === "own_pickup") && (
                                                                            <PaymentRow
                                                                                label="Quem paga o frete"
                                                                                value={getShippingPayerLabel(returnFreightPayer)}
                                                                            />
                                                                        )}
                                                                        {reverseLogisticsTrackingCode && (
                                                                            <PaymentRow
                                                                                label="Código de rastreio / referência"
                                                                                value={reverseLogisticsTrackingCode}
                                                                            />
                                                                        )}
                                                                        {returnShipping && returnShipping.status !== "cancelled" && (
                                                                            <PaymentRow
                                                                                label="Etiqueta SuperFrete"
                                                                                value={
                                                                                    <div className="flex items-center justify-end gap-2">
                                                                                        <span>{returnShipping.tracking_number || SUPERFRETE_LABEL_STATUS[returnShipping.status] || returnShipping.status}</span>
                                                                                        <Button
                                                                                            type="button"
                                                                                            variant="outline"
                                                                                            size="sm"
                                                                                            onClick={handleOpenReturnShipping}
                                                                                        >
                                                                                            Ver etiqueta
                                                                                        </Button>
                                                                                    </div>
                                                                                }
                                                                            />
                                                                        )}
                                                                    </>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            <div className="space-y-5">
                                                                {isViewOnly && canEditReverseLogistics && (
                                                                    <InfoCard
                                                                        color="blue"
                                                                        title="Atualização de logística reversa"
                                                                        message="A solicitação já foi aprovada, mas você ainda pode atualizar a forma de devolução, código de rastreio e status físico. O retorno ao estoque é controlado na aba Estoque, com confirmação de chegada item a item."
                                                                    />
                                                                )}
                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                                                    <FormDropdown
                                                                        label="Como o item será devolvido"
                                                                        disabled={!canEditReverseLogistics}
                                                                        value={reverseLogisticsMethod}
                                                                        setValue={(val) => {
                                                                            const nextMethod = val as ReverseLogisticsMethod
                                                                            setReverseLogisticsMethod(nextMethod)
                                                                            if (nextMethod === "not_required") {
                                                                                setReverseLogisticsStatus("not_required")
                                                                            } else if (reverseLogisticsStatus === "not_required") {
                                                                                setReverseLogisticsStatus("pending")
                                                                            }
                                                                        }}
                                                                        options={[
                                                                            { value: "not_required", label: "Não precisa devolver" },
                                                                            { value: "in_person", label: "Devolução presencial na loja" },
                                                                            { value: "own_pickup", label: "Coleta própria / motoboy" },
                                                                            { value: "carrier_label", label: "Transportadora / Correios (Etiqueta)" },
                                                                        ]}
                                                                    />

                                                                    {reverseLogisticsMethod !== "not_required" && (
                                                                        <FormDropdown
                                                                            label="Status da devolução física"
                                                                            disabled={!canEditReverseLogistics}
                                                                            value={reverseLogisticsStatus === "not_required" ? "pending" : reverseLogisticsStatus}
                                                                            setValue={handleReverseLogisticsStatusSelect}
                                                                            options={[
                                                                                { value: "pending", label: "Aguardando devolução" },
                                                                                { value: "scheduled", label: "Coleta / entrega agendada" },
                                                                                { value: "in_transit", label: "Em trânsito" },
                                                                                { value: "received", label: "Recebido na loja" },
                                                                            ]}
                                                                        />
                                                                    )}

                                                                    {(reverseLogisticsMethod === "carrier_label" || reverseLogisticsMethod === "customer_shipping" || reverseLogisticsMethod === "own_pickup") && (
                                                                        <FormDropdown
                                                                            label="Quem paga o frete da devolução"
                                                                            disabled={!canEditReverseLogistics}
                                                                            value={returnFreightPayer}
                                                                            setValue={(val) => setReturnFreightPayer(val as ReturnShippingPayer)}
                                                                            options={[
                                                                                { value: "seller", label: getShippingPayerLabel("seller") },
                                                                                { value: "customer", label: getShippingPayerLabel("customer") },
                                                                                { value: "case_by_case", label: getShippingPayerLabel("case_by_case") },
                                                                            ]}
                                                                        />
                                                                    )}

                                                                    {(reverseLogisticsMethod === "customer_shipping" || reverseLogisticsMethod === "own_pickup") && (
                                                                        <Input
                                                                            label={reverseLogisticsMethod === "own_pickup" ? "Entregador / referência da coleta" : "Código de rastreio"}
                                                                            disabled={!canEditReverseLogistics}
                                                                            value={reverseLogisticsTrackingCode}
                                                                            onChange={(e) => setReverseLogisticsTrackingCode(e.target.value)}
                                                                            placeholder={reverseLogisticsMethod === "own_pickup" ? "Ex.: Motoboy João • Coleta amanhã 14h" : "Ex.: BR123456789BR"}
                                                                        />
                                                                    )}

                                                                    {reverseLogisticsMethod === "carrier_label" && (
                                                                        <ListItem
                                                                            icon={<TruckIcon />}
                                                                            title="Etiqueta de devolução"
                                                                            description={
                                                                                mode === "create" ? (
                                                                                    "Salve a solicitação para cotar e gerar a etiqueta de devolução"
                                                                                ) : returnShipping && returnShipping.status !== "cancelled" ? (
                                                                                    `${returnShipping.service_name || "SuperFrete"} • ${SUPERFRETE_LABEL_STATUS[returnShipping.status] || returnShipping.status
                                                                                    }${returnShipping.tracking_number
                                                                                        ? ` • Rastreio: ${returnShipping.tracking_number}`
                                                                                        : ""
                                                                                    }`
                                                                                ) : (
                                                                                    returnShippingGate.reason ||
                                                                                    "Nenhuma etiqueta gerada ainda. Clique ao lado para cotar e gerar."
                                                                                )
                                                                            }
                                                                            right={
                                                                                mode !== "create" && (
                                                                                    <Button
                                                                                        variant="link"
                                                                                        onClick={handleOpenReturnShipping}
                                                                                    >
                                                                                        {returnShipping && returnShipping.status !== "cancelled"
                                                                                            ? "Gerenciar etiqueta"
                                                                                            : "Gerar etiqueta"}
                                                                                    </Button>
                                                                                )
                                                                            }
                                                                        />
                                                                    )}
                                                                </div>
                                                                {isViewOnly && canEditReverseLogistics && (
                                                                    <div className="flex justify-end pt-2">
                                                                        <Button
                                                                            onClick={handleSavePostApprovalLogistics}
                                                                            disabled={isSavingLogistics}
                                                                            leftIcon={<SaveIcon size={18} />}
                                                                        >
                                                                            {isSavingLogistics ? "Salvando..." : "Salvar logística reversa"}
                                                                        </Button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )}
                                                    </FormSection>
                                                ) : (
                                                    <InfoCard color="gray" title="Sem Pedido Selecionado" message="Selecione um pedido na aba Dados gerais para configurar a logística reversa." />
                                                )}
                                            </FadeIn>
                                        </TabsContent>
                                    )}

                                    {mode !== "create" && returnRequest && (
                                        <TabsContent value="stock" className="mt-0">
                                            <FadeIn key="stock" className="space-y-6">
                                                {["REJECTED", "EXPIRED"].includes(returnStatus) ? (
                                                    <InfoCard
                                                        color="gray"
                                                        title={returnStatus === "REJECTED" ? "Solicitação recusada" : "Solicitação expirada"}
                                                        message="Devoluções recusadas ou expiradas não geram retorno ao estoque nem movimentação para o ERP."
                                                    />
                                                ) : !isReturnStockStatus ? (
                                                    <InfoCard
                                                        color="gray"
                                                        title="Aguardando aprovação"
                                                        message="Após aprovar a solicitação, será possível planejar quais itens devem retornar ao estoque e confirmar a chegada deles aqui."
                                                    />
                                                ) : allStockEligibleItems.length === 0 ? (
                                                    <InfoCard
                                                        color="gray"
                                                        title="Sem itens físicos"
                                                        message="Esta solicitação não possui produtos físicos que movimentam estoque."
                                                    />
                                                ) : (
                                                    <>
                                                        <FormSection title="Retorno ao estoque">
                                                            <div className="space-y-5">
                                                                <InfoCard
                                                                    color="blue"
                                                                    title="Retorno em duas etapas"
                                                                    message="Planeje abaixo o que deve voltar ao estoque. A entrada física ou liberação de reserva e a sincronização com ERPs só acontecem após você confirmar a chegada dos itens."
                                                                />

                                                                <HorizontalKPICard
                                                                    items={[
                                                                        {
                                                                            title: "Planejado",
                                                                            value: stockTotals.planned,
                                                                            icon: PackagePlusIcon,
                                                                            iconBg: "bg-brand-gray dark:bg-dark-border/50",
                                                                            iconColor: "text-brand-dark dark:text-dark-heading",
                                                                        },
                                                                        {
                                                                            title: "Recebido",
                                                                            value: stockTotals.received,
                                                                            icon: CheckCircleIcon,
                                                                            iconBg: "bg-emerald-50 dark:bg-emerald-950/40",
                                                                            iconColor: "text-emerald-600 dark:text-emerald-400",
                                                                        },
                                                                        {
                                                                            title: "Pendente",
                                                                            value: stockTotals.pending,
                                                                            icon: ClockIcon,
                                                                            iconBg: "bg-amber-50 dark:bg-amber-950/40",
                                                                            iconColor: "text-amber-600 dark:text-amber-400",
                                                                        },
                                                                    ]}
                                                                />

                                                                <div className="w-full overflow-hidden rounded-xl relative">
                                                                    <div className="overflow-x-auto pb-4 custom-scrollbar">
                                                                        <table className="w-full text-left border-separate border-spacing-0 min-w-[900px]">
                                                                            <thead>
                                                                                <tr className="bg-brand-gray dark:bg-dark-border/50">
                                                                                    {RETURN_STOCK_ITEM_COLUMNS.map((col, idx) => (
                                                                                        <th
                                                                                            key={col.id}
                                                                                            style={{ width: col.width }}
                                                                                            className={`py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body bg-brand-gray dark:bg-dark-border/50 ${col.align === "center" ? "text-center" : col.align === "right" ? "text-right" : "text-left"} ${idx === 0 ? "rounded-l-lg pl-4" : ""} ${idx === RETURN_STOCK_ITEM_COLUMNS.length - 1 ? "rounded-r-lg pr-4" : ""}`}
                                                                                        >
                                                                                            <span>{col.label}</span>
                                                                                        </th>
                                                                                    ))}
                                                                                </tr>
                                                                            </thead>
                                                                            <tbody>
                                                                                {paginatedStockItems.map((item) => {
                                                                                    const plannedSaved = Math.max(0, Number(item.stockReturnPlannedQty ?? 0))
                                                                                    const planValue = Math.max(0, Number(stockTabPlan[item.id] ?? plannedSaved))
                                                                                    const receiptValue = Math.max(0, Number(stockTabReceipt[item.id] ?? 0))
                                                                                    return (
                                                                                        <ReturnStockItemListRow
                                                                                            key={item.id}
                                                                                            item={item as any}
                                                                                            columns={RETURN_STOCK_ITEM_COLUMNS}
                                                                                            planValue={planValue}
                                                                                            receiptValue={receiptValue}
                                                                                            onPlanChange={(val) => setStockTabPlan(prev => ({ ...prev, [item.id]: val }))}
                                                                                            onReceiptChange={(val) => setStockTabReceipt(prev => ({ ...prev, [item.id]: val }))}
                                                                                            disabledPlan={!canManageReturnStock || isSavingStockPlan || isConfirmingStockReceipt}
                                                                                            disabledReceipt={!canManageReturnStock || isSavingStockPlan || isConfirmingStockReceipt}
                                                                                        />
                                                                                    )
                                                                                })}
                                                                            </tbody>
                                                                        </table>
                                                                    </div>
                                                                </div>

                                                                <Pagination
                                                                    currentPage={stockItemsPage}
                                                                    totalPages={stockItemsTotalPages}
                                                                    onPageChange={setStockItemsPage}
                                                                    inline
                                                                />

                                                                {!canManageReturnStock && (
                                                                    <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                                        Você não possui permissão para planejar ou confirmar recebimentos de estoque nesta solicitação.
                                                                    </p>
                                                                )}

                                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                    <div className="space-y-2">
                                                                        {stockPlanDirty && (
                                                                            <p className="text-xs text-amber-600 dark:text-amber-400">
                                                                                Existem alterações no planejamento ainda não salvas. Salve o planejamento antes de confirmar recebimentos.
                                                                            </p>
                                                                        )}
                                                                        <Button
                                                                            variant="outline"
                                                                            onClick={handleSaveStockPlan}
                                                                            disabled={!canManageReturnStock || isSavingStockPlan || isConfirmingStockReceipt}
                                                                            leftIcon={<SaveIcon size={18} />}
                                                                        >
                                                                            {isSavingStockPlan ? "Salvando..." : "Salvar planejamento"}
                                                                        </Button>
                                                                    </div>
                                                                    <div className="space-y-2">
                                                                        <Button
                                                                            className="w-full md:w-auto md:float-right"
                                                                            onClick={handleConfirmStockReceipt}
                                                                            disabled={
                                                                                !canManageReturnStock ||
                                                                                isSavingStockPlan ||
                                                                                isConfirmingStockReceipt ||
                                                                                stockPlanDirty ||
                                                                                !Object.values(stockTabReceipt).some((qty) => Number(qty || 0) > 0)
                                                                            }
                                                                            leftIcon={<PackageReceiveIcon size={18} />}
                                                                        >
                                                                            {isConfirmingStockReceipt ? "Confirmando..." : "Confirmar recebimento"}
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </FormSection>

                                                        <FormSection title="Histórico de recebimentos">
                                                            {stockReceipts.length === 0 ? (
                                                                <InfoCard
                                                                    color="gray"
                                                                    title="Nenhum recebimento confirmado"
                                                                    message="Quando a chegada for confirmada, os lotes recebidos (inclusive parciais) aparecerão aqui com a movimentação de estoque gerada."
                                                                />
                                                            ) : (
                                                                <div className="space-y-3">
                                                                    {stockReceipts.map((receipt) => (
                                                                        <div key={receipt.id} className="rounded-xl border border-brand-border/50 dark:border-dark-border/50 p-4 space-y-2">
                                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                                <div className="flex items-center gap-2">
                                                                                    <Badge variant={receipt.stockMode === "in" ? "green" : "blue"}>
                                                                                        {receipt.stockMode === "in" ? "Entrada no estoque" : "Liberação de reserva"}
                                                                                    </Badge>
                                                                                    <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
                                                                                        {formatDateTime(receipt.createdAt)}
                                                                                    </span>
                                                                                </div>
                                                                                {receipt.movementId && (
                                                                                    <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                                                        Movimentação: {String(receipt.movementId).slice(0, 8)}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <ul className="text-sm text-brand-dark dark:text-dark-heading space-y-1">
                                                                                {(receipt.items || []).map((ri) => (
                                                                                    <li key={ri.id} className="flex items-center justify-between gap-3">
                                                                                        <span className="truncate">
                                                                                            {ri.productName || "Produto"}
                                                                                            {ri.sku ? ` • ${ri.sku}` : ""}
                                                                                        </span>
                                                                                        <span className="font-bold shrink-0">{ri.quantity} un.</span>
                                                                                    </li>
                                                                                ))}
                                                                            </ul>
                                                                            {receipt.notes && (
                                                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body whitespace-pre-wrap">
                                                                                    {receipt.notes}
                                                                                </p>
                                                                            )}
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            )}
                                                        </FormSection>
                                                    </>
                                                )}
                                            </FadeIn>
                                        </TabsContent>
                                    )}

                                    {!adminContext &&
                                        mode !== "create" &&
                                        Boolean(returnRequest?.id) &&
                                        Boolean(selectedOrder?.id) &&
                                        canRbac("orders.can_refund") && (
                                            <TabsContent value="mp_refund" className="mt-0">
                                                <FadeIn key="mp_refund">
                                                    <SellerMpRefundPanel
                                                        partnerId={partnerId}
                                                        orderId={selectedOrder.id}
                                                        returnRequestId={returnRequest?.id ?? null}
                                                        onRefundCompleted={() => {
                                                            void reloadReturnDetails()
                                                            onMpRefundFlowDone?.(true, false)
                                                        }}
                                                    />
                                                </FadeIn>
                                            </TabsContent>
                                        )}

                                    {extraTabs?.map((tab) => (
                                        <TabsContent key={tab.value} value={tab.value} className="mt-0">
                                            {tab.content}
                                        </TabsContent>
                                    ))}

                                    <TabsContent value="evidence" forceMount className="mt-0 data-[state=inactive]:hidden">
                                        <FadeIn key="evidence" className="space-y-6">
                                            <GenericAttachmentsTab
                                                entityId={returnRequest?.id}
                                                partnerId={partnerId}
                                                entityType="return"
                                                title="Documentos de Evidência"
                                                subtitle="Gerencie imagens, vídeos (10s a 60s) e documentos anexados como evidência desta devolução."
                                                isNew={mode === "create"}
                                                isEditing={!isViewOnly && (!isMarketplaceRequest || adminContext)}
                                                allowViaAddon={allowEvidenceAccess || adminContext}
                                                allowVideos={true}
                                                stagedFiles={evidenceUploads.filter(u => u.file instanceof File).map(u => u.file as File)}
                                                onStagedFilesChange={(files) => {
                                                    const newUploads = files.map(f => ({ file: f, file_url: "", file_name: f.name, file_type: f.type, file_size: f.size }))
                                                    setEvidenceUploads(prev => [...prev.filter(u => !(u.file instanceof File)), ...newUploads])
                                                }}
                                                stagedImages={evidenceImages}
                                                onStagedImagesChange={setEvidenceImages}
                                                stagedVideos={evidenceVideos}
                                                onStagedVideosChange={setEvidenceVideos}
                                                refreshKey={evidenceRefreshKey}
                                            />
                                        </FadeIn>
                                    </TabsContent>

                                    <TabsContent value="observations" className="mt-0">
                                        <FadeIn key="observations" className="space-y-6">
                                            <FormSection title="Observações da Devolução">
                                                {returnRequest?.customerMessage && (
                                                    <div className="space-y-2">
                                                        <label className="text-sm font-medium text-brand-dark dark:text-dark-heading truncate">Observações do Cliente</label>
                                                        <div className="p-3.5 bg-brand-gray/50 dark:bg-dark-border/30 rounded-xl text-sm text-brand-dark dark:text-dark-heading whitespace-pre-wrap border border-brand-border/40 dark:border-dark-border/40">
                                                            {returnRequest.customerMessage}
                                                        </div>
                                                    </div>
                                                )}
                                                <FormTextarea
                                                    name="observations"
                                                    label="Observações Internas (Vendedor)"
                                                    placeholder="Adicione observações internas sobre a troca/devolução. O cliente também poderá visualizar essas observações."
                                                    disabled={isViewOnly}
                                                    value={observations}
                                                    onChange={(e) => setObservations(e.target.value)}
                                                    maxLength={500}
                                                    showCharacterCount={true}
                                                />
                                            </FormSection>
                                        </FadeIn>
                                    </TabsContent>

                                    {mode !== "create" && (
                                        <TabsContent value="history" className="mt-0">
                                            <ReturnHistoryTab events={returnEvents} loading={historyLoading} showAdminActor={adminContext} />
                                        </TabsContent>
                                    )}
                                </div>

                                {/* Right column: only the active tab's contextual card */}
                                {showSidebar && (
                                    <div className="col-span-12 lg:col-span-4 border-l-0 lg:border-l border-brand-border dark:border-dark-border pl-0 lg:pl-12">
                                        <div className="sticky top-6">
                                            {showGeneralSidebar && (
                                                <div className="hidden lg:block">
                                                    {selectedOrder ? (
                                                        <CustomerCard
                                                            customer={selectedOrder.customer || {
                                                                name: selectedOrder.customer_name || selectedOrder.customer?.name || "Cliente",
                                                                email: selectedOrder.customer?.email || "",
                                                                phone: selectedOrder.customer?.phone || "",
                                                            }}
                                                            address={customerAddress}
                                                            showMap={true}
                                                            onRemove={!isViewOnly && !isMarketplaceRequest ? handleRemoveCustomer : undefined}
                                                        />
                                                    ) : (
                                                        <InfoCard color="gray" title="Sem Pedido Selecionado" message="Selecione um pedido para visualizar os dados do cliente e o mapa de entrega aqui." />
                                                    )}
                                                </div>
                                            )}

                                            {showDeliverySidebar && (
                                                <FormSection title="Instruções de devolução / coleta">
                                                    {reverseLogisticsMethod === "not_required" ? (
                                                        <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                                                            Esta devolução não precisa de retorno físico do item.
                                                        </p>
                                                    ) : canEditReverseLogistics ? (
                                                        <FormTextarea
                                                            name="reverseLogisticsNotes"
                                                            label="Visível ao cliente"
                                                            placeholder="Ex.: Motoboy passará entre 14h e 17h, ou entregar na loja em horário comercial com o número do pedido."
                                                            disabled={!canEditReverseLogistics}
                                                            value={reverseLogisticsNotes}
                                                            onChange={(e) => setReverseLogisticsNotes(e.target.value)}
                                                            maxLength={500}
                                                            rows={3}
                                                            showCharacterCount={true}
                                                        />
                                                    ) : (
                                                        <div className="p-3.5 bg-brand-gray/50 dark:bg-dark-border/30 rounded-xl text-sm text-brand-dark dark:text-dark-heading whitespace-pre-wrap border border-brand-border/40 dark:border-dark-border/40">
                                                            {reverseLogisticsNotes || "Nenhuma instrução informada."}
                                                        </div>
                                                    )}
                                                </FormSection>
                                            )}

                                            {showStockSidebar && (
                                                <FormSection title="Observação do recebimento">
                                                    <FormTextarea
                                                        name="stockReceiptNotes"
                                                        label="Observação do recebimento (opcional)"
                                                        placeholder="Ex.: Chegou apenas 1 unidade; item com avaria; conferido por fulano."
                                                        value={stockReceiptNotes}
                                                        onChange={(e) => setStockReceiptNotes(e.target.value)}
                                                        maxLength={500}
                                                        showCharacterCount={true}
                                                        rows={3}
                                                        disabled={!canManageReturnStock}
                                                    />
                                                </FormSection>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </Tabs >
            </div >

            {/* Mobile Bottom Action Bar */}
            {
                (!isViewOnly || showReturnShippingButton || Boolean(returnRequest)) && (
                    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-brand-border dark:border-dark-border bg-white dark:bg-dark-background p-4 flex gap-3" >
                        {isViewOnly ? (
                            <ActionsDropdown
                                fullWidth
                                onEdit={onEdit}
                                onPrint={returnRequest ? () => setIsPrintModalOpen(true) : undefined}
                                trigger={
                                    <Button variant="outline" className="w-full h-12" leftIcon={<ThreeDotsIcon size={18} />}>
                                        Opções
                                    </Button>
                                }
                            >
                                {showReturnShippingButton && (
                                    <DropdownItem onClick={handleOpenReturnShipping}>
                                        <TruckIcon size={18} /> Etiqueta de devolução
                                    </DropdownItem>
                                )}
                            </ActionsDropdown>
                        ) : (
                            <>
                                <Button variant="outline" onClick={handleBack} className="flex-1" disabled={isSaving || isUploading}>
                                    Cancelar
                                </Button>
                                {showReturnShippingButton && (
                                    <ActionsDropdown
                                        trigger={
                                            <Button variant="outline" className="h-12 px-4" leftIcon={<ThreeDotsIcon size={18} />}>
                                                Opções
                                            </Button>
                                        }
                                    >
                                        <DropdownItem onClick={handleOpenReturnShipping}>
                                            <TruckIcon size={18} /> Etiqueta de devolução
                                        </DropdownItem>
                                    </ActionsDropdown>
                                )}
                                <Button onClick={handleFormSubmit} className="flex-1" disabled={isSaveDisabled}>
                                    {isSaving || isUploading ? "Salvando..." : "Salvar"}
                                </Button>
                            </>
                        )}
                    </div >
                )
            }

            <DefaultModal
                isOpen={isReturnShippingOpen}
                onClose={() => setIsReturnShippingOpen(false)}
                title="Etiqueta de devolução"
                maxWidth="sm"
            >
                <div className="flex flex-col gap-4">
                    {returnShipping && returnShipping.status !== "cancelled" ? (
                        <>
                            <div className="border border-brand-border/40 dark:border-dark-border/40 rounded-xl divide-y divide-brand-border/40 dark:divide-dark-border/40 text-sm">
                                <div className="flex justify-between px-4 py-3">
                                    <span className="text-brand-inactive-text dark:text-dark-body">Transportadora</span>
                                    <span className="font-medium text-brand-dark dark:text-dark-heading">{returnShipping.carrier || "SuperFrete"}</span>
                                </div>
                                <div className="flex justify-between px-4 py-3">
                                    <span className="text-brand-inactive-text dark:text-dark-body">Serviço</span>
                                    <span className="font-medium text-brand-dark dark:text-dark-heading">{returnShipping.service_name || "-"}</span>
                                </div>
                                <div className="flex justify-between px-4 py-3">
                                    <span className="text-brand-inactive-text dark:text-dark-body">Valor</span>
                                    <span className="font-medium text-brand-dark dark:text-dark-heading">{returnShipping.price != null ? formatCurrency(Number(returnShipping.price)) : "-"}</span>
                                </div>
                                <div className="flex justify-between px-4 py-3">
                                    <span className="text-brand-inactive-text dark:text-dark-body">Rastreio</span>
                                    {returnShipping.tracking_url ? (
                                        <a href={returnShipping.tracking_url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-green underline">
                                            {returnShipping.tracking_number || "Acompanhar"}
                                        </a>
                                    ) : (
                                        <span className="font-medium text-brand-dark dark:text-dark-heading">{returnShipping.tracking_number || "-"}</span>
                                    )}
                                </div>
                                <div className="flex justify-between px-4 py-3">
                                    <span className="text-brand-inactive-text dark:text-dark-body">Status</span>
                                    <span className="font-medium text-brand-dark dark:text-dark-heading">
                                        {SUPERFRETE_LABEL_STATUS[returnShipping.status] || returnShipping.status}
                                    </span>
                                </div>
                            </div>
                            {returnShipping.status === "pending" && returnShipping.external_label_id && (
                                <Button
                                    onClick={handlePayReturnLabel}
                                    isLoading={isPayingReturnLabel}
                                    leftIcon={<TruckIcon size={18} />}
                                >
                                    {isPayingReturnLabel ? "Pagando..." : "Pagar etiqueta"}
                                </Button>
                            )}
                            <Button
                                onClick={handlePrintReturnLabel}
                                isLoading={isPrintingReturnLabel}
                                disabled={!returnShipping.external_label_id && !returnShipping.label_url}
                                leftIcon={<PrinterIcon size={18} />}
                            >
                                {isPrintingReturnLabel ? "Abrindo..." : "Imprimir etiqueta"}
                            </Button>
                        </>
                    ) : (
                        <>
                            <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                                {returnShipping && returnShipping.status === "cancelled"
                                    ? "A última etiqueta foi cancelada. Gere uma nova para a devolução."
                                    : "Nenhuma etiqueta gerada para esta devolução."}
                            </p>
                            {returnShippingGate.reason && (
                                <InfoCard
                                    color="red"
                                    message={returnShippingGate.reason}
                                />
                            )}
                            {isLoadingQuotes && (
                                <ThreeDotsLoader />
                            )}
                            {!isLoadingQuotes && returnQuoteError && (
                                <InfoCard
                                    color="red"
                                    message={returnQuoteError}
                                />
                            )}
                            {!isLoadingQuotes && !returnQuoteError && returnQuotes.length > 0 && (
                                <FormDropdown
                                    label="Transportadora e serviço"
                                    value={String(selectedReturnService ?? "")}
                                    setValue={(v) => setSelectedReturnService(Number(v))}
                                    options={returnQuotes.map((q) => ({
                                        value: String(q.id),
                                        label: `${q.label} - ${formatCurrency(q.price)}${q.deliveryDays != null ? ` • ${q.deliveryDays} dia(s)` : ""}`,
                                    }))}
                                />
                            )}
                            {!isLoadingQuotes && (
                                <FormDropdown
                                    label="Quem paga o frete da devolução"
                                    value={returnFreightPayer}
                                    setValue={(v) => setReturnFreightPayer(v as ReturnShippingPayer)}
                                    options={[
                                        { value: "seller", label: getShippingPayerLabel("seller") },
                                        { value: "customer", label: getShippingPayerLabel("customer") },
                                        { value: "case_by_case", label: getShippingPayerLabel("case_by_case") },
                                    ]}
                                />
                            )}
                            <Button
                                onClick={handleGenerateReturnLabel}
                                disabled={
                                    isGeneratingReturnLabel ||
                                    !returnShippingGate.canGenerate ||
                                    isLoadingQuotes ||
                                    Boolean(returnQuoteError)
                                }
                                leftIcon={<TruckIcon size={18} />}
                            >
                                {isGeneratingReturnLabel ? "Gerando..." : "Gerar etiqueta"}
                            </Button>
                        </>
                    )}
                </div>
            </DefaultModal>


            <DefaultModal
                isOpen={isStockPlanModalOpen}
                onClose={() => {
                    setPendingSaveData(null)
                    setIsStockPlanModalOpen(false)
                }}
                title="Planejamento de retorno ao estoque"
                maxWidth="lg"
                footer={
                    <div className="flex w-full items-center gap-3 sm:justify-end">
                        <Button
                            variant="outline"
                            onClick={() => {
                                setPendingSaveData(null)
                                setIsStockPlanModalOpen(false)
                            }}
                            disabled={isSaving} className="h-11 flex-1 sm:flex-none"
                        >
                            Cancelar
                        </Button>
                        <Button
                            onClick={() => completeSave([])}
                            variant="outlinered"
                            disabled={isSaving} className="h-11 flex-1 sm:flex-none"
                        >
                            Não retornar nenhum
                        </Button>
                        <Button
                            onClick={() => {
                                const items = Object.entries(stockPlanQuantities)
                                    .filter(([_, qty]) => qty > 0)
                                    .map(([id, quantity]) => ({ id, quantity }))
                                completeSave(items)
                            }}
                            disabled={isSaving} className="h-11 flex-1 sm:flex-none"
                        >
                            {isSaving ? "Salvando..." : "Confirmar e salvar"}
                        </Button>
                    </div>
                }
            >
                <div className="flex flex-col gap-4">
                    <p className="text-brand-inactive-text dark:text-dark-body text-sm leading-relaxed">
                        Selecione quantos itens devolvidos estão previstos para retornar ao estoque.
                        Nenhuma entrada ou baixa de estoque é feita agora: a movimentação acontece somente quando você confirmar o recebimento na aba <strong>Estoque</strong>.
                    </p>
                    <InfoCard
                        color="blue"
                        title="Retorno em duas etapas"
                        message="Após aprovar, use a aba Estoque para conferir a chegada dos itens (inclusive recebimentos parciais) e gerar a entrada no estoque e a sincronização com Tiny/Bling."
                    />

                    {/* Table-like list of items */}
                    <div className="rounded-xl overflow-hidden mt-2">
                        {/* Header */}
                        <div className="bg-brand-gray dark:bg-dark-border/20 px-4 py-3 flex items-center justify-between border-b border-brand-border/40 dark:border-dark-border/40 text-xs font-bold text-brand-inactive-text dark:text-dark-body">
                            <div className="flex items-center gap-3">
                                <span>Item</span>
                            </div>
                            <span className="pr-2">Planejado para retorno</span>
                        </div>

                        {/* Rows */}
                        <div className="divide-y divide-brand-border/40 dark:divide-dark-border/40 max-h-[300px] overflow-y-auto custom-scrollbar">
                            {stockEligibleItems.map((item) => {
                                const currentQty = stockPlanQuantities[item.id] ?? 0
                                return (
                                    <div key={item.id} className="px-4 py-3 flex items-center justify-between hover:bg-brand-gray/30 dark:hover:bg-dark-border/10 transition-colors">
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            <div className="w-10 h-10 rounded-full overflow-hidden border border-brand-border dark:border-dark-border shrink-0 bg-brand-gray dark:bg-dark-border/30 flex items-center justify-center">
                                                <img
                                                    src={item.image || "/images/Placeholder.png"}
                                                    alt={item.productName}
                                                    className="w-full h-full object-cover"
                                                />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-brand-dark dark:text-dark-heading truncate">
                                                    {item.productName}
                                                </p>
                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body truncate">
                                                    SKU: {item.sku || "Sem SKU"} &bull; {item.quantity} devolvido(s)
                                                </p>
                                            </div>
                                        </div>
                                        <div className="shrink-0">
                                            <QuantitySelector
                                                value={currentQty}
                                                onChange={(val) => {
                                                    setStockPlanQuantities(prev => ({
                                                        ...prev,
                                                        [item.id]: val,
                                                    }))
                                                }}
                                                min={0}
                                                max={item.quantity}
                                                size="sm"
                                            />
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                </div>
            </DefaultModal>

            {selectedOrder?.id && (
                <SellerMpRefundModal
                    isOpen={isSellerRefundModalOpen}
                    onClose={(completed) => {
                        setIsSellerRefundModalOpen(false)
                        const wasDraft = sellerRefundCreatedDraft
                        setPendingLogisticsAfterRefund(null)
                        setPendingStockPlanAfterRefund(null)
                        setSellerRefundCreatedDraft(false)
                        if (completed) {
                            void reloadReturnDetails()
                            onMpRefundFlowDone?.(true, wasDraft)
                        } else if (wasDraft) {
                            notifySuccess("Solicitação salva como Pendente. Você pode concluir o reembolso pela aba Reembolso.")
                            onMpRefundFlowDone?.(false, true)
                        }
                    }}
                    partnerId={partnerId}
                    orderId={selectedOrder.id}
                    returnRequestId={sellerRefundTargetRequestId}
                    initialTotalAmount={sellerRefundTargetAmount}
                    initialReason={sellerRefundTargetReason}
                    preferMpOnly={true}
                    onRefundCompleted={() => {
                        const targetReqId = sellerRefundTargetRequestId
                        if (targetReqId && pendingLogisticsAfterRefund) {
                            void updateReturnReverseLogisticsAction({
                                partnerId,
                                requestId: targetReqId,
                                reverseLogisticsMethod: pendingLogisticsAfterRefund.reverseLogisticsMethod,
                                reverseLogisticsStatus: pendingLogisticsAfterRefund.reverseLogisticsStatus,
                                returnFreightPayer: pendingLogisticsAfterRefund.returnFreightPayer,
                                reverseLogisticsTrackingCode: pendingLogisticsAfterRefund.reverseLogisticsTrackingCode,
                                reverseLogisticsNotes: pendingLogisticsAfterRefund.reverseLogisticsNotes,
                                sellerNotes: pendingLogisticsAfterRefund.sellerNotes,
                            }).catch(() => { })
                        }
                        if (targetReqId && Array.isArray(pendingStockPlanAfterRefund) && pendingStockPlanAfterRefund.length > 0) {
                            void updateReturnStockPlanAction({
                                partnerId,
                                requestId: targetReqId,
                                items: pendingStockPlanAfterRefund.map((item) => ({
                                    returnItemId: item.id,
                                    quantity: Number(item.quantity || 0),
                                })),
                            }).catch(() => { })
                        }
                        void reloadReturnDetails()
                    }}
                />
            )}

            <AlertModal
                isOpen={showZeroStockAlert}
                onClose={() => setShowZeroStockAlert(false)}
                onConfirm={() => {
                    setShowZeroStockAlert(false)
                    pendingZeroStockItem?.callback?.()
                    setPendingZeroStockItem(null)
                }}
                title="Estoque insuficiente"
                message={`O produto "${pendingZeroStockItem?.product?.name || ''}" não possui estoque suficiente. Deseja continuar mesmo assim?`}
                confirmText="Continuar mesmo assim"
                cancelText="Cancelar"
                variant="warning"
            />

            <AlertModal
                isOpen={statusRegressionModal !== null}
                onClose={() => setStatusRegressionModal(null)}
                onConfirm={confirmReverseLogisticsStatusRegression}
                title="Atenção: Alteração de Status"
                message={
                    <div className="flex flex-col gap-4 text-left">
                        <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                            A devolução física já estava como{" "}
                            <strong className="text-brand-dark dark:text-dark-heading">
                                {getReverseLogisticsStatusLabel(
                                    reverseLogisticsStatus === "not_required" ? "pending" : reverseLogisticsStatus
                                )}
                            </strong>{" "}
                            e você está alterando para{" "}
                            <strong className="text-brand-dark dark:text-dark-heading">
                                {getReverseLogisticsStatusLabel(statusRegressionModal?.nextStatus || "")}
                            </strong>.
                            Esta ação requer uma justificativa.
                        </p>
                        <div className="flex flex-col gap-4 mt-2">
                            <FormDropdown
                                label="Motivo da alteração"
                                options={REVERSE_LOGISTICS_STATUS_CHANGE_REASONS}
                                value={statusRegressionModal?.reasonValue || ""}
                                setValue={(val) => setStatusRegressionModal(prev => prev ? { ...prev, reasonValue: val } : null)}
                                placeholder="Selecione o motivo"
                            />
                            {statusRegressionModal?.reasonValue === "other" && (
                                <Input
                                    label="Descreva o motivo"
                                    placeholder="Digite o motivo aqui..."
                                    value={statusRegressionModal?.customReason || ""}
                                    onChange={(e) => setStatusRegressionModal(prev => prev ? { ...prev, customReason: e.target.value } : null)}
                                />
                            )}
                        </div>
                    </div>
                }
                confirmText="Confirmar Alteração"
                cancelText="Cancelar"
                variant="warning"
                disabled={
                    !statusRegressionModal?.reasonValue ||
                    (statusRegressionModal.reasonValue === "other" && !statusRegressionModal.customReason.trim())
                }
            />

            <UnsavedChangesDialog
                open={showConfirmDialog}
                onConfirm={confirmNavigation}
                onCancel={cancelNavigation}
                description="Você tem alterações na devolução que ainda não foram salvas."
            />

            <SavingStatusModal isOpen={isSaving} text="Salvando devolução..." />

            <SelectCustomerSheet
                isOpen={isCustomerSheetOpen}
                onClose={() => setIsCustomerSheetOpen(false)}
                partnerId={partnerId}
                onSelect={handleSelectCustomer}
                selectedCustomerId={selectedOrder?.buyer_id}
            />

            <SelectProductVariantSheet
                isOpen={isVariantSheetOpen}
                onClose={() => {
                    if (isSaving) return
                    setIsVariantSheetOpen(false)
                }}
                product={selectedProductForVariant}
                onConfirm={handleReplacementVariantsConfirm}
            />

            {
                isPrintModalOpen && returnRequest && (
                    <ReturnPrintModal
                        isOpen={isPrintModalOpen}
                        onClose={() => setIsPrintModalOpen(false)}
                        returnId={returnRequest.id}
                        partnerId={partnerId}
                    />
                )
            }

            {
                returnRequest?.orderId && (
                    <RecipientNameModal
                        isOpen={isSenderNameModalOpen}
                        onClose={() => setIsSenderNameModalOpen(false)}
                        partnerId={partnerId}
                        orderId={returnRequest.orderId}
                        initialName={incompleteSenderName}
                        role="remetente"
                        onSaved={handleGenerateReturnLabel}
                    />
                )
            }
        </FadeIn >
    )
}
