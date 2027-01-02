"use client"

import React, { useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { motion, AnimatePresence } from "framer-motion"
import { HorizontalCarousel, ItemCard, VitrineCard } from "./shared-components"
import { CommunityVideosCarousel } from "./CommunityVideosCarousel"
import { ExplorarViewControls } from "./ExplorarViewControls"
import { ExplorarMobileControls } from "./ExplorarMobileControls"
import { ExplorarFiltersBottomSheet, type AppliedFilters } from "./ExplorarFiltersBottomSheet"
import { ExplorarSortBottomSheet } from "./ExplorarSortBottomSheet"
import {
    FALLBACK_CATEGORIES,
    FALLBACK_PARTNER_CATEGORIES,
    FALLBACK_SERVICE_CATEGORIES,
    type SortOption,
} from "./explorar-constants"
import { matchesDeliveryFilter, type DeliveryFilter } from "./explorar-filters"
import { Button, FormSection, InfoCard } from "@/components/reusable"
import { MapPinIcon, XIcon } from "@/lib/icons"
import { isStoreDeliveryActive } from "@/lib/services/location.service"
import type { LocationContext } from "@/lib/utils/location-label"
import type { ExploreMapStore } from "@/components/map/ExploreMapLibre"

const ExploreMapLibre = dynamic(
    () => import("@/components/map/ExploreMapLibre").then((m) => m.ExploreMapLibre),
    {
        ssr: false,
        loading: () => (
            <div className="w-full h-full min-h-[55vh] lg:min-h-0 rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-background animate-pulse flex items-center justify-center text-xs font-semibold text-brand-inactive-text">
                Carregando mapa...
            </div>
        ),
    }
)

type DesktopMapMode = "split" | "full" | "hidden"
type MobileSheetState = "collapsed" | "half" | "full"

const DISCOVERY_SORT_OPTIONS: { value: SortOption; label: string }[] = [
    { value: "relevancia", label: "Mais relevantes" },
    { value: "distancia", label: "Mais próximos" },
    { value: "avaliacao", label: "Melhor avaliados" },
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
    const [currentType, setCurrentType] = useState<string>("tudo")
    const [selectedCategories, setSelectedCategories] = useState<string[]>([])
    const [minPrice, setMinPrice] = useState<string | number>("")
    const [maxPrice, setMaxPrice] = useState<string | number>("")
    const [promoOn, setPromoOn] = useState(false)
    const [minRating, setMinRating] = useState<number | null>(null)
    const [deliveryFilter, setDeliveryFilter] = useState<DeliveryFilter>("")
    const [maxDistanceKm, setMaxDistanceKm] = useState<number | null>(10)
    const [sortBy, setSortBy] = useState<SortOption>("relevancia")
    const [desktopMapMode, setDesktopMapMode] = useState<DesktopMapMode>("split")
    const [mobileSheet, setMobileSheet] = useState<MobileSheetState>("half")
    const [selectedMapStore, setSelectedMapStore] = useState<ExploreMapStore | null>(null)
    const [isFiltersOpen, setIsFiltersOpen] = useState(false)
    const [isSortOpen, setIsSortOpen] = useState(false)
    const touchStartYRef = useRef<number | null>(null)

    const hasPlans = plans.length > 0
    const hasCoords = Boolean(centerCoords?.lat && centerCoords?.lng)
    const effectiveRadiusKm = maxDistanceKm ?? 10

    const typeOptions = useMemo(() => {
        const opts = [
            { value: "tudo", label: "Tudo" },
            { value: "vitrines", label: "Lojas" },
            { value: "produtos", label: "Produtos" },
            { value: "servicos", label: "Serviços" },
        ]
        if (hasPlans) opts.push({ value: "planos", label: "Assinaturas" })
        return opts
    }, [hasPlans])

    const withinRadius = (item: any) => {
        if (!hasCoords || !maxDistanceKm) return true
        const d = item?.distance_km ?? item?.partners?.distance_km
        if (typeof d !== "number" || !Number.isFinite(d)) return true
        return d <= maxDistanceKm
    }

    const matchesCommonItemFilters = (item: any) => {
        if (!withinRadius(item)) return false
        if (minRating && Number(item?.rating ?? item?.partners?.rating ?? 0) < minRating) return false
        if (deliveryFilter && !matchesDeliveryFilter(item, deliveryFilter)) return false
        if (promoOn && !(item?.originalPrice && Number(item.originalPrice) > Number(item.price))) return false
        const price = Number(item?.price ?? 0)
        if (minPrice !== "" && Number.isFinite(Number(minPrice)) && price < Number(minPrice)) return false
        if (maxPrice !== "" && Number.isFinite(Number(maxPrice)) && price > Number(maxPrice)) return false
        if (selectedCategories.length > 0) {
            const cat = String(item?.category || "").toLowerCase()
            if (!selectedCategories.some((c) => c.toLowerCase() === cat)) return false
        }
        return true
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
        if (currentType === "produtos" || currentType === "servicos" || currentType === "planos") {
            return []
        }
        const list = stores.filter((store) => {
            if (!withinRadius(store)) return false
            if (minRating && Number(store?.rating ?? 0) < minRating) return false
            if (deliveryFilter === "entrega") {
                return isStoreDeliveryActive(store?.delivery_settings ?? store?.partners?.delivery_settings)
            }
            if (selectedCategories.length > 0) {
                const cat = String(store?.category || "").toLowerCase()
                if (!selectedCategories.some((c) => c.toLowerCase() === cat)) return false
            }
            return true
        })
        return sortList(list)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stores, maxDistanceKm, currentType, minRating, deliveryFilter, selectedCategories, sortBy, hasCoords])

    const filteredItems = useMemo(() => {
        if (currentType === "vitrines" || currentType === "servicos" || currentType === "planos") return []
        return sortList(items.filter(matchesCommonItemFilters))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items, maxDistanceKm, currentType, minRating, deliveryFilter, promoOn, minPrice, maxPrice, selectedCategories, sortBy, hasCoords])

    const filteredServices = useMemo(() => {
        if (currentType === "vitrines" || currentType === "produtos" || currentType === "planos") return []
        return sortList(services.filter(matchesCommonItemFilters))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [services, maxDistanceKm, currentType, minRating, deliveryFilter, promoOn, minPrice, maxPrice, selectedCategories, sortBy, hasCoords])

    const filteredPlans = useMemo(() => {
        if (!hasPlans) return []
        if (currentType !== "tudo" && currentType !== "planos") return []
        return sortList(plans.filter(matchesCommonItemFilters))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [plans, maxDistanceKm, currentType, minRating, deliveryFilter, promoOn, minPrice, maxPrice, selectedCategories, sortBy, hasCoords, hasPlans])

    // No mapa sempre mostramos as lojas dentro do raio (ou filtradas)
    const mapStores = useMemo<ExploreMapStore[]>(() => {
        const sourceStores = filteredStores.length > 0 ? filteredStores : stores.filter(withinRadius)
        return sourceStores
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filteredStores, stores, maxDistanceKm, hasCoords])

    const activeFilterChips = useMemo(() => {
        const chips: Array<{ key: string; label: string; value: string; onRemove: () => void }> = []
        if (currentType !== "tudo") {
            const label = typeOptions.find((t) => t.value === currentType)?.label || currentType
            chips.push({
                key: "tipo",
                label: "Tipo",
                value: label,
                onRemove: () => setCurrentType("tudo"),
            })
        }
        if (hasCoords && maxDistanceKm && maxDistanceKm !== 10) {
            chips.push({
                key: "raio",
                label: "Distância",
                value: `Até ${maxDistanceKm} km`,
                onRemove: () => setMaxDistanceKm(10),
            })
        }
        if (deliveryFilter) {
            chips.push({
                key: "entrega",
                label: "Entrega",
                value: deliveryFilter === "entrega" ? "Com entrega" : deliveryFilter === "retirada" ? "Retirada" : "Frete grátis",
                onRemove: () => setDeliveryFilter(""),
            })
        }
        if (minRating) {
            chips.push({
                key: "avaliacao",
                label: "Avaliação",
                value: `${minRating}+ estrelas`,
                onRemove: () => setMinRating(null),
            })
        }
        if (promoOn) {
            chips.push({
                key: "promo",
                label: "Ofertas",
                value: "Em promoção",
                onRemove: () => setPromoOn(false),
            })
        }
        if (selectedCategories.length > 0) {
            chips.push({
                key: "categoria",
                label: "Categoria",
                value: selectedCategories[0],
                onRemove: () => setSelectedCategories([]),
            })
        }
        if (sortBy !== "relevancia") {
            const sortLabel = DISCOVERY_SORT_OPTIONS.find((s) => s.value === sortBy)?.label || sortBy
            chips.push({
                key: "ordem",
                label: "Ordem",
                value: sortLabel,
                onRemove: () => setSortBy("relevancia"),
            })
        }
        return chips
    }, [currentType, typeOptions, hasCoords, maxDistanceKm, deliveryFilter, minRating, promoOn, selectedCategories, sortBy])

    const activeFiltersCount = activeFilterChips.length

    const handleApplyFilters = (filters: AppliedFilters) => {
        setCurrentType(filters.type || "tudo")
        setSelectedCategories(filters.categories || [])
        setMinPrice(filters.minPrice ?? "")
        setMaxPrice(filters.maxPrice ?? "")
        setPromoOn(Boolean(filters.promoOn))
        setMinRating(filters.minRating ?? null)
        setDeliveryFilter(filters.delivery || "")
        setMaxDistanceKm(filters.maxDistanceKm ?? 10)
        setSelectedMapStore(null)
    }

    const handleClearFilters = () => {
        setCurrentType("tudo")
        setSelectedCategories([])
        setMinPrice("")
        setMaxPrice("")
        setPromoOn(false)
        setMinRating(null)
        setDeliveryFilter("")
        setMaxDistanceKm(10)
        setSortBy("relevancia")
        setSelectedMapStore(null)
    }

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

    const discoveryFeedContent = (
        <div className="space-y-8 min-w-0">
            {communityVideos.length > 0 && currentType === "tudo" && (
                <CommunityVideosCarousel
                    videos={communityVideos}
                    citySlug={citySlug}
                />
            )}

            {filteredStores.length > 0 && (
                <HorizontalCarousel
                    title={citySlug === "brasil" ? "Lojas e vitrines" : "Lojas e vitrines pertinho de você!"}
                    items={filteredStores}
                    seeAllHref={`/explorar/${citySlug}?type=vitrines`}
                    renderItem={(item: any) => (
                        <VitrineCard
                            vitrine={item}
                            userCoords={centerCoords}
                            locationContext={locationContext}
                            className="w-full"
                            showOpenStatus={deliveryFilter === "entrega"}
                        />
                    )}
                    itemWidthClass="w-[270px] sm:w-[320px]"
                />
            )}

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

            {filteredItems.length > 0 && (
                <HorizontalCarousel
                    title={deliveryFilter === "entrega" ? "Delivery perto de você" : "Destaques perto de você"}
                    items={filteredItems}
                    seeAllHref={deliveryFilter === "entrega" ? `/delivery/${citySlug}` : "/produtos"}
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
                    title="Nada encontrado com os filtros atuais"
                    message="Tente aumentar a distância ou limpar os filtros para ver mais opções na sua região."
                    rightElement={
                        <Button size="sm" onClick={handleClearFilters}>
                            Limpar filtros
                        </Button>
                    }
                />
            )}

            {categoriesSlot && (
                <div className="space-y-8 pt-2">
                    {categoriesSlot}
                </div>
            )}
        </div>
    )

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
                            hideCategory={true}
                            showOpenStatus={true}
                        />
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    )

    const summaryCountLabel = mapStores.length === 1
        ? `1 loja em ${cityDisplay}`
        : `${mapStores.length} lojas em ${cityDisplay}`

    return (
        <section className="flex flex-col bg-white dark:bg-dark-background w-full overflow-x-clip">
            {/* ==================== DESKTOP (lg+): max-w-[1400px] alinhado com o Header (Split / Fullscreen / Hidden) ==================== */}
            <div className="hidden lg:flex w-full mx-auto max-w-[1400px] px-4 xl:px-0 min-h-[calc(100dvh-108px)] relative gap-0">
                <motion.div
                    initial={false}
                    animate={{
                        width: desktopMapMode === "full" ? "0%" : desktopMapMode === "hidden" ? "100%" : "58%",
                        opacity: desktopMapMode === "full" ? 0 : 1,
                    }}
                    transition={SMOOTH_TWEEN}
                    className={`min-w-0 overflow-x-hidden ${
                        desktopMapMode === "full" ? "pointer-events-none overflow-hidden" : ""
                    }`}
                >
                    <div className={`${desktopMapMode === "split" ? "pr-6" : ""} py-6 pb-20 space-y-6 min-w-0`}>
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

                <motion.div
                    initial={false}
                    animate={{
                        width: desktopMapMode === "hidden" ? "0%" : desktopMapMode === "full" ? "100%" : "42%",
                        opacity: desktopMapMode === "hidden" ? 0 : 1,
                    }}
                    transition={SMOOTH_TWEEN}
                    className={`sticky top-[124px] h-[calc(100dvh-144px)] my-6 overflow-hidden ${
                        desktopMapMode === "hidden" ? "pointer-events-none" : ""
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
                            radiusKm={effectiveRadiusKm}
                            className="h-full"
                            isExpanded={desktopMapMode === "full"}
                            onToggleExpand={() => setDesktopMapMode((prev) => (prev === "full" ? "split" : "full"))}
                            onHideMap={() => setDesktopMapMode("hidden")}
                        />
                        {renderSelectedStoreOverlay("absolute bottom-5 left-4 w-[340px]")}
                    </div>
                </motion.div>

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
                <ExplorarMobileControls
                    activeFiltersCount={activeFiltersCount}
                    onOpenFilters={() => setIsFiltersOpen(true)}
                    onOpenSort={() => setIsSortOpen(true)}
                    isVisible={true}
                    reserveHeaderSpace={false}
                    activeVertical="all"
                    citySlug={citySlug}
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
                                    radiusKm={effectiveRadiusKm}
                                    className="h-full rounded-none border-0"
                                />
                            </div>

                            {mobileSheet === "collapsed" && renderSelectedStoreOverlay("absolute bottom-[78px] left-3 right-3")}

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

            {/* Modais REAIS já usados em Delivery/Produtos/Serviços */}
            <ExplorarFiltersBottomSheet
                isOpen={isFiltersOpen}
                onClose={() => setIsFiltersOpen(false)}
                onApply={handleApplyFilters}
                onClear={handleClearFilters}
                onCitySelect={() => setIsFiltersOpen(false)}
                selectedCitySlug={citySlug}
                formatCitySlug={() => cityDisplay}
                currentType={currentType}
                selectedCategories={selectedCategories}
                minPrice={minPrice}
                maxPrice={maxPrice}
                promoOn={promoOn}
                typeOptions={typeOptions}
                productCategories={FALLBACK_CATEGORIES}
                serviceCategories={FALLBACK_SERVICE_CATEGORIES}
                partnerCategories={FALLBACK_PARTNER_CATEGORIES}
                minRating={minRating}
                delivery={deliveryFilter}
                maxDistanceKm={maxDistanceKm}
                filterConfig={{
                    showType: true,
                    showDistance: hasCoords,
                    showStoreFilters: true,
                    showPrice: true,
                    showPromo: true,
                    showRating: true,
                    showCondition: false,
                    showShipping: false,
                }}
            />

            <ExplorarSortBottomSheet
                isOpen={isSortOpen}
                onClose={() => setIsSortOpen(false)}
                sortBy={sortBy}
                onSortChange={setSortBy}
                sortOptions={DISCOVERY_SORT_OPTIONS}
            />
        </section>
    )
}
