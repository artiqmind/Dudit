"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader";
import Link from 'next/link';
import { ReviewButton } from "@/components/marketplace/review-button";
import { OrderRetryPayment } from "@/components/order-retry-payment";
import { BatchOrderStatusSyncOnLoad } from "@/components/order-status-sync-on-load";
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url";
import { Button, IconPlaceholder, Tooltip, Badge, Tabs, TabsList, TabsTrigger, Input, DefaultModal, OptionButtonList } from "@/components/reusable";
import Pagination from "@/components/reusable/Pagination";
import { CheckCircleIcon, AlertCircleIcon, XIcon, ClockIcon, ReturnIcon, TruckIcon, MoneyIcon, SearchIcon, FilterIcon, ChevronDownIcon } from '@/lib/icons';
import {
    getMyOrdersPageAction,
    getMyOrderDetailAction,
    type MyOrdersListCursor,
    type MyOrdersTabKey,
    type MyOrdersTabCounts,
} from '@/app/actions/marketplace/my-orders';
import ThreeDotsLoader from '@/components/reusable/ThreeDotsLoader';
import { motion, AnimatePresence } from 'framer-motion';

const MyOrderDetailPage = dynamic(
    () => import('./MyOrderDetailPage').then((m) => m.MyOrderDetailPage),
    {
        ssr: false,
        loading: () => (
            <div className="flex-1 flex items-center justify-center py-24">
                <ThreeDotsLoader />
            </div>
        ),
    },
);
import { getProductUrl, getServiceUrl, getPlanUrl } from "@/lib/utils/url-generator";
import { getPrimaryProductDisplayImage } from "@/lib/utils/product-display-images";
import { isOrderItemReviewable } from "@/lib/commerce/item-availability";
import { formatCurrency, formatFullDate, formatQuantityWithUnit, formatUnitPriceWithUnit, isStoreDeleted } from "@/lib/utils";
import { canonicalDeliveryStatus, getOrderStageInfo, getOrderStageTextColorClass } from "@/lib/orders/status";
import { pushUrl, replaceUrl } from "@/lib/navigation/history";

const ORDERS_PER_PAGE = 10

type OrderSortType = "recentes" | "antigos" | "maior_valor" | "menor_valor"
type OrderTypeFilter = "todos" | "produtos" | "servicos" | "assinaturas"

const ORDER_SORT_OPTIONS: { value: OrderSortType; label: string }[] = [
    { value: "recentes", label: "Mais recentes" },
    { value: "antigos", label: "Mais antigos" },
    { value: "maior_valor", label: "Maior valor" },
    { value: "menor_valor", label: "Menor valor" },
]

const ORDER_TYPE_OPTIONS: { value: OrderTypeFilter; label: string }[] = [
    { value: "todos", label: "Todos os itens" },
    { value: "produtos", label: "Produtos" },
    { value: "servicos", label: "Serviços" },
    { value: "assinaturas", label: "Assinaturas" },
]

// Pedidos com mais itens que isso colapsam o restante em um card com miniaturas
const COLLAPSED_ITEMS_TRIGGER = 5
// Quantidade de itens exibidos normalmente antes do card colapsado
const COLLAPSED_ITEMS_VISIBLE = 4
// Máximo de miniaturas dentro do card colapsado (quando há excedente, uma célula vira "+N")
const COLLAPSED_ITEMS_PREVIEW_MAX = 4

function getOrderItemThumbnail(item: any): string {
    return getPrimaryProductDisplayImage({
        images: item?.products?.images || item?.services?.images || null,
        video_thumbnail: item?.products?.video_thumbnail || null,
        fallback_variant_image: item?.product_variants?.variant_options?.image || null,
    })
}

function getOrderItemDisplayName(item: any): string {
    return item?.products?.name || item?.services?.name || item?.recurring_plans?.name || item?.product_name || "Item"
}

const matchesOrderType = (order: any, type: OrderTypeFilter) => {
    if (type === "todos") return true
    const items = Array.isArray(order?.order_items) ? order.order_items : []
    return items.some((item: any) => {
        const isService = !!item.service_id || item.line_type === "service_booking"
        const isSubscription = !!item.recurring_plan_id || item.line_type === "subscription"
        if (type === "servicos") return isService
        if (type === "assinaturas") return isSubscription
        return !isService && !isSubscription
    })
}

const getStatusConfig = (status: string) => {
    switch (status) {
        case 'paid': return { label: 'Pago', color: 'text-brand-green', bg: 'bg-green-100', icon: CheckCircleIcon, border: 'border-green-200', dotBg: 'bg-green-500' };
        case 'pending': return { label: 'Aguardando pagamento', color: 'text-brand-orange', bg: 'bg-orange-100', icon: ClockIcon, border: 'border-orange-200', dotBg: 'bg-brand-orange' };
        case 'payment_failed': return { label: 'Pagamento Recusado', color: 'text-red-700', bg: 'bg-red-100', icon: XIcon, border: 'border-red-200', dotBg: 'bg-red-500' };
        case 'partially_paid': return { label: 'Parcialmente Pago', color: 'text-brand-green', bg: 'bg-green-100', icon: CheckCircleIcon, border: 'border-green-200', dotBg: 'bg-green-500' };
        case 'in_process': return { label: 'Em Processamento', color: 'text-brand-orange', bg: 'bg-orange-100', icon: ClockIcon, border: 'border-orange-200', dotBg: 'bg-brand-orange' };
        case 'shipped': return { label: 'Enviado', color: 'text-brand-blue', bg: 'bg-blue-100', icon: TruckIcon, border: 'border-blue-200', dotBg: 'bg-blue-500' };
        case 'delivered': return { label: 'Entregue', color: 'text-brand-green', bg: 'bg-green-100', icon: CheckCircleIcon, border: 'border-green-200', dotBg: 'bg-green-500' };
        case 'cancelled': return { label: 'Cancelado', color: 'text-red-700', bg: 'bg-red-100', icon: XIcon, border: 'border-red-200', dotBg: 'bg-red-500' };
        case 'refunded': return { label: 'Reembolsado', color: 'text-purple-700', bg: 'bg-purple-100', icon: MoneyIcon, border: 'border-purple-200', dotBg: 'bg-purple-500' };
        case 'charged_back': return { label: 'Estornado', color: 'text-purple-700', bg: 'bg-purple-100', icon: MoneyIcon, border: 'border-purple-200', dotBg: 'bg-purple-500' };
        case 'returned': return { label: 'Devolvido', color: 'text-purple-700', bg: 'bg-purple-100', icon: ReturnIcon, border: 'border-purple-200', dotBg: 'bg-purple-500' };
        case 'awaiting_pickup_payment': return { label: 'Pagamento na Retirada', color: 'text-brand-orange', bg: 'bg-orange-100', icon: ClockIcon, border: 'border-orange-200', dotBg: 'bg-brand-orange' };
        case 'awaiting_payment': return { label: 'Aguardando Pagamento', color: 'text-brand-orange', bg: 'bg-orange-100', icon: ClockIcon, border: 'border-orange-200', dotBg: 'bg-brand-orange' };
        default: return { label: status || 'Desconhecido', color: 'text-gray-700 dark:text-dark-body', bg: 'bg-gray-100 dark:bg-dark-border/50', icon: AlertCircleIcon, border: 'border-gray-200 dark:border-dark-border', dotBg: 'bg-gray-500' };
    }
};

