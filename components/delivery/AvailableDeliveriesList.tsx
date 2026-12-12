"use client"

import React, { useEffect, useState, useMemo, useCallback, useRef } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence } from "framer-motion"
import { FadeIn } from "@/components/animations/FadeIn"
import { Button, IconPlaceholder, ThreeDotsLoader, Input } from "@/components/reusable"
import Pagination from "@/components/reusable/Pagination"
import {
    listAvailableDeliveryOffersAction,
    acceptDeliveryOfferAction,
    declineDeliveryOfferAction,
    getMyDeliveryAssignmentAction,
} from "@/app/actions/delivery-drivers"
import { toast } from "@/hooks/use-notification"
import {
    ReloadIcon,
    ArrowUpDownIcon,
    SearchIcon,
    GridIcon,
    ListIcon,
    XIcon,
} from "@/lib/icons"
import { useMediaQuery } from "@/components/erp/hooks"
import AvailableDeliveryGridCard from "./AvailableDeliveryGridCard"
import AvailableDeliveryListRow, { type AvailableDeliveryOffer } from "./AvailableDeliveryListRow"
import AvailableDeliveryDetail from "./AvailableDeliveryDetail"
import AvailableDeliveryMapLayout from "./AvailableDeliveryMapLayout"
import { triggerDriverLocationCapture } from "./DriverLocationBeacon"
import { useSupabase } from "@/providers/supabase-provider"
import { supabaseBrowser } from "@/lib/supabase/browser-client"

type SortKey = "order" | "partner" | "route" | "dest" | "fee"
type SortDirection = "asc" | "desc"

const ITEMS_PER_PAGE = 8

const FIXED_COLUMNS: { id: string; label: string; align: "left" | "center" | "right"; width: string }[] = [
    { id: "order", label: "Pedido", align: "left" as const, width: "160px" },
    { id: "partner", label: "Estabelecimento", align: "left" as const, width: "250px" },
    { id: "route", label: "Distância / Tempo", align: "left" as const, width: "190px" },
    { id: "dest", label: "Destino da Entrega", align: "left" as const, width: "230px" },
    { id: "fee", label: "Remuneração", align: "left" as const, width: "140px" },
    { id: "actions", label: "Ação", align: "right" as const, width: "130px" },
]

function playNewOfferSound() {
    try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext
        if (!AudioContextClass) return
        const ctx = new AudioContextClass()
        if (ctx.state === "suspended") {
            ctx.resume()
        }
        const now = ctx.currentTime

        // Primeiro tom (C5)
        const osc1 = ctx.createOscillator()
        const gain1 = ctx.createGain()
        osc1.type = "sine"
        osc1.frequency.setValueAtTime(523.25, now)
        gain1.gain.setValueAtTime(0.15, now)
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
        osc1.connect(gain1)
        gain1.connect(ctx.destination)
        osc1.start(now)
        osc1.stop(now + 0.22)

        // Segundo tom ascendente (G5 - aviso claro de nova corrida)
        const osc2 = ctx.createOscillator()
        const gain2 = ctx.createGain()
        osc2.type = "sine"
        osc2.frequency.setValueAtTime(783.99, now + 0.12)
        gain2.gain.setValueAtTime(0.2, now + 0.12)
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45)
        osc2.connect(gain2)
        gain2.connect(ctx.destination)
        osc2.start(now + 0.12)
        osc2.stop(now + 0.45)
    } catch {
        // Silencioso se áudio bloqueado pelo navegador
    }
}

