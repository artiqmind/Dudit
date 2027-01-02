"use client"

import React, { useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { motion, AnimatePresence } from "framer-motion"
import { HorizontalCarousel, ItemCard, VitrineCard } from "./shared-components"
import { CommunityVideosCarousel } from "./CommunityVideosCarousel"
import { ExplorarViewControls } from "./ExplorarViewControls"
import { ExplorarMobileControls } from "./ExplorarMobileControls"
import BottomSheet from "@/components/BottomSheet"
import { Button, FormSection, InfoCard } from "@/components/reusable"
import { CheckIcon, MapPinIcon, XIcon } from "@/lib/icons"
import { isStoreDeliveryActive } from "@/lib/services/location.service"
import type { LocationContext } from "@/lib/utils/location-label"
import type { ExploreMapStore } from "@/components/map/ExploreMapLibre"

const ExploreMapLibre = dynamic(
    () => import("@/components/map/ExploreMapLibre").then((m) => m.ExploreMapLibre),
    {
        ssr: false,
        loading: () => (
            <div className="w-full h-full min-h-[55vh] lg:min-h-0 rounded-2xl border border-brand-border dark:border-dark-border bg-brand-gray dark:bg-dark-surface animate-pulse flex items-center justify-center text-xs font-semibold text-brand-inactive-text">
                Carregando mapa...
            </div>
        ),
    }
)

type RadiusOption = 5 | 10 | 15 | 20
type DiscoveryFilter = "tudo" | "lojas" | "delivery" | "servicos" | "assinaturas"
type DiscoverySort = "relevancia" | "distancia" | "avaliacao"
type DesktopMapMode = "split" | "full" | "hidden"
type MobileSheetState = "collapsed" | "half" | "full"

const RADIUS_OPTIONS: RadiusOption[] = [5, 10, 15, 20]

const FILTER_LABELS: Record<DiscoveryFilter, string> = {
    tudo: "Tudo",
    lojas: "Lojas",
    delivery: "Delivery",
    servicos: "Serviços",
    assinaturas: "Assinaturas",
}

const SORT_OPTIONS: Array<{ id: DiscoverySort; label: string }> = [
    { id: "relevancia", label: "Mais relevantes" },
    { id: "distancia", label: "Mais próximos" },
    { id: "avaliacao", label: "Melhor avaliados" },
]

// Mesma curva spring do BottomSheet nativo da Dudit
const SHEET_SPRING = {
    type: "spring" as const,
    stiffness: 260,
    damping: 30,
}

const SMOOTH_TWEEN = {
    duration: 0.28,
    ease: [0.22, 1, 0.36, 1] as const,
}

interface ExploreDiscoveryClientProps {
    citySlug: string
    cityDisplay: string
    centerCoords: { lat: number; lng: number } | null
    stores: any[]
    items: any[]
    services: any[]
    plans: any[]
    communityVideos: any[]
    locationContext: LocationContext | null
    categoriesSlot?: React.ReactNode
}

export function ExploreDiscoveryClient({
    citySlug,
    cityDisplay,
    centerCoords,
    stores,
    items,
    services,
    plans,
    communityVideos,
    locationContext,
    categoriesSlot,
}: ExploreDiscoveryClientProps) {
    const [radiusKm, setRadiusKm] = useState<RadiusOption>(10)
    const [activeFilter, setActiveFilter] = useState<DiscoveryFilter>("tudo")
    const [sortBy, setSortBy] = useState<DiscoverySort>("relevancia")
    const [desktopMapMode, setDesktopMapMode] = useState<DesktopMapMode>("split")
    const [mobileSheet, setMobileSheet] = useState<MobileSheetState>("half")
    const [selectedMapStore, setSelectedMapStore] = useState<ExploreMapStore | null>(null)
    const [isFiltersOpen, setIsFiltersOpen] = useState(false)
    const [isSortOpen, setIsSortOpen] = useState(false)
    const touchStartYRef = useRef<number | null>(null)

    const hasPlans = plans.length > 0
    const hasCoords = Boolean(centerCoords?.lat && centerCoords?.lng)

    const withinRadius = (item: any) => {
        if (!hasCoords) return true
        const d = item?.distance_km ?? item?.partners?.distance_km
        if (typeof d !== "number" || !Number.isFinite(d)) return true
        return d <= radiusKm
    }

    const sortList = <T extends Record<string, any>>(list: T[]): T[] => {
        if (sortBy === "relevancia") return list
        return [...list].sort((a, b) => {
            if (sortBy === "distancia") {
                const da = a?.distance_km ?? a?.partners?.distance_km ?? Number.POSITIVE_INFINITY
                const db = b?.distance_km ?? b?.partners?.distance_km ?? Number.POSITIVE_INFINITY
                return Number(da) - Number(db)
            }
            const ra = Number(a?.rating ?? a?.partners?.rating ?? 0)
            const rb = Number(b?.rating ?? b?.partners?.rating ?? 0)
            return rb - ra
        })
    }

    const filteredStores = useMemo(() => {
        const list = stores.filter((store) => {
            if (!withinRadius(store)) return false
            if (activeFilter === "delivery") {
                return isStoreDeliveryActive(store?.delivery_settings ?? store?.partners?.delivery_settings)
            }
            if (activeFilter === "servicos") {
                return Boolean(store?.has_services || store?.type === "services_only")
            }
            return true
        })
        return sortList(list)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stores, radiusKm, activeFilter, sortBy, hasCoords])

    const filteredItems = useMemo(() => {
        if (activeFilter === "lojas" || activeFilter === "servicos" || activeFilter === "assinaturas") return []
        const list = items.filter((item) => {
            if (!withinRadius(item)) return false
            if (activeFilter === "delivery") {
                return isStoreDeliveryActive(item?.delivery_settings ?? item?.partners?.delivery_settings)
            }
            return true
        })
        return sortList(list)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items, radiusKm, activeFilter, sortBy, hasCoords])

    const filteredServices = useMemo(() => {
        if (activeFilter === "lojas" || activeFilter === "delivery" || activeFilter === "assinaturas") return []
        return sortList(services.filter((item) => withinRadius(item)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [services, radiusKm, activeFilter, sortBy, hasCoords])

    const filteredPlans = useMemo(() => {
        if (!hasPlans) return []
        if (activeFilter !== "tudo" && activeFilter !== "assinaturas") return []
        return sortList(plans.filter((item) => withinRadius(item)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [plans, radiusKm, activeFilter, sortBy, hasCoords, hasPlans])

    const mapStores = useMemo<ExploreMapStore[]>(() => {
        return filteredStores
            .map((store) => {
                const rawP = Array.isArray(store?.partners) ? store.partners[0] : store?.partners
                const lat = Number(store?.latitude ?? rawP?.latitude)
                const lng = Number(store?.longitude ?? rawP?.longitude)
                if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
                return {
                    id: String(store.id),
                    name: store.name || store.store_name || "Loja",
                    logo_url: store.logo_url || store.store_image_url || rawP?.store_image_url || null,
                    latitude: lat,
                    longitude: lng,
                    rating: store.rating ?? null,
                    category: store.category ?? null,
                    distance_km: typeof store.distance_km === "number" ? store.distance_km : null,
                    raw: store,
                }
            })
            .filter(Boolean) as ExploreMapStore[]
    }, [filteredStores])

    const filterPills: Array<{ id: DiscoveryFilter; label: string }> = [
        { id: "tudo", label: "Tudo" },
        { id: "lojas", label: "Lojas" },
        { id: "delivery", label: "Delivery" },
        { id: "servicos", label: "Serviços" },
        ...(hasPlans ? [{ id: "assinaturas" as const, label: "Assinaturas" }] : []),
    ]

    const activeFilterChips = useMemo(() => {
        const chips: Array<{ key: string; label: string; value: string; onRemove: () => void }> = []
        if (activeFilter !== "tudo") {
            chips.push({
                key: "tipo",
                label: "Tipo",
                value: FILTER_LABELS[activeFilter],
                onRemove: () => {
                    setActiveFilter("tudo")
                    setSelectedMapStore(null)
                },
            })
        }
        if (hasCoords && radiusKm !== 10) {
            chips.push({
                key: "raio",
                label: "Raio",
                value: `Até ${radiusKm} km`,
                onRemove: () => {
                    setRadiusKm(10)
                    setSelectedMapStore(null)
                },
            })
        }
        if (sortBy !== "relevancia") {
            const sortLabel = SORT_OPTIONS.find((s) => s.id === sortBy)?.label || sortBy
            chips.push({
                key: "ordem",
                label: "Ordem",
                value: sortLabel,
                onRemove: () => setSortBy("relevancia"),
            })
        }
        return chips
    }, [activeFilter, radiusKm, sortBy, hasCoords])

    const activeFiltersCount = activeFilterChips.length

    const effectiveCenter = useMemo(() => {
        if (centerCoords) return centerCoords
        if (mapStores.length > 0) {
            return { lat: mapStores[0].latitude, lng: mapStores[0].longitude }
        }
        return { lat: -23.5505, lng: -46.6333 }
    }, [centerCoords, mapStores])

    const hasAnyResults =
        filteredStores.length > 0 ||
        filteredItems.length > 0 ||
        filteredServices.length > 0 ||
        filteredPlans.length > 0

    // Gestos de arrastar no bottom sheet mobile/tablet (estilo Airbnb)
    const handleSheetTouchStart = (e: React.TouchEvent) => {
        touchStartYRef.current = e.touches[0]?.clientY ?? null
    }

    const handleSheetTouchEnd = (e: React.TouchEvent) => {
        if (touchStartYRef.current == null) return
        const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current
        const deltaY = endY - touchStartYRef.current
        touchStartYRef.current = null

        if (Math.abs(deltaY) < 35) return
        if (deltaY < 0) {
            setMobileSheet((prev) => (prev === "collapsed" ? "half" : "full"))
        } else {
            setMobileSheet((prev) => (prev === "full" ? "half" : "collapsed"))
        }
    }

    const cycleMobileSheet = () => {
        setMobileSheet((prev) => {
            if (prev === "collapsed") return "half"
            if (prev === "half") return "full"
            return "half"
        })
    }

    const optionRowClass = (selected: boolean) =>
        `w-full flex items-center justify-between px-4 py-3 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
            selected
                ? "border-brand-green bg-brand-green/5 text-brand-dark dark:text-dark-heading font-bold"
                : "border-brand-border dark:border-dark-border text-brand-dark dark:text-dark-heading hover:bg-brand-gray dark:hover:bg-dark-border/30"
        }`

    const discoveryFeedContent = (
        <div className="space-y-8 min-w-0">
            {/* 1. Vídeos da Comunidade */}
            {communityVideos.length > 0 && activeFilter === "tudo" && (
                <CommunityVideosCarousel
                    videos={communityVideos}
                    citySlug={citySlug}
                />
            )}

            {/* 2. Lojas perto de você */}
            {filteredStores.length > 0 && (
                <FormSection
                    title={citySlug === "brasil" ? "Lojas em destaque" : `Lojas perto de você (${filteredStores.length})`}
                    hasSeparator
                >
                    <div
                        className={`grid gap-4 ${
                            desktopMapMode === "hidden"
                                ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                                : "grid-cols-1 sm:grid-cols-2"
                        }`}
                    >
                        {filteredStores.slice(0, 12).map((store: any) => (
                            <VitrineCard
                                key={store.id}
                                vitrine={store}
                                userCoords={centerCoords}
                                locationContext={locationContext}
                                className="w-full"
                                showOpenStatus={activeFilter === "delivery"}
                            />
                        ))}
                    </div>
                </FormSection>
            )}

            {/* 3. Assinaturas (só aparece quando existir pelo menos 1 ativa) */}
            {filteredPlans.length > 0 && (
                <HorizontalCarousel
                    title="Assinaturas e clubes"
                    items={filteredPlans}
                    seeAllHref={`/explorar/${citySlug}?type=planos`}
                    renderItem={(item: any) => (
                        <ItemCard
                            product={item}
                            userCoords={centerCoords}
                            locationContext={locationContext}
                            className="w-full"
                        />
                    )}
                    itemWidthClass="w-[150px] md:w-[200px]"
                />
            )}

            {/* 4. Produtos em destaque perto de você */}
            {filteredItems.length > 0 && (
                <HorizontalCarousel
                    title={activeFilter === "delivery" ? "Delivery perto de você" : "Destaques perto de você"}
                    items={filteredItems}
                    seeAllHref={activeFilter === "delivery" ? `/delivery/${citySlug}` : "/produtos"}
                    renderItem={(item: any) => (
                        <ItemCard
                            product={item}
                            userCoords={centerCoords}
                            locationContext={locationContext}
                            className="w-full"
                        />
                    )}
                    itemWidthClass="w-[150px] md:w-[200px]"
                />
            )}

            {/* 5. Serviços perto de você */}
            {filteredServices.length > 0 && (
                <HorizontalCarousel
                    title="Serviços perto de você"
                    items={filteredServices}
                    seeAllHref={`/servicos/${citySlug}`}
                    renderItem={(item: any) => (
                        <ItemCard
                            product={item}
                            userCoords={centerCoords}
                            locationContext={locationContext}
                            className="w-full"
                        />
                    )}
                    itemWidthClass="w-[150px] md:w-[200px]"
                />
            )}

            {!hasAnyResults && (
                <InfoCard
                    color="gray"
                    title={`Nada encontrado em até ${radiusKm} km com esse filtro`}
                    message={radiusKm < 20
                        ? "Tente aumentar o raio nos filtros para 15 km ou 20 km, ou limpe o filtro selecionado."
                        : "Explore as categorias abaixo ou navegue por Produtos em todo o Brasil."}
                    rightElement={
                        radiusKm < 20 ? (
                            <Button size="sm" onClick={() => setRadiusKm(20)}>
                                Aumentar para 20 km
                            </Button>
                        ) : (
                            <Button size="sm" onClick={() => setActiveFilter("tudo")}>
                                Ver tudo
                            </Button>
                        )
                    }
                />
            )}

            {/* Categorias e estados (SEO + navegação) */}
            {categoriesSlot && (
                <div className="space-y-8 pt-2">
                    {categoriesSlot}
                </div>
            )}
        </div>
    )

    // Card limpo da loja selecionada: sem cabeçalho "Loja selecionada", botão filled no canto do banner
    const renderSelectedStoreOverlay = (positionClass: string) => (
        <AnimatePresence>
            {selectedMapStore && (
                <motion.div
                    key={selectedMapStore.id}
                    initial={{ opacity: 0, y: 18, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 14, scale: 0.97 }}
                    transition={SMOOTH_TWEEN}
                    className={`${positionClass} z-30 bg-white dark:bg-dark-surface rounded-2xl p-2.5 shadow-xl border border-brand-border dark:border-dark-border`}
                >
                    <div className="relative">
                        <Button
                            variant="filled"
                            size="icon"
                            onClick={(e) => {
                                e.stopPropagation()
                                setSelectedMapStore(null)
                            }}
                            aria-label="Fechar"
                            className="!absolute top-2 right-2 z-20 !w-7 !h-7 shadow-md"
                        >
                            <XIcon size={14} strokeWidth={2.5} />
                        </Button>
                        <VitrineCard
                            vitrine={selectedMapStore.raw}
                            userCoords={centerCoords}
                            locationContext={locationContext}
                            className="w-full"
                            showOpenStatus={true}
                        />
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    )

    const summaryCountLabel = filteredStores.length === 1
        ? `1 loja em ${cityDisplay}`
        : `${filteredStores.length} lojas em ${cityDisplay}`

    return (
        <section className="flex flex-col bg-white dark:bg-dark-background w-full overflow-x-clip">
            {/* ==================== DESKTOP (lg+): Split / Fullscreen / Hidden com transições suaves ==================== */}
            <div className="hidden lg:flex w-full min-h-[calc(100dvh-108px)] relative">
                {/* Painel da Lista (some suavemente no modo fullscreen) */}
                <motion.div
                    initial={false}
                    animate={{
                        width: desktopMapMode === "full" ? "0%" : desktopMapMode === "hidden" ? "100%" : "50%",
                        opacity: desktopMapMode === "full" ? 0 : 1,
                    }}
                    transition={SMOOTH_TWEEN}
                    className={`min-w-0 overflow-x-hidden ${
                        desktopMapMode === "full" ? "pointer-events-none overflow-hidden" : ""
                    } ${desktopMapMode === "split" ? "border-r border-brand-border dark:border-dark-border" : ""}`}
                >
                    <div className={`${desktopMapMode === "hidden" ? "mx-auto max-w-[1400px]" : ""} px-6 py-5 pb-20 space-y-6 min-w-0`}>
                        <FormSection
                            title={citySlug === "brasil" ? "Explorar na Dudit" : `Explorar em ${cityDisplay}`}
                            description="Descubra lojas, vídeos, produtos e serviços perto de você."
                        >
                            <ExplorarViewControls
                                onOpenFilters={() => setIsFiltersOpen(true)}
                                onOpenSort={() => setIsSortOpen(true)}
                                hasActiveFilters={activeFiltersCount > 0}
                                activeFilterChips={activeFilterChips}
                            />
                        </FormSection>

                        {discoveryFeedContent}
                    </div>
                </motion.div>

                {/* Painel do Mapa (expande suavemente de 50% para 100% ou recolhe para 0%) */}
                <motion.div
                    initial={false}
                    animate={{
                        width: desktopMapMode === "hidden" ? "0%" : desktopMapMode === "full" ? "100%" : "50%",
                        opacity: desktopMapMode === "hidden" ? 0 : 1,
                    }}
                    transition={SMOOTH_TWEEN}
                    className={`sticky top-[108px] h-[calc(100dvh-108px)] bg-brand-gray dark:bg-dark-border/20 overflow-hidden ${
                        desktopMapMode === "hidden" ? "pointer-events-none p-0" : "p-3"
                    }`}
                >
                    <div className="relative w-full h-full">
                        {desktopMapMode === "full" && (
                            <motion.div
                                initial={{ opacity: 0, y: -8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={SMOOTH_TWEEN}
                                className="absolute top-3 left-3 z-20 flex items-center gap-2"
                            >
                                <Button
                                    variant="filled"
                                    size="sm"
                                    onClick={() => setIsFiltersOpen(true)}
                                    className="rounded-full shadow-md"
                                >
                                    Filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ""}
                                </Button>
                            </motion.div>
                        )}
                        <ExploreMapLibre
                            centerLat={effectiveCenter.lat}
                            centerLng={effectiveCenter.lng}
                            stores={mapStores}
                            selectedStoreId={selectedMapStore?.id ?? null}
                            onSelectStore={setSelectedMapStore}
                            radiusKm={radiusKm}
                            className="h-full"
                            isExpanded={desktopMapMode === "full"}
                            onToggleExpand={() => setDesktopMapMode((prev) => (prev === "full" ? "split" : "full"))}
                            onHideMap={() => setDesktopMapMode("hidden")}
                        />
                        {renderSelectedStoreOverlay("absolute bottom-5 left-4 w-[340px]")}
                    </div>
                </motion.div>

                {/* Botão flutuante estilo Airbnb quando o mapa está oculto */}
                <AnimatePresence>
                    {desktopMapMode === "hidden" && (
                        <motion.button
                            type="button"
                            initial={{ opacity: 0, y: 20, scale: 0.94 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 20, scale: 0.94 }}
                            transition={SHEET_SPRING}
                            onClick={() => setDesktopMapMode("split")}
                            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-brand-dark text-white dark:bg-brand-green dark:text-brand-dark text-sm font-bold shadow-[0_6px_20px_rgba(0,0,0,0.22)] hover:scale-105 transition-transform cursor-pointer"
                        >
                            <span>Mostrar mapa</span>
                            <MapPinIcon size={16} />
                        </motion.button>
                    )}
                </AnimatePresence>
            </div>

            {/* ==================== MOBILE & TABLET (< lg): ExplorarMobileControls + Mapa + Sheet com Spring ==================== */}
            <div className="lg:hidden relative w-full">
                {/* Controles nativos de Filtros e Ordenar (mesmo padrão de Delivery/Produtos/Serviços) */}
                <ExplorarMobileControls
                    activeFiltersCount={activeFiltersCount}
                    onOpenFilters={() => setIsFiltersOpen(true)}
                    onOpenSort={() => setIsSortOpen(true)}
                    isVisible={true}
                    reserveHeaderSpace={false}
                />

                <AnimatePresence mode="wait">
                    {mobileSheet === "full" ? (
                        <motion.div
                            key="mobile-full-list"
                            initial={{ opacity: 0, y: 24 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 24 }}
                            transition={SHEET_SPRING}
                            className="min-w-0 overflow-x-hidden px-4 pt-14 pb-28 space-y-8"
                        >
                            <FormSection
                                title={citySlug === "brasil" ? "Explorar na Dudit" : `Explorar em ${cityDisplay}`}
                                description={summaryCountLabel}
                            >
                                <div />
                            </FormSection>

                            {discoveryFeedContent}

                            {/* Botão flutuante "Mapa" animado acima do menu inferior */}
                            <motion.button
                                type="button"
                                initial={{ opacity: 0, y: 16, scale: 0.92 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 16, scale: 0.92 }}
                                transition={SHEET_SPRING}
                                onClick={() => setMobileSheet("collapsed")}
                                className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-dark text-white dark:bg-brand-green dark:text-brand-dark text-sm font-bold shadow-[0_6px_20px_rgba(0,0,0,0.28)] active:scale-95 cursor-pointer"
                            >
                                <span>Mapa</span>
                                <MapPinIcon size={15} />
                            </motion.button>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="mobile-map-sheet"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={SMOOTH_TWEEN}
                            className="relative w-full h-[calc(100dvh-135px)] mt-12 overflow-hidden"
                        >
                            {/* Mapa ao fundo */}
                            <div className="absolute inset-0">
                                <ExploreMapLibre
                                    centerLat={effectiveCenter.lat}
                                    centerLng={effectiveCenter.lng}
                                    stores={mapStores}
                                    selectedStoreId={selectedMapStore?.id ?? null}
                                    onSelectStore={(store) => {
                                        setSelectedMapStore(store)
                                        setMobileSheet("collapsed")
                                    }}
                                    radiusKm={radiusKm}
                                    className="h-full rounded-none border-0"
                                />
                            </div>

                            {/* Card da loja selecionada acima do sheet colapsado */}
                            {mobileSheet === "collapsed" && renderSelectedStoreOverlay("absolute bottom-[78px] left-3 right-3")}

                            {/* Bottom Sheet arrastável com a mesma curva spring do BottomSheet nativo */}
                            <motion.div
                                initial={false}
                                animate={{
                                    height: mobileSheet === "collapsed" ? 68 : "58%",
                                }}
                                transition={SHEET_SPRING}
                                className="absolute inset-x-0 bottom-0 z-20 bg-white dark:bg-dark-surface rounded-t-3xl shadow-[0_-6px_24px_rgba(0,0,0,0.16)] border-t border-brand-border dark:border-dark-border flex flex-col overflow-hidden"
                            >
                                <div
                                    onTouchStart={handleSheetTouchStart}
                                    onTouchEnd={handleSheetTouchEnd}
                                    onClick={cycleMobileSheet}
                                    className="shrink-0 pt-3 pb-3 px-4 flex flex-col items-center cursor-grab active:cursor-grabbing select-none touch-none"
                                >
                                    <div className="w-10 h-1.5 rounded-full bg-gray-300 dark:bg-dark-border mb-2" />
                                    <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                                        {summaryCountLabel}
                                    </span>
                                </div>

                                {mobileSheet === "half" && (
                                    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pb-20">
                                        {discoveryFeedContent}
                                    </div>
                                )}
                            </motion.div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* BottomSheet nativo de Filtros (Tipo + Raio) */}
            <BottomSheet
                isOpen={isFiltersOpen}
                onClose={() => setIsFiltersOpen(false)}
                title="Filtros"
                footer={
                    <div className="flex items-center gap-3">
                        <Button
                            variant="outline"
                            onClick={() => {
                                setActiveFilter("tudo")
                                setRadiusKm(10)
                                setSelectedMapStore(null)
                            }}
                            className="flex-1"
                        >
                            Limpar
                        </Button>
                        <Button
                            onClick={() => setIsFiltersOpen(false)}
                            className="flex-1"
                        >
                            Ver resultados
                        </Button>
                    </div>
                }
            >
                <div className="space-y-6 pb-4">
                    <section>
                        <h4 className="mb-3 text-sm font-bold text-brand-dark dark:text-dark-heading">O que mostrar</h4>
                        <div className="space-y-2">
                            {filterPills.map((pill) => {
                                const selected = activeFilter === pill.id
                                return (
                                    <button
                                        key={pill.id}
                                        type="button"
                                        onClick={() => {
                                            setActiveFilter(pill.id)
                                            setSelectedMapStore(null)
                                        }}
                                        className={optionRowClass(selected)}
                                    >
                                        <span>{pill.label}</span>
                                        {selected && <CheckIcon size={16} className="text-brand-green" />}
                                    </button>
                                )
                            })}
                        </div>
                    </section>

                    {hasCoords && (
                        <section>
                            <h4 className="mb-3 text-sm font-bold text-brand-dark dark:text-dark-heading">Raio de distância</h4>
                            <div className="grid grid-cols-4 gap-2">
                                {RADIUS_OPTIONS.map((km) => {
                                    const selected = radiusKm === km
                                    return (
                                        <button
                                            key={km}
                                            type="button"
                                            onClick={() => {
                                                setRadiusKm(km)
                                                setSelectedMapStore(null)
                                            }}
                                            className={`py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                                                selected
                                                    ? "border-brand-green bg-brand-green/10 text-brand-dark dark:text-dark-heading"
                                                    : "border-brand-border dark:border-dark-border text-brand-inactive-text hover:text-brand-dark"
                                            }`}
                                        >
                                            Até {km} km
                                        </button>
                                    )
                                })}
                            </div>
                        </section>
                    )}
                </div>
            </BottomSheet>

            {/* BottomSheet nativo de Ordenar */}
            <BottomSheet
                isOpen={isSortOpen}
                onClose={() => setIsSortOpen(false)}
                title="Ordenar por"
            >
                <div className="space-y-2 pb-4">
                    {SORT_OPTIONS.map((opt) => {
                        const selected = sortBy === opt.id
                        return (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                    setSortBy(opt.id)
                                    setIsSortOpen(false)
                                }}
                                className={optionRowClass(selected)}
                            >
                                <span>{opt.label}</span>
                                {selected && <CheckIcon size={16} className="text-brand-green" />}
                            </button>
                        )
                    })}
                </div>
            </BottomSheet>
        </section>
    )
}