// Status de transportadora (order_shipments.status) exibidos na badge do card.
// Cores seguem a mesma paleta das badges de status tradicionais.
const CARRIER_SHIPMENT_BADGES: Record<string, { label: string; color: string; bg: string; border: string; dotBg: string }> = {
    pending: { label: "Aguardando postagem", color: "text-brand-orange", bg: "bg-orange-100", border: "border-orange-200", dotBg: "bg-brand-orange" },
    released: { label: "Aguardando postagem", color: "text-brand-orange", bg: "bg-orange-100", border: "border-orange-200", dotBg: "bg-brand-orange" },
    posted: { label: "Postado", color: "text-brand-blue", bg: "bg-blue-100", border: "border-blue-200", dotBg: "bg-blue-500" },
    in_transit: { label: "Em trânsito", color: "text-brand-blue", bg: "bg-blue-100", border: "border-blue-200", dotBg: "bg-blue-500" },
    delivered: { label: "Entregue", color: "text-brand-green", bg: "bg-green-100", border: "border-green-200", dotBg: "bg-green-500" },
    cancelled: { label: "Envio cancelado", color: "text-red-700", bg: "bg-red-100", border: "border-red-200", dotBg: "bg-red-500" },
    failed: { label: "Falha no envio", color: "text-red-700", bg: "bg-red-100", border: "border-red-200", dotBg: "bg-red-500" },
};

// Situações em que o status da transportadora pode assumir o texto/cor da badge.
// Pagamento pendente ou terminal continua mandando na badge.
const CARRIER_BADGE_SITUATIONS = ["paid", "shipped", "delivered", "in_process", "partially_paid", "completed"];

const getOutboundCarrierShipment = (order: any) => {
    const shipments = Array.isArray(order?.order_shipments) ? order.order_shipments : [];
    const outbound = shipments.filter((s: any) => s && s.kind !== "return");
    if (outbound.length === 0) return null;
    return outbound.reduce((latest: any, s: any) =>
        !latest || String(s.created_at || "") > String(latest.created_at || "") ? s : latest,
        null);
};

const formatProductQuantity = (qty: number, unit?: string | null) => {
    return formatQuantityWithUnit(qty, unit);
};

const formatProductUnitPrice = (price: number, unit?: string | null) => {
    return formatUnitPriceWithUnit(price, unit);
};

function calculateDiscountedPrice(item: any, order: any) {
    const itemsBaseSubtotal = (order.order_items || []).reduce(
        (sum: number, i: any) => sum + Number(i.subtotal ?? Number(i.product_price || 0) * Number(i.quantity || 0)),
        0
    )
    const couponDiscount = Math.max(0, Number(order.coupon_discount_amount || order.discount_amount || 0))
    const pmDiscount = Math.max(0, Number(order.payment_method_discount_amount || 0))
    const pmExtra = Math.max(0, Number(order.payment_method_extra_amount || 0))
    const subtotalVal = Number(order.subtotal_value || 0) > 0
        ? Number(order.subtotal_value || 0)
        : Number(order.total_amount || 0) - Number(order.delivery_fee || 0) - Number(order.additional_costs || 0) + Number(order.discount_value || 0) + couponDiscount + pmDiscount - pmExtra
    const isDepositOrder = Boolean(order?.checkout_fulfillment?.depositCheckout?.payDepositOnly)
    const hasItemDiscount = !isDepositOrder && itemsBaseSubtotal > 0 && subtotalVal > 0 && Math.abs(itemsBaseSubtotal - subtotalVal) > 0.005
    const itemDiscountRatio = hasItemDiscount ? subtotalVal / itemsBaseSubtotal : 1
    const basePrice = Number(item.product_price || 0)
    if (item.is_gift || item.is_promotional) return { discountedPrice: basePrice, hasItemDiscount: false, basePrice }
    if (!hasItemDiscount) return { discountedPrice: basePrice, hasItemDiscount: false, basePrice }
    return { discountedPrice: Math.round(basePrice * itemDiscountRatio * 100) / 100, hasItemDiscount: true, basePrice }
}

const PENDING_SITUATIONS = new Set([
    "pending",
    "unpaid",
    "awaiting_payment",
    "awaiting_pickup_payment",
    "in_process",
    "partially_paid",
    "payment_failed",
]);

const CANCELLED_SITUATIONS = new Set([
    "cancelled",
    "refunded",
    "charged_back",
    "chargeback",
    "returned",
    "rejected",
]);

const COMPLETED_SITUATIONS = new Set(["delivered", "completed"]);

function classifyOrderTabBucket(order: any): Exclude<MyOrdersTabKey, "todos"> {
    const sit = String(order?.situation || "").toLowerCase().trim();
    const deliv = canonicalDeliveryStatus(order?.delivery_status).toLowerCase().trim();
    if (CANCELLED_SITUATIONS.has(sit) || deliv === "cancelled") return "cancelled";
    if (PENDING_SITUATIONS.has(sit)) return "pending";
    if (COMPLETED_SITUATIONS.has(sit) || deliv === "delivered") return "completed";
    return "in_progress";
}

function normalizeInitialTab(tab?: string | null): MyOrdersTabKey {
    if (!tab) return "todos";
    if (tab === "pending") return "pending";
    if (tab === "in_progress" || tab === "preparing" || tab === "sent") return "in_progress";
    if (tab === "completed" || tab === "delivered") return "completed";
    if (tab === "cancelled") return "cancelled";
    return "todos";
}