export default function AvailableDeliveriesList() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const viewedId = searchParams?.get("view") || null
    const [viewedOffer, setViewedOffer] = useState<any | null>(null)
    const [isLoadingViewed, setIsLoadingViewed] = useState(false)

    const isTabletOrMobile = useMediaQuery("(max-width: 1023px)")
    const [search, setSearch] = useState("")
    const [viewMode, setViewMode] = useState<"list" | "grid">("list")
    const [currentPage, setCurrentPage] = useState(1)
    const [offers, setOffers] = useState<AvailableDeliveryOffer[]>([])
    const [isLoading, setIsLoading] = useState(true)
    const [isRefreshing, setIsRefreshing] = useState(false)
    const [acceptingId, setAcceptingId] = useState<string | null>(null)
    const [decliningId, setDecliningId] = useState<string | null>(null)
    const refreshCooldownRef = useRef(false)
    const [isCooldown, setIsCooldown] = useState(false)
    const knownOfferIdsRef = useRef<Set<string>>(new Set())
    const offersLoadInFlightRef = useRef(false)
    const refreshPendingRef = useRef(false)
    const pendingRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

    const openView = (id: string) => {
        router.push(`/entregadores/entregas-disponiveis?view=${id}`)
    }

    const closeView = () => {
        router.push("/entregadores/entregas-disponiveis")
    }

    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({
        key: "dest",
        direction: "desc",
    })

    const tableContainerRef = useRef<HTMLDivElement>(null)
    const [scrollState, setScrollState] = useState({ left: false, right: false })

    const handleScroll = useCallback(() => {
        if (!tableContainerRef.current) return
        const { scrollLeft, scrollWidth, clientWidth } = tableContainerRef.current
        setScrollState({
            left: scrollLeft > 0,
            right: scrollLeft < scrollWidth - clientWidth - 2,
        })
    }, [])

    // Graceful Supabase client acquisition
    let supabaseClient: any = null
    try {
        const ctx = useSupabase()
        supabaseClient = ctx.supabase
    } catch {
        supabaseClient = supabaseBrowser
    }

    const loadOffers = useCallback(async (isRefresh = false, force = false) => {
        if (isRefresh && !force && refreshCooldownRef.current) return
        if (offersLoadInFlightRef.current) {
            if (isRefresh) refreshPendingRef.current = true
            return
        }
        offersLoadInFlightRef.current = true

        if (isRefresh && !force) {
            setIsRefreshing(true)
            refreshCooldownRef.current = true
            setIsCooldown(true)
            setTimeout(() => { refreshCooldownRef.current = false; setIsCooldown(false) }, 5000)
        } else if (isRefresh) {
            setIsRefreshing(true)
        } else {
            setIsLoading(true)
        }

        try {
            const res = await listAvailableDeliveryOffersAction({ limit: 50 })
            if (res.success) {
                const incoming = res.items || []

                // Se for refresh e chegaram novos IDs, toca som de notificação
                if (isRefresh && knownOfferIdsRef.current.size > 0) {
                    const hasNew = incoming.some((item) => !knownOfferIdsRef.current.has(item.assignment_id || item.id))
                    if (hasNew) {
                        playNewOfferSound()
                        toast.info("Nova entrega disponível na sua região!")
                    }
                }
                knownOfferIdsRef.current = new Set(incoming.map((item) => item.assignment_id || item.id))
                setOffers(incoming)
            } else {
                toast.error(res.error || "Não foi possível carregar entregas disponíveis.")
            }
        } catch (e: any) {
            toast.error(e?.message || "Erro inesperado ao buscar ofertas.")
        } finally {
            offersLoadInFlightRef.current = false
            setIsLoading(false)
            setIsRefreshing(false)

            // Realtime can emit several changes while this request is running.
            // Collapse them into one follow-up fetch instead of overlapping calls.
            if (refreshPendingRef.current && pendingRefreshTimerRef.current === null) {
                refreshPendingRef.current = false
                pendingRefreshTimerRef.current = setTimeout(() => {
                    pendingRefreshTimerRef.current = null
                    void loadOffers(true, true)
                }, 400)
            }
        }
    }, [])

    useEffect(() => () => {
        if (pendingRefreshTimerRef.current) {
            clearTimeout(pendingRefreshTimerRef.current)
            pendingRefreshTimerRef.current = null
        }
    }, [])

    useEffect(() => {
        if (!viewedId) {
            setViewedOffer(null)
            return
        }

        // Prioriza sempre a oferta já sanitizada (LGPD) e enriquecida da lista de ofertas disponíveis
        const local = offers.find((it) => (it.assignment_id || it.id) === viewedId)
        if (local) {
            setViewedOffer(local)
            setIsLoadingViewed(false)
            return
        }

        // Caso acessado diretamente via URL antes da lista carregar, busca na lista de ofertas disponíveis
        let cancelled = false
        async function fetchOfferFromAvailableList() {
            setIsLoadingViewed(true)
            try {
                const res = await listAvailableDeliveryOffersAction({ limit: 100 })
                if (!cancelled && res.success) {
                    const match = (res.items || []).find((it: any) => (it.assignment_id || it.id) === viewedId)
                    if (match) {
                        setViewedOffer(match)
                    }
                }
            } catch (err) {
                console.error("Erro ao buscar detalhes da oferta disponível:", err)
            } finally {
                if (!cancelled) setIsLoadingViewed(false)
            }
        }
        void fetchOfferFromAvailableList()
        return () => {
            cancelled = true
        }
    }, [viewedId, offers])

    // 1. Initial load on mount
    useEffect(() => {
        void loadOffers()
    }, [loadOffers])

    // 2. Supabase Realtime: instant push notification (< 80ms) while tab is visible.
    // Pauses subscription when the tab is hidden to avoid keeping WAL polling alive when idle.
    useEffect(() => {
        if (!supabaseClient) return

        let debounceTimer: ReturnType<typeof setTimeout> | null = null
        let channel: ReturnType<typeof supabaseClient.channel> | null = null

        const unsubscribe = () => {
            if (debounceTimer) {
                clearTimeout(debounceTimer)
                debounceTimer = null
            }
            if (channel) {
                try {
                    supabaseClient.removeChannel(channel)
                } catch { }
                channel = null
            }
        }

        const subscribe = () => {
            if (channel || document.visibilityState !== "visible") return
            channel = supabaseClient
                .channel("realtime:delivery_assignments")
                .on(
                    "postgres_changes",
                    {
                        event: "*",
                        schema: "public",
                        table: "delivery_assignments",
                    },
                    () => {
                        if (debounceTimer) clearTimeout(debounceTimer)
                        debounceTimer = setTimeout(() => {
                            void loadOffers(true, true)
                        }, 400)
                    }
                )
                .subscribe()
        }

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                subscribe()
                void loadOffers(true, true)
            } else {
                unsubscribe()
            }
        }

        subscribe()
        document.addEventListener("visibilitychange", handleVisibilityChange)

        return () => {
            document.removeEventListener("visibilitychange", handleVisibilityChange)
            unsubscribe()
        }
    }, [supabaseClient, loadOffers])

    // 3. Fallback: slow 60s safety interval (only while tab is visible)
    useEffect(() => {
        const interval = setInterval(() => {
            if (document.visibilityState !== "visible") return
            void loadOffers(true, true)
        }, 60000)

        return () => {
            clearInterval(interval)
        }
    }, [loadOffers])

    const handleAccept = async (assignmentId: string) => {
        setAcceptingId(assignmentId)
        try {
            const res = await acceptDeliveryOfferAction(assignmentId)
            if (!res.success) {
                toast.error(res.error || "Não foi possível aceitar a entrega.")
                // Refresh list as it might have been taken
                void loadOffers(true)
                return
            }

            triggerDriverLocationCapture("accept")
            toast.success("Entrega aceita com sucesso! Redirecionando...")
            router.push(`/entregadores/entregas?view=${assignmentId}`)
        } catch (e: any) {
            toast.error(e?.message || "Erro ao aceitar entrega.")
        } finally {
            setAcceptingId(null)
        }
    }

    const handleDecline = async (assignmentId: string) => {
        const offer = offers.find((item) => (item.assignment_id || item.id) === assignmentId)
        setDecliningId(assignmentId)
        try {
            const result = await declineDeliveryOfferAction(assignmentId, offer?.offer_id || null)
            if (!result.success) {
                toast.error(result.error || "Não foi possível recusar a oferta.")
                return
            }
            toast.info(result.data?.cooldown_applied
                ? "Oferta recusada. Uma pausa temporária foi ativada após recusas consecutivas."
                : "Oferta recusada.")
            void loadOffers(true, true)
        } catch (error: any) {
            toast.error(error?.message || "Não foi possível recusar a oferta.")
        } finally {
            setDecliningId(null)
        }
    }

    // Filter by search
    const filteredOffers = useMemo(() => {
        if (!search.trim()) return offers
        const q = search.trim().toLowerCase()
        return offers.filter((item) => {
            const orderNum = String(item.order_number || item.order_id || "").toLowerCase()
            const store = String(item.store_name || item.partner_name || "").toLowerCase()
            const customer = String(item.customer_name || "").toLowerCase()
            const address = String(item.delivery_address || "").toLowerCase()
            const phone = String(item.customer_phone || "").replace(/\D/g, "")
            const qPhone = q.replace(/\D/g, "")

            const matchesText =
                orderNum.includes(q) ||
                store.includes(q) ||
                customer.includes(q) ||
                address.includes(q)
            const matchesPhone = qPhone && phone.includes(qPhone)

            return matchesText || matchesPhone
        })
    }, [offers, search])

    // Sorted offers
    const sortedOffers = useMemo(() => {
        const list = [...filteredOffers]
        const { key, direction } = sortConfig

        list.sort((a, b) => {
            let res = 0
            if (key === "dest") {
                const dateA = new Date(a.assigned_at || 0).getTime()
                const dateB = new Date(b.assigned_at || 0).getTime()
                res = dateA - dateB
            } else if (key === "route") {
                const distA = a.pickup_distance_km ?? 9999
                const distB = b.pickup_distance_km ?? 9999
                res = distA - distB
            } else if (key === "fee") {
                res = (a.delivery_fee || 0) - (b.delivery_fee || 0)
            } else if (key === "order") {
                const numA = Number(a.order_number) || 0
                const numB = Number(b.order_number) || 0
                res = numA - numB
            } else if (key === "partner") {
                res = String(a.store_name || a.partner_name || "").localeCompare(String(b.store_name || b.partner_name || ""))
            }
            return direction === "asc" ? res : -res
        })

        return list
    }, [filteredOffers, sortConfig])

    // Paginated slice
    const totalPages = Math.ceil(sortedOffers.length / ITEMS_PER_PAGE) || 1
    const paginatedOffers = useMemo(() => {
        const start = (currentPage - 1) * ITEMS_PER_PAGE
        return sortedOffers.slice(start, start + ITEMS_PER_PAGE)
    }, [sortedOffers, currentPage])

    const handleSort = (key: SortKey) => {
        setSortConfig((prev) => ({
            key,
            direction: prev.key === key && prev.direction === "asc" ? "desc" : "asc",
        }))
    }

    const hasAnyOffers = offers.length > 0
    const effectiveViewMode = isTabletOrMobile ? "grid" : viewMode

    if (viewedId) {
        if (isLoadingViewed && !viewedOffer) {
            return (
                <div className="w-full h-full flex items-center justify-center min-h-[400px]">
                    <ThreeDotsLoader />
                </div>
            )
        }

        if (viewedOffer) {
            return (
                <AvailableDeliveryDetail
                    offer={viewedOffer}
                    onBack={closeView}
                    onAccepted={() => {
                        router.push(`/entregadores/entregas?view=${viewedId}`)
                    }}
                />
            )
        }
    }

    return (
        <AvailableDeliveryMapLayout
            offers={sortedOffers}
            search={search}
            onSearch={(value) => { setSearch(value); setCurrentPage(1) }}
            onRefresh={() => loadOffers(true)}
            onAccept={handleAccept}
            onDecline={handleDecline}
            onView={(offer) => openView(offer.assignment_id || offer.id || "")}
            acceptingId={acceptingId}
            decliningId={decliningId}
            refreshing={isRefreshing || isLoading || isCooldown}
        />
    )

}