interface MyOrdersListClientProps {
    orders: any[];
    initialNextCursor?: MyOrdersListCursor | null;
    initialHasMore?: boolean;
    initialTabCounts?: MyOrdersTabCounts;
    initialDetailedOrder?: any | null;
    reviewedItemsArray: any[];
    userId: string;
    initialOrderNumber?: string;
    initialTab?: string;
    userProfile?: any;
    cartCount?: number;
}

export function MyOrdersListClient({
    orders: initialOrders,
    initialNextCursor = null,
    initialHasMore = false,
    initialTabCounts,
    initialDetailedOrder = null,
    reviewedItemsArray,
    userId,
    initialOrderNumber,
    initialTab,
    userProfile,
    cartCount,
}: MyOrdersListClientProps) {
    const searchParams = useSearchParams();
    const [orders, setOrders] = useState<any[]>(initialOrders || []);
    const [nextCursor, setNextCursor] = useState<MyOrdersListCursor | null>(initialNextCursor);
    const [hasMoreOrders, setHasMoreOrders] = useState<boolean>(initialHasMore);
    const [isLoadingPage, setIsLoadingPage] = useState(false);

    // Server search state (queries Postgres directly so old orders outside loaded pages are found immediately)
    const [serverSearchResults, setServerSearchResults] = useState<any[] | null>(null);
    const [isSearchingServer, setIsSearchingServer] = useState(false);
    const searchRequestIdRef = useRef(0);

    // Per-tab cursor cache so switching tabs doesn't lose already-fetched pages
    const tabCacheRef = useRef<
        Partial<Record<MyOrdersTabKey, { orders: any[]; nextCursor: MyOrdersListCursor | null; hasMore: boolean }>>
    >({
        todos: { orders: initialOrders || [], nextCursor: initialNextCursor, hasMore: initialHasMore },
    });

    // Cache of fully hydrated order details (driver, OTP, signed return evidence) by order ID
    const [detailedOrdersById, setDetailedOrdersById] = useState<Record<string, any>>(() =>
        initialDetailedOrder?.id ? { [String(initialDetailedOrder.id)]: initialDetailedOrder } : {}
    );
    const [loadingDetailId, setLoadingDetailId] = useState<string | null>(null);

    // Determine initial order id synchronously for instant SSR / hydration match
    const initialOrderId = useMemo(() => {
        if (initialDetailedOrder?.id) return String(initialDetailedOrder.id);
        const orderNum = initialOrderNumber || (typeof window !== "undefined" ? (new URL(window.location.href).searchParams.get("order_number") || new URL(window.location.href).searchParams.get("order") || new URL(window.location.href).searchParams.get("view")) : null);
        const tab = initialTab || (typeof window !== "undefined" ? new URL(window.location.href).searchParams.get("tab") : null);

        if ((tab === "details" || !tab) && orderNum) {
            const found = initialOrders?.find((o: any) => o.order_number === orderNum || o.id === orderNum);
            return found ? found.id : null;
        }
        return null;
    }, [initialDetailedOrder, initialOrderNumber, initialTab, initialOrders]);

    const [activeOrderId, setActiveOrderId] = useState<string | null>(initialOrderId);
    const activeOrderIdRef = useRef<string | null>(initialOrderId);
    activeOrderIdRef.current = activeOrderId;

    const initialStatusTab = normalizeInitialTab(initialTab);
    const [activeTab, setActiveTab] = useState<MyOrdersTabKey>(initialStatusTab);
    const [currentPage, setCurrentPage] = useState(1);
    const [searchInput, setSearchInput] = useState("");
    const [searchQuery, setSearchQuery] = useState("");
    const [sortBy, setSortBy] = useState<OrderSortType>("recentes");
    const [typeFilter, setTypeFilter] = useState<OrderTypeFilter>("todos");
    const [isFiltersOpen, setIsFiltersOpen] = useState(false);
    const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    const loadOrderDetail = useCallback(async (idOrNumber: string) => {
        if (!idOrNumber) return;
        setLoadingDetailId(idOrNumber);
        try {
            const res = await getMyOrderDetailAction(idOrNumber);
            if (res.success && res.order?.id) {
                const fullOrder = res.order;
                setDetailedOrdersById((prev) => ({ ...prev, [String(fullOrder.id)]: fullOrder }));
                setOrders((prev) => {
                    const exists = prev.some((o: any) => String(o.id) === String(fullOrder.id));
                    return exists
                        ? prev.map((o: any) => (String(o.id) === String(fullOrder.id) ? fullOrder : o))
                        : [fullOrder, ...prev];
                });
                activeOrderIdRef.current = String(fullOrder.id);
                setActiveOrderId(String(fullOrder.id));
            }
        } finally {
            setLoadingDetailId((curr) => (curr === idOrNumber ? null : curr));
        }
    }, []);

    const fetchNextCursorBatch = useCallback(async (tab: MyOrdersTabKey, cursorToUse: MyOrdersListCursor | null) => {
        if (isLoadingPage || !cursorToUse) return;
        setIsLoadingPage(true);
        try {
            const res = await getMyOrdersPageAction({ cursor: cursorToUse, limit: 20, tab });
            if (res.success) {
                setOrders((prev) => {
                    const seen = new Set(prev.map((o: any) => String(o.id)));
                    const appended = res.orders.filter((o: any) => o?.id && !seen.has(String(o.id)));
                    const merged = [...prev, ...appended];
                    tabCacheRef.current[tab] = {
                        orders: merged,
                        nextCursor: res.nextCursor,
                        hasMore: res.hasMore,
                    };
                    return merged;
                });
                setNextCursor(res.nextCursor);
                setHasMoreOrders(res.hasMore);
            }
        } finally {
            setIsLoadingPage(false);
        }
    }, [isLoadingPage]);

    const handleTabChange = useCallback(async (nextTabRaw: string) => {
        const nextTab = normalizeInitialTab(nextTabRaw);
        setActiveTab(nextTab);
        setCurrentPage(1);

        // If searching, let the search effect re-query for the new tab
        if (searchQuery.trim()) return;

        const cached = tabCacheRef.current[nextTab];
        if (cached) {
            setOrders(cached.orders);
            setNextCursor(cached.nextCursor);
            setHasMoreOrders(cached.hasMore);
            return;
        }

        // If we already loaded the entire history in "todos", derive the tab locally with 0 roundtrips
        const todosCache = tabCacheRef.current.todos;
        if (todosCache && !todosCache.hasMore) {
            const derived = nextTab === "todos"
                ? todosCache.orders
                : todosCache.orders.filter((o: any) => classifyOrderTabBucket(o) === nextTab);
            tabCacheRef.current[nextTab] = { orders: derived, nextCursor: null, hasMore: false };
            setOrders(derived);
            setNextCursor(null);
            setHasMoreOrders(false);
            return;
        }

        setIsLoadingPage(true);
        try {
            const res = await getMyOrdersPageAction({ cursor: null, limit: 20, tab: nextTab });
            if (res.success) {
                tabCacheRef.current[nextTab] = {
                    orders: res.orders,
                    nextCursor: res.nextCursor,
                    hasMore: res.hasMore,
                };
                setOrders(res.orders);
                setNextCursor(res.nextCursor);
                setHasMoreOrders(res.hasMore);
            }
        } finally {
            setIsLoadingPage(false);
        }
    }, [searchQuery]);

    // Server-side search when user types a query (finds old orders not yet in cursor pages)
    useEffect(() => {
        const term = searchQuery.trim();
        if (!term) {
            setServerSearchResults(null);
            setIsSearchingServer(false);
            return;
        }

        // If the full history is already loaded locally, client-side filtering is instant and complete
        const todosCache = tabCacheRef.current.todos;
        if (todosCache && !todosCache.hasMore) {
            setServerSearchResults(null);
            setIsSearchingServer(false);
            return;
        }

        const reqId = ++searchRequestIdRef.current;
        setIsSearchingServer(true);
        getMyOrdersPageAction({ search: term, limit: 30, tab: activeTab })
            .then((res) => {
                if (reqId !== searchRequestIdRef.current) return;
                if (res.success) {
                    setServerSearchResults(res.orders);
                }
            })
            .finally(() => {
                if (reqId === searchRequestIdRef.current) {
                    setIsSearchingServer(false);
                }
            });
    }, [searchQuery, activeTab]);

    const reviewedItemsSet = useMemo(() => {
        return new Set((reviewedItemsArray || []).map(r => `${r.order_id}:${r.product_id || r.service_id}`));
    }, [reviewedItemsArray]);

    // ── Instant 0ms popstate synchronization for browser Back / Forward ─────
    useEffect(() => {
        const handlePopState = () => {
            if (typeof window === "undefined") return;
            const url = new URL(window.location.href);
            const tab = url.searchParams.get("tab");
            const orderNum = url.searchParams.get("order_number") || url.searchParams.get("order") || url.searchParams.get("view");

            if ((tab === "details" || !tab) && orderNum) {
                const orderFound = orders?.find((o: any) => o.order_number === orderNum || o.id === orderNum);
                const foundId = orderFound ? orderFound.id : null;
                activeOrderIdRef.current = foundId;
                setActiveOrderId(foundId);
            } else {
                activeOrderIdRef.current = null;
                setActiveOrderId(null);
            }
        };

        window.addEventListener("popstate", handlePopState);
        return () => window.removeEventListener("popstate", handlePopState);
    }, [orders]);

    // ── Secondary sync from searchParams (external Next.js router transitions) ──
    useEffect(() => {
        const tab = searchParams.get('tab');
        const orderNum = searchParams.get('order_number') || searchParams.get('order') || searchParams.get('view');
        if ((tab === 'details' || !tab) && orderNum) {
            const orderFound = orders?.find((o: any) => o.order_number === orderNum || o.id === orderNum);
            const targetId = orderFound ? orderFound.id : null;
            if (targetId !== activeOrderIdRef.current) {
                activeOrderIdRef.current = targetId;
                setActiveOrderId(targetId);
            }
        } else {
            if (activeOrderIdRef.current !== null) {
                activeOrderIdRef.current = null;
                setActiveOrderId(null);
            }
        }
    }, [searchParams, orders]);

    // ── Open details: Instant 0ms UI + lazy full hydration + pushState without RSC roundtrip ──
    const handleOpenDetails = useCallback((id: string, orderNumber: string) => {
        activeOrderIdRef.current = id;
        setActiveOrderId(id);
        const displayNum = orderNumber || id;

        if (!detailedOrdersById[String(id)]) {
            void loadOrderDetail(id);
        }

        if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.set('tab', 'details');
            url.searchParams.set('order_number', displayNum);

            const nextRelative = `${url.pathname}${url.search}${url.hash}`;
            const currentRelative = `${window.location.pathname}${window.location.search}${window.location.hash}`;

            if (nextRelative !== currentRelative) {
                pushUrl(nextRelative);
            }
        }
    }, [detailedOrdersById, loadOrderDetail]);

    // ── Close details: remove modal params without leaving the current route ──
    const handleCloseDetails = useCallback(() => {
        if (!activeOrderIdRef.current) return;
        activeOrderIdRef.current = null;
        setActiveOrderId(null);

        if (typeof window === "undefined") return;

        // The modal can be opened after a direct load or while the App Router
        // is still committing an RSC transition. Calling history.back() is not
        // guaranteed to pop the entry created by this component and can take
        // the user out of /pedidos. Clean the URL in-place instead.
        const url = new URL(window.location.href);
        url.searchParams.delete('tab');
        url.searchParams.delete('order_number');
        url.searchParams.delete('order');
        url.searchParams.delete('view');
        const nextRelative = `${url.pathname}${url.search}${url.hash}`;
        replaceUrl(nextRelative);
    }, []);

    const handleCardClick = (e: React.MouseEvent, id: string, orderNumber: string) => {
        const target = e.target as HTMLElement;
        if (
            target.closest('a') ||
            target.closest('button') ||
            target.closest('textarea') ||
            target.closest('input') ||
            target.closest('[role="dialog"]') ||
            target.closest('[class*="Dialog"]') ||
            target.closest('[class*="Modal"]')
        ) {
            return;
        }
        handleOpenDetails(id, orderNumber);
    };

    const handlePageChange = (page: number) => {
        setCurrentPage(page);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // Auto-fetch next cursor batch when user reaches the last loaded page (same UX as ERP)
        const loadedPages = Math.max(1, Math.ceil(filteredOrders.length / ORDERS_PER_PAGE));
        if (!searchQuery.trim() && hasMoreOrders && nextCursor && page >= loadedPages) {
            void fetchNextCursorBatch(activeTab, nextCursor);
        }
    };

    // Debounced search
    const handleSearchChange = useCallback((value: string) => {
        setSearchInput(value);
        if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
        searchTimeoutRef.current = setTimeout(() => {
            setSearchQuery(value);
            setCurrentPage(1);
        }, 300);
    }, []);

    useEffect(() => {
        return () => {
            if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
        };
    }, []);

    const activeFiltersCount = (sortBy !== "recentes" ? 1 : 0) + (typeFilter !== "todos" ? 1 : 0);

    const clearFilters = () => {
        setSortBy("recentes");
        setTypeFilter("todos");
        setCurrentPage(1);
    };

    const activeOrder = activeOrderId
        ? (
            detailedOrdersById[String(activeOrderId)] ||
            serverSearchResults?.find((o: any) => String(o.id) === String(activeOrderId)) ||
            orders?.find((o: any) => String(o.id) === String(activeOrderId))
        )
        : undefined;

    // Tab counts: prefer exact server-side totals across full history; fallback to local counts
    const tabCounts: MyOrdersTabCounts = useMemo(() => {
        if (initialTabCounts) return initialTabCounts;
        const counts: MyOrdersTabCounts = { todos: 0, pending: 0, in_progress: 0, completed: 0, cancelled: 0 };
        for (const order of orders || []) {
            counts.todos++;
            counts[classifyOrderTabBucket(order)]++;
        }
        return counts;
    }, [initialTabCounts, orders]);

    // Filter orders (uses serverSearchResults when searching against partial history)
    const filteredOrders = useMemo(() => {
        const sourceOrders = serverSearchResults !== null ? serverSearchResults : (orders || []);
        const normalizedQuery = searchQuery.trim()
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

        const result = sourceOrders.filter((order: any) => {
            if (activeTab !== "todos" && classifyOrderTabBucket(order) !== activeTab) {
                return false;
            }

            if (!matchesOrderType(order, typeFilter)) return false;

            if (normalizedQuery && serverSearchResults === null) {
                const storeObj = Array.isArray(order.stores) ? order.stores[0] : order.stores;
                const itemNames = (order.order_items || [])
                    .map((item: any) => item.products?.name || item.services?.name || item.recurring_plans?.name || item.product_name || "")
                    .join(" ");
                const haystack = [
                    order.order_number,
                    order.id,
                    storeObj?.name,
                    itemNames,
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "");
                if (!haystack.includes(normalizedQuery)) return false;
            }

            return true;
        });

        result.sort((a: any, b: any) => {
            switch (sortBy) {
                case "antigos":
                    return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
                case "maior_valor":
                    return Number(b.total_amount || 0) - Number(a.total_amount || 0);
                case "menor_valor":
                    return Number(a.total_amount || 0) - Number(b.total_amount || 0);
                case "recentes":
                default:
                    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
            }
        });

        return result;
    }, [orders, serverSearchResults, activeTab, typeFilter, searchQuery, sortBy]);

    // Cursor-aware pagination: expose +1 page when more cursor batches exist on the server
    const canPaginateMore = !searchQuery.trim() && hasMoreOrders && Boolean(nextCursor);
    const totalPages = Math.max(
        1,
        Math.ceil(filteredOrders.length / ORDERS_PER_PAGE) + (canPaginateMore ? 1 : 0),
    );
    const paginatedOrders = useMemo(() => {
        const start = (currentPage - 1) * ORDERS_PER_PAGE;
        return filteredOrders.slice(start, start + ORDERS_PER_PAGE);
    }, [filteredOrders, currentPage]);

    const isDetails = !!(activeOrderId && activeOrder);
    const headerTitle = isDetails ? "Detalhes do pedido" : "Meus pedidos";
    const hasSearchOrFilter = Boolean(searchQuery.trim()) || typeFilter !== "todos";

    return (
        <>
            <MarketplaceHeader simpleTitle={headerTitle} userProfile={userProfile} cartCount={cartCount} />
            <div className="flex-1 flex flex-col container mx-auto px-4 lg:px-2 max-w-[1400px] w-full md:pt-10 pb-20 mt-[70px] lg:mt-[108px] relative overflow-hidden">
                <AnimatePresence initial={false} mode="wait">
                    {activeOrderId && activeOrder ? (
                        <MyOrderDetailPage key="details" order={activeOrder} onBack={handleCloseDetails} />
                    ) : loadingDetailId ? (
                        <div key="detail-loading" className="flex-1 flex items-center justify-center py-24">
                            <ThreeDotsLoader />
                        </div>
                    ) : (
                        <motion.div
                            key="list"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="flex flex-col flex-1 w-full"
                        >
                            {/* Header */}
                            <div className="hidden lg:block items-center mb-8">
                                <div>
                                    <h1 className="text-2xl font-bold text-brand-dark dark:text-dark-heading flex items-center gap-2">
                                        Meus Pedidos
                                    </h1>
                                    <p className="text-md text-brand-inactive-text dark:text-dark-body mt-1">Acompanhe o status das suas compras</p>
                                </div>
                            </div>

                            {/* Tabs */}
                            <div>
                                <Tabs value={activeTab} onValueChange={(v) => { void handleTabChange(v); }} className="w-full">
                                    <TabsList className="mb-6 px-0">
                                        <TabsTrigger value="todos">
                                            Todos <span className="ml-1.5 text-xs font-normal">({tabCounts.todos})</span>
                                        </TabsTrigger>
                                        <TabsTrigger value="pending">
                                            Pendentes <span className="ml-1.5 text-xs font-normal">({tabCounts.pending})</span>
                                        </TabsTrigger>
                                        <TabsTrigger value="in_progress">
                                            Em andamento <span className="ml-1.5 text-xs font-normal">({tabCounts.in_progress})</span>
                                        </TabsTrigger>
                                        <TabsTrigger value="completed">
                                            Concluídos <span className="ml-1.5 text-xs font-normal">({tabCounts.completed})</span>
                                        </TabsTrigger>
                                        <TabsTrigger value="cancelled">
                                            Cancelados <span className="ml-1.5 text-xs font-normal">({tabCounts.cancelled})</span>
                                        </TabsTrigger>
                                    </TabsList>
                                </Tabs>
                            </div>

                            {/* Search & Filters Bar */}
                            {(tabCounts.todos > 0 || (orders && orders.length > 0)) && (
                                <div className="flex items-center gap-3 mb-6">
                                    <div className="relative flex-1 max-w-md">
                                        <Input
                                            label=""
                                            name="orderSearchQuery"
                                            placeholder="Buscar nos pedidos..."
                                            value={searchInput}
                                            onChange={(e) => handleSearchChange(e.target.value)}
                                            prefix={<SearchIcon size={18} className="text-brand-inactive-text dark:text-dark-body" />}
                                            className="mb-0"
                                            variant="full-rounded"
                                        />
                                    </div>

                                    <Button
                                        onClick={() => setIsFiltersOpen(true)}
                                        variant="outline"
                                        className="flex items-center gap-2 w-fit"
                                        leftIcon={<FilterIcon size={16} />}
                                    >
                                        Filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ""}
                                    </Button>
                                </div>
                            )}

                            <div className="flex-1">
                                {paginatedOrders && paginatedOrders.length > 0 ? (
                                    <div className="grid grid-cols-1 gap-6 items-start w-full">
                                        <BatchOrderStatusSyncOnLoad orders={orders} />
                                        {paginatedOrders.map((order: any) => {
                                            const carrierShipment = getOutboundCarrierShipment(order);
                                            const orderIsCarrier = Boolean(carrierShipment) || order?.delivery_breakdown?.source === "superfrete";
                                            const stageInfo = getOrderStageInfo(order);
                                            const baseStatusConfig = stageInfo
                                                ? {
                                                    ...getStatusConfig(order.situation),
                                                    label: stageInfo.label,
                                                    color: getOrderStageTextColorClass(stageInfo.tone),
                                                }
                                                : getStatusConfig(order.situation);
                                            const shipmentBadge = orderIsCarrier && carrierShipment && CARRIER_BADGE_SITUATIONS.includes(order.situation)
                                                ? CARRIER_SHIPMENT_BADGES[carrierShipment.status]
                                                : undefined;
                                            const statusConfig = shipmentBadge ? { ...baseStatusConfig, ...shipmentBadge } : baseStatusConfig;
                                            const StatusIcon = statusConfig.icon;
                                            const storeObj = Array.isArray(order.stores) ? order.stores[0] : order.stores;
                                            const sellerName = storeObj?.name || "Loja Parceira";
                                            const storeImage = storeObj?.logo_url
                                                ? getR2ImageUrl(storeObj.logo_url)
                                                : "/images/Placeholder.png";

                                            const orderItems = order.order_items || [];
                                            const isCollapsedItems = orderItems.length > COLLAPSED_ITEMS_TRIGGER;
                                            const visibleOrderItems = isCollapsedItems
                                                ? orderItems.slice(0, COLLAPSED_ITEMS_VISIBLE)
                                                : orderItems;
                                            const hiddenOrderItems = isCollapsedItems
                                                ? orderItems.slice(COLLAPSED_ITEMS_VISIBLE)
                                                : [];
                                            // 5 a 8 itens: mostra todas as miniaturas restantes (até 4).
                                            // 9+ itens: mostra 3 miniaturas + célula "+N" com o restante.
                                            const hiddenPreviewCount = hiddenOrderItems.length > COLLAPSED_ITEMS_PREVIEW_MAX
                                                ? COLLAPSED_ITEMS_PREVIEW_MAX - 1
                                                : hiddenOrderItems.length;
                                            const hiddenPreviewItems = hiddenOrderItems.slice(0, hiddenPreviewCount);
                                            const hiddenOverflowCount = hiddenOrderItems.length - hiddenPreviewItems.length;
                                            const reviewableItems = orderItems.filter((item: any) => isOrderItemReviewable(item));
                                            const unreviewedItems = reviewableItems.filter((item: any) => !reviewedItemsSet.has(`${order.id}:${item.product_id || item.service_id}`));
                                            const isOrderFullyReviewed = reviewableItems.length > 0 && unreviewedItems.length === 0;

                                            const returnHistoryCount = Array.isArray(order.return_requests) ? order.return_requests.length : 0;

                                            return (
                                                <div
                                                    key={order.id}
                                                    onClick={(e) => handleCardClick(e, order.id, order.order_number)}
                                                    className="bg-white dark:bg-dark-surface rounded-[12px] border border-brand-border dark:border-dark-border overflow-hidden transition-all duration-200 cursor-pointer hover:shadow-md hover:border-brand-green dark:hover:border-brand-green w-full"
                                                >
                                                    {/* Batch sync handled at container level */}

                                                    {/* Card Header */}
                                                    <div className="px-6 py-4 flex flex-row items-center justify-between gap-4">
                                                        <div className="flex items-center gap-4">
                                                            {/* Seller Image */}
                                                            <img
                                                                src={storeImage}
                                                                alt={sellerName}
                                                                className="w-10 h-10 rounded-full object-cover border border-brand-border dark:border-dark-border bg-white"
                                                            />

                                                            <div>
                                                                {/* Store Name Top */}
                                                                <h3 className="text-sm font-bold text-brand-dark dark:text-dark-heading flex items-center gap-2">
                                                                    {sellerName}
                                                                    {isStoreDeleted(order) && (
                                                                        <Tooltip text="Este negócio não está mais na Dudit">
                                                                            <span className="w-2.5 h-2.5 rounded-full bg-brand-red shrink-0 inline-block align-middle cursor-help" />
                                                                        </Tooltip>
                                                                    )}
                                                                    {returnHistoryCount > 0 && (
                                                                        <Tooltip text="Possui histórico de trocas/devoluções">
                                                                            <Badge variant="purple" icon={<ReturnIcon />} className="scale-90 whitespace-nowrap" />
                                                                        </Tooltip>
                                                                    )}
                                                                </h3>
                                                                {/* Order ID & Date Bottom */}
                                                                <div className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5">
                                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                                        <span>Pedido #{order.order_number || order.id.slice(0, 8)}</span>
                                                                        {order.is_erp_order && (
                                                                            <Tooltip text="Pedido registrado pela loja">
                                                                                <Badge variant="gray" icon={null} className="scale-90 whitespace-nowrap">Via loja</Badge>
                                                                            </Tooltip>
                                                                        )}
                                                                        <span className="hidden lg:inline">•</span>
                                                                        <span className="hidden lg:inline">{formatFullDate(order.created_at)}</span>
                                                                    </div>
                                                                    <span className="block lg:hidden mt-0.5">{formatFullDate(order.created_at)}</span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Right side: Status as plain colored text */}
                                                        <div className={`flex items-center gap-1.5 text-xs font-bold ${statusConfig.color}`}>
                                                            <StatusIcon size={14} />
                                                            <span>{statusConfig.label}</span>
                                                        </div>
                                                    </div>

                                                    {/* Card Content */}
                                                    <div className="px-6 pb-6 pt-0">
                                                        <div className="h-px bg-brand-border dark:bg-dark-border w-full mb-6" />

                                                        {/* Items List */}
                                                        <div className="space-y-4">
                                                            {visibleOrderItems.map((item: any) => {
                                                                const { discountedPrice, hasItemDiscount, basePrice } = calculateDiscountedPrice(item, order);
                                                                const itemImage = getOrderItemThumbnail(item);

                                                                const isService = !!item.service_id || item.line_type === "service_booking";
                                                                const isPlan = !!item.recurring_plan_id || item.line_type === "subscription";

                                                                let itemUrl = "";
                                                                if (isService) {
                                                                    itemUrl = getServiceUrl({ ...item.services, id: item.service_id, short_id: item.services?.short_id }, storeObj || order.partners);
                                                                } else if (isPlan) {
                                                                    itemUrl = getPlanUrl({ ...item.recurring_plans, id: item.recurring_plan_id, short_id: item.recurring_plans?.short_id }, storeObj || order.partners);
                                                                } else if (item.product_id) {
                                                                    itemUrl = getProductUrl({ ...item.products, id: item.product_id, short_id: item.products?.short_id }, storeObj || order.partners);
                                                                }


                                                                const cardContent = (
                                                                    <>
                                                                        <div className="w-12 h-12 bg-white border border-brand-border dark:border-dark-border rounded-[8px] flex items-center justify-center shrink-0">
                                                                            <img
                                                                                src={itemImage}
                                                                                alt={item.products?.name || item.services?.name || item.product_name}
                                                                                loading="lazy"
                                                                                decoding="async"
                                                                                className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal rounded-[4px]"
                                                                            />
                                                                        </div>
                                                                        <div className="flex-1 min-w-0 flex flex-col justify-center">
                                                                            <div className="flex justify-between items-start">
                                                                                <div>
                                                                                    <h4 className="font-bold text-sm text-brand-dark dark:text-dark-heading mb-0.5 group-hover:text-brand-green transition-colors">
                                                                                        {item.is_gift && <span className="text-brand-green font-bold">[BRINDE] </span>}{item.products?.name || item.services?.name || item.product_name}
                                                                                    </h4>

                                                                                    {item.product_variants?.variant_name && (
                                                                                        <div className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5">
                                                                                            {item.product_variants.variant_name}
                                                                                        </div>
                                                                                    )}

                                                                                    {(() => {
                                                                                        const matchLine = Array.isArray(order.checkout_fulfillment?.lines)
                                                                                            ? order.checkout_fulfillment.lines.find((l: any) =>
                                                                                                (item.id && l.orderItemId === item.id) ||
                                                                                                (item.product_id && l.productId === item.product_id && (l.variantId || null) === (item.variant_id || null)) ||
                                                                                                (item.service_id && l.serviceId === item.service_id)
                                                                                            )
                                                                                            : null
                                                                                        const selectedAddons = item.booking_metadata?.selectedAddons || matchLine?.selectedAddons
                                                                                        if (!Array.isArray(selectedAddons) || selectedAddons.length === 0) return null

                                                                                        const groupsMap: Record<string, any[]> = {}
                                                                                        selectedAddons.forEach((a: any) => {
                                                                                            const gTitle = a.groupTitle || (selectedAddons.length === 1 ? "Complemento" : "Complementos")
                                                                                            if (!groupsMap[gTitle]) groupsMap[gTitle] = []
                                                                                            groupsMap[gTitle].push(a)
                                                                                        })

                                                                                        return Object.entries(groupsMap).map(([title, groupList], gIdx) => (
                                                                                            <div key={gIdx} className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5">
                                                                                                {title}: <span className="font-medium text-brand-dark dark:text-dark-heading">{groupList.map((a: any) => `${a.optionName || a.name || a.title || "Adicional"}${(Number(a.price) || 0) > 0 ? ` (+${formatCurrency(Number(a.price))})` : ""}`).join(", ")}</span>
                                                                                            </div>
                                                                                        ))
                                                                                    })()}

                                                                                    <div className="flex items-center gap-2 text-xs mt-1">
                                                                                        <span className="text-brand-inactive-text dark:text-dark-body">{formatProductQuantity(item.quantity, item.products?.unit)}</span>
                                                                                        <span className="text-brand-border dark:text-dark-border">|</span>
                                                                                        <span className="font-medium text-brand-dark dark:text-dark-heading">
                                                                                            {(() => {
                                                                                                const basePrice = Number(item.product_price || 0)
                                                                                                if (item.is_gift) {
                                                                                                    return (
                                                                                                        <span className="flex items-center gap-1.5 inline-flex">
                                                                                                            <span className="text-xs text-brand-inactive-text dark:text-dark-body line-through font-normal">{formatCurrency(item.original_price || 0)}</span>
                                                                                                            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">Grátis</span>
                                                                                                        </span>
                                                                                                    )
                                                                                                }
                                                                                                if (hasItemDiscount && Math.abs(basePrice - discountedPrice) > 0.005) {
                                                                                                    return (
                                                                                                        <span className="flex items-center gap-1.5 inline-flex">
                                                                                                            <span className="text-xs text-brand-inactive-text dark:text-dark-body line-through font-normal">{formatProductUnitPrice(basePrice, item.products?.unit)}</span>
                                                                                                            <span className="text-xs font-bold text-brand-dark dark:text-dark-heading">{formatProductUnitPrice(discountedPrice, item.products?.unit)}</span>
                                                                                                        </span>
                                                                                                    )
                                                                                                }
                                                                                                return formatProductUnitPrice(basePrice, item.products?.unit)
                                                                                            })()}
                                                                                        </span>
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    </>
                                                                );

                                                                if (!itemUrl) {
                                                                    return (
                                                                        <div key={item.id} className="flex gap-4 p-2 -mx-2 rounded-lg transition-colors">
                                                                            {cardContent}
                                                                        </div>
                                                                    );
                                                                }

                                                                return (
                                                                    <Link href={itemUrl} prefetch={true} key={item.id} className="flex gap-4 cursor-pointer hover:bg-gray-50 dark:hover:bg-zinc-800/50 p-2 -mx-2 rounded-lg transition-colors group">
                                                                        {cardContent}
                                                                    </Link>
                                                                );
                                                            })}

                                                            {/* Itens restantes colapsados em um card com miniaturas */}
                                                            {isCollapsedItems && (
                                                                <div
                                                                    className="flex gap-4 p-2 -mx-2 rounded-lg transition-colors hover:bg-gray-50 dark:hover:bg-zinc-800/50"
                                                                    aria-label={`Ver todos os ${orderItems.length} itens do pedido`}
                                                                >
                                                                    <div className="w-12 h-12 shrink-0 rounded-[8px] border border-brand-border dark:border-dark-border bg-white dark:bg-zinc-800 p-0.5 grid grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden">
                                                                        {hiddenPreviewItems.map((hiddenItem: any, hiddenIndex: number) => (
                                                                            <div
                                                                                key={hiddenItem.id || hiddenIndex}
                                                                                className="rounded-[3px] overflow-hidden flex items-center justify-center bg-white dark:bg-zinc-900"
                                                                            >
                                                                                <img
                                                                                    src={getOrderItemThumbnail(hiddenItem)}
                                                                                    alt={getOrderItemDisplayName(hiddenItem)}
                                                                                    loading="lazy"
                                                                                    decoding="async"
                                                                                    className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal"
                                                                                />
                                                                            </div>
                                                                        ))}
                                                                        {hiddenOverflowCount > 0 && (
                                                                            <div className="rounded-[3px] bg-brand-green/10 dark:bg-brand-green/20 flex items-center justify-center">
                                                                                <span className="text-[10px] font-bold text-brand-green leading-none">+{hiddenOverflowCount}</span>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                    <div className="flex-1 min-w-0 flex flex-col justify-center">
                                                                        <h4 className="font-bold text-sm text-brand-dark dark:text-dark-heading mb-0.5">
                                                                            +{hiddenOrderItems.length} {hiddenOrderItems.length === 1 ? "item" : "itens"}
                                                                        </h4>
                                                                        <span className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                                            Ver todos os {orderItems.length} itens do pedido
                                                                        </span>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* Actions Footer */}
                                                        <div className="flex flex-row justify-between items-center gap-4 mt-8 pt-6 border-t border-brand-border dark:border-dark-border w-full flex-wrap">
                                                            {/* Left Side: Total Amount */}
                                                            <div className="flex flex-col">
                                                                <span className="text-xs text-brand-inactive-text dark:text-dark-body">Total</span>
                                                                <span className="text-base font-bold text-brand-dark dark:text-dark-heading">
                                                                    {formatCurrency(order.total_amount)}
                                                                </span>
                                                            </div>

                                                            {/* Right Side: Actions */}
                                                            <div className="flex flex-row items-center flex-wrap justify-end gap-3">
                                                                {isOrderFullyReviewed && (
                                                                    <span className="text-xs sm:text-sm font-medium text-brand-green flex items-center gap-1.5">
                                                                        <CheckCircleIcon size={16} /> Pedido avaliado
                                                                    </span>
                                                                )}

                                                                {order.situation === 'paid' && !order.is_erp_order && !isOrderFullyReviewed && reviewableItems.length > 0 && (
                                                                    <ReviewButton
                                                                        orderId={order.id}
                                                                        partnerId={order.partner_id}
                                                                        storeId={order.store_id}
                                                                        items={order.order_items}
                                                                        userId={userId}
                                                                        reviewedItemsSet={reviewedItemsSet}
                                                                    />
                                                                )}

                                                                <Button
                                                                    onClick={() => handleOpenDetails(order.id, order.order_number)}
                                                                    variant="outline"
                                                                    className="w-auto"
                                                                >
                                                                    Ver detalhes
                                                                </Button>

                                                                {(order.situation === 'pending' || order.situation === 'payment_failed') &&
                                                                    !order.is_erp_order &&
                                                                    !order.recurring_subscription_id &&
                                                                    !(order.order_items || []).some((item: any) => item.line_type === 'subscription' || Boolean(item.recurring_plan_id)) && (
                                                                        <div className="w-auto">
                                                                            <OrderRetryPayment
                                                                                orderId={order.id}
                                                                                amount={order.total_amount}
                                                                                status={order.situation}
                                                                                paymentProvider={order.payment_provider}
                                                                                orderNumber={order.order_number}
                                                                            />
                                                                        </div>
                                                                    )}
                                                            </div>
                                                        </div>

                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="text-center flex flex-col items-center justify-center mb-6 py-12 w-full">
                                        <BatchOrderStatusSyncOnLoad orders={orders} />
                                        {orders && orders.length > 0 ? (
                                            <IconPlaceholder
                                                placeholderType="image"
                                                imageSrc="/images/mascots/NaoEncontrado.png"
                                                imageAlt="Nenhum pedido nesta categoria"
                                                title="Nenhum pedido encontrado"
                                                subtitle={
                                                    hasSearchOrFilter
                                                        ? "Nenhum pedido corresponde à busca ou aos filtros selecionados."
                                                        : "Você não tem nenhum pedido com esse status no momento."
                                                }
                                            />
                                        ) : (
                                            <IconPlaceholder
                                                placeholderType="image"
                                                imageSrc="/images/mascots/SemPedidos.png"
                                                imageAlt="Nenhum pacote a caminho ainda?"
                                                title="Sua lista de pedidos está vazia"
                                                subtitle="Que tal fazer sua primeira compra e ver o Dino entrar em ação?"
                                                itemButton={{
                                                    text: "Explorar agora",
                                                    action: "/"
                                                }}
                                            />
                                        )}
                                    </div>
                                )}
                            </div>

                            {(isLoadingPage || isSearchingServer) && paginatedOrders.length === 0 ? (
                                <div className="flex justify-center py-16">
                                    <ThreeDotsLoader />
                                </div>
                            ) : null}

                            {totalPages > 1 && (
                                <Pagination
                                    currentPage={currentPage}
                                    totalPages={totalPages}
                                    onPageChange={handlePageChange}
                                />
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Filters Modal */}
            <DefaultModal
                isOpen={isFiltersOpen}
                onClose={() => setIsFiltersOpen(false)}
                title="Filtros"
                maxWidth="md"
            >
                <div className="flex flex-col gap-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body mt-2">
                        Ordenar por
                    </span>
                    <OptionButtonList
                        options={ORDER_SORT_OPTIONS}
                        value={sortBy}
                        onChange={(value) => {
                            setSortBy(value);
                            setCurrentPage(1);
                        }}
                    />

                    <div className="h-px bg-brand-border dark:bg-dark-border my-2" />

                    <span className="text-xs font-bold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body mt-2">
                        Tipo de item
                    </span>
                    <OptionButtonList
                        options={ORDER_TYPE_OPTIONS}
                        value={typeFilter}
                        onChange={(value) => {
                            setTypeFilter(value);
                            setCurrentPage(1);
                        }}
                    />

                    {activeFiltersCount > 0 && (
                        <Button
                            onClick={clearFilters}
                            variant="outline"
                            className="w-full mt-4"
                        >
                            Limpar filtros
                        </Button>
                    )}
                </div>
            </DefaultModal>
        </>
    );
}
