"use client"

import React, { useMemo, useRef, useState } from "react"
import dynamic from "next/dynamic"
import { HorizontalCarousel, ItemCard, VitrineCard } from "./shared-components"
import { CommunityVideosCarousel } from "./CommunityVideosCarousel"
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
            <div className="w-full h-full min-h-[55vh] lg:min-h-0 rounded-2xl border border-brand-border dark:border-dark-border bg-brand-gray dark:bg-dark-surface animate-pulse flex items-center justify-center text-xs font-semibold text-brand-inactive-text">
                Carregando mapa...
            </div>
        ),
    }
)

type RadiusOption = 5 | 10 | 15 | 20
type DiscoveryFilter = "tudo" | "lojas" | "delivery" | "servicos" | "assinaturas"
type DesktopMapMode = "split" | "full" | "hidden"
type MobileSheetState = "collapsed" | "half" | "full"

const RADIUS_OPTIONS: RadiusOption[] = [5, 10, 15, 20]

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
    const [desktopMapMode, setDesktopMapMode] = useState<DesktopMapMode>("split")
    const [mobileSheet, setMobileSheet] = useState<MobileSheetState>("half")
    const [selectedMapStore, setSelectedMapStore] = useState<ExploreMapStore | null>(null)
    const touchStartYRef = useRef<number | null>(null)

    const hasPlans = plans.length > 0
    const hasCoords = Boolean(centerCoords?.lat && centerCoords?.lng)

    const withinRadius = (item: any) => {
        if (!hasCoords) return true
        const d = item?.distance_km ?? item?.partners?.distance_km
        if (typeof d !== "number" || !Number.isFinite(d)) return true
        return d <= radiusKm
    }

    const filteredStores = useMemo(() => {
        return stores.filter((store) => {
            if (!withinRadius(store)) return false
            if (activeFilter === "delivery") {
                return isStoreDeliveryActive(store?.delivery_settings ?? store?.partners?.delivery_settings)
            }
            if (activeFilter === "servicos") {
                return Boolean(store?.has_services || store?.type === "services_only")
            }
            return true
        })
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [stores, radiusKm, activeFilter, hasCoords])

    const filteredItems = useMemo(() => {
        if (activeFilter === "lojas" || activeFilter === "servicos" || activeFilter === "assinaturas") return []
        return items.filter((item) => {
            if (!withinRadius(item)) return false
            if (activeFilter === "delivery") {
                return isStoreDeliveryActive(item?.delivery_settings ?? item?.partners?.delivery_settings)
            }
            return true
        })
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items, radiusKm, activeFilter, hasCoords])

    const filteredServices = useMemo(() => {
        if (activeFilter === "lojas" || activeFilter === "delivery" || activeFilter === "assinaturas") return []
        return services.filter((item) => withinRadius(item))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [services, radiusKm, activeFilter, hasCoords])

    const filteredPlans = useMemo(() => {
        if (!hasPlans) return []
        if (activeFilter !== "tudo" && activeFilter !== "assinaturas") return []
        return plans.filter((item) => withinRadius(item))
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [plans, radiusKm, activeFilter, hasCoords, hasPlans])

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
                    logo_url: store.logo_url || store.store_image_url || null,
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
            // Arrastou para cima
            setMobileSheet((prev) => (prev === "collapsed" ? "half" : "full"))
        } else {
            // Arrastou para baixo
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

    const filterControlsBlock = (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full">
                {filterPills.map((pill) => {
                    const active = activeFilter === pill.id
                    return (
                        <button
                            key={pill.id}
                            type="button"
                            onClick={() => {
                                setActiveFilter(pill.id)
                                setSelectedMapStore(null)
                            }}
                            className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                                active
                                    ? "bg-brand-dark text-white dark:bg-brand-green dark:text-brand-dark"
                                    : "bg-brand-gray text-brand-dark hover:bg-gray-200/80 dark:bg-dark-border/40 dark:text-dark-heading"
                            }`}
                        >
                            {pill.label}
                        </button>
                    )
                })}
            </div>

            {hasCoords && (
                <div className="flex items-center gap-1 bg-brand-gray dark:bg-dark-border/40 p-1 rounded-full shrink-0">
                    {RADIUS_OPTIONS.map((km) => {
                        const active = radiusKm === km
                        return (
                            <button
                                key={km}
                                type="button"
                                onClick={() => {
                                    setRadiusKm(km)
                                    setSelectedMapStore(null)
                                }}
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                                    active
                                        ? "bg-white dark:bg-dark-surface text-brand-dark dark:text-dark-heading shadow-sm"
                                        : "text-brand-inactive-text dark:text-dark-body hover:text-brand-dark"
                                }`}
                            >
                                {km} km
                            </button>
                        )
                    })}
                </div>
            )}
        </div>
    )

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
                        ? "Tente aumentar o raio para 15 km ou 20 km, ou limpe o filtro selecionado."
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

    const selectedStoreOverlay = selectedMapStore && (
        <div className="absolute bottom-5 left-4 right-4 lg:right-auto lg:w-[340px] z-30 bg-white dark:bg-dark-surface rounded-2xl p-3 shadow-xl border border-brand-border dark:border-dark-border">
            <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold text-brand-inactive-text dark:text-dark-body">
                    Loja selecionada
                </span>
                <button
                    type="button"
                    onClick={() => setSelectedMapStore(null)}
                    className="p-1 rounded-full hover:bg-brand-gray dark:hover:bg-dark-border/40 text-brand-inactive-text cursor-pointer"
                    aria-label="Fechar"
                >
                    <XIcon size={14} />
                </button>
            </div>
            <VitrineCard
                vitrine={selectedMapStore.raw}
                userCoords={centerCoords}
                locationContext={locationContext}
                className="w-full"
                showOpenStatus={true}
            />
        </div>
    )

    const summaryCountLabel = filteredStores.length === 1
        ? `1 loja em ${cityDisplay}`
        : `${filteredStores.length} lojas em ${cityDisplay}`

    return (
        <section className="flex flex-col bg-white dark:bg-dark-background w-full overflow-x-clip">
            {/* ==================== DESKTOP (lg+): Split / Fullscreen / Hidden ==================== */}
            <div className="hidden lg:block w-full">
                {desktopMapMode === "full" ? (
                    <div className="relative w-full h-[calc(100dvh-108px)] p-4 bg-brand-gray dark:bg-dark-border/20">
                        <div className="absolute top-7 left-7 z-20 bg-white/95 dark:bg-dark-surface/95 backdrop-blur-md px-3.5 py-2 rounded-full shadow-md border border-brand-border dark:border-dark-border max-w-[calc(100%-120px)]">
                            {filterControlsBlock}
                        </div>
                        <ExploreMapLibre
                            centerLat={effectiveCenter.lat}
                            centerLng={effectiveCenter.lng}
                            stores={mapStores}
                            selectedStoreId={selectedMapStore?.id ?? null}
                            onSelectStore={setSelectedMapStore}
                            radiusKm={radiusKm}
                            className="h-full"
                            isExpanded={true}
                            onToggleExpand={() => setDesktopMapMode("split")}
                        />
                        {selectedStoreOverlay}
                    </div>
                ) : desktopMapMode === "hidden" ? (
                    <div className="relative mx-auto max-w-[1400px] px-4 xl:px-0 py-6 pb-20 space-y-8 min-w-0">
                        <FormSection
                            title={citySlug === "brasil" ? "Explorar na Dudit" : `Explorar em ${cityDisplay}`}
                            description="Filtre por tipo ou raio de distância para descobrir o que há perto de você."
                        >
                            {filterControlsBlock}
                        </FormSection>

                        {discoveryFeedContent}

                        {/* Botão flutuante estilo Airbnb para reabrir o mapa */}
                        <button
                            type="button"
                            onClick={() => setDesktopMapMode("split")}
                            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-brand-dark text-white dark:bg-brand-green dark:text-brand-dark text-sm font-bold shadow-[0_6px_20px_rgba(0,0,0,0.22)] hover:scale-105 transition-transform cursor-pointer"
                        >
                            <span>Mostrar mapa</span>
                            <MapPinIcon size={16} />
                        </button>
                    </div>
                ) : (
                    <div className="grid min-h-[calc(100dvh-108px)] grid-cols-2">
                        <div className="min-w-0 overflow-x-hidden border-r border-brand-border dark:border-dark-border px-6 py-5 pb-16 space-y-8">
                            <FormSection
                                title={citySlug === "brasil" ? "Explorar na Dudit" : `Explorar em ${cityDisplay}`}
                                description="Filtre por tipo ou raio de distância para descobrir o que há perto de você."
                            >
                                {filterControlsBlock}
                            </FormSection>

                            {discoveryFeedContent}
                        </div>

                        <div className="relative bg-brand-gray p-3 dark:bg-dark-border/20 sticky top-[108px] h-[calc(100dvh-108px)]">
                            <ExploreMapLibre
                                centerLat={effectiveCenter.lat}
                                centerLng={effectiveCenter.lng}
                                stores={mapStores}
                                selectedStoreId={selectedMapStore?.id ?? null}
                                onSelectStore={setSelectedMapStore}
                                radiusKm={radiusKm}
                                className="h-full"
                                isExpanded={false}
                                onToggleExpand={() => setDesktopMapMode("full")}
                                onHideMap={() => setDesktopMapMode("hidden")}
                            />
                            {selectedStoreOverlay}
                        </div>
                    </div>
                )}
            </div>

            {/* ==================== MOBILE & TABLET (< lg): Mapa + Bottom Sheet Arrastável estilo Airbnb ==================== */}
            <div className="lg:hidden relative w-full">
                {/* Barra de filtros limpa no topo */}
                <div className="sticky top-[80px] z-30 bg-white dark:bg-dark-surface border-b border-brand-border dark:border-dark-border px-4 py-2.5">
                    {filterControlsBlock}
                </div>

                {mobileSheet === "full" ? (
                    /* Modo lista expandida (esconde mapa e mostra botão flutuante "Mapa" igual Airbnb) */
                    <div className="min-w-0 overflow-x-hidden px-4 py-5 pb-28 space-y-8">
                        <FormSection
                            title={citySlug === "brasil" ? "Explorar na Dudit" : `Explorar em ${cityDisplay}`}
                            description="Descubra lojas, vídeos, serviços e novidades perto de você."
                        >
                            <div className="text-xs font-semibold text-brand-inactive-text dark:text-dark-body">
                                {summaryCountLabel}
                            </div>
                        </FormSection>

                        {discoveryFeedContent}

                        {/* Botão flutuante "Mapa" acima do menu inferior */}
                        <button
                            type="button"
                            onClick={() => setMobileSheet("collapsed")}
                            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-dark text-white dark:bg-brand-green dark:text-brand-dark text-sm font-bold shadow-[0_6px_20px_rgba(0,0,0,0.28)] active:scale-95 transition-transform cursor-pointer"
                        >
                            <span>Mapa</span>
                            <MapPinIcon size={15} />
                        </button>
                    </div>
                ) : (
                    /* Modo Mapa + Sheet arrastável (collapsed ou half) */
                    <div className="relative w-full h-[calc(100dvh-190px)] overflow-hidden">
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
                        {selectedMapStore && mobileSheet === "collapsed" && (
                            <div className="absolute bottom-[76px] left-3 right-3 z-30 bg-white dark:bg-dark-surface rounded-2xl p-3 shadow-xl border border-brand-border dark:border-dark-border">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-[11px] font-bold text-brand-inactive-text dark:text-dark-body">
                                        Loja selecionada
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedMapStore(null)}
                                        className="p-1 rounded-full hover:bg-brand-gray dark:hover:bg-dark-border/40 text-brand-inactive-text"
                                        aria-label="Fechar"
                                    >
                                        <XIcon size={14} />
                                    </button>
                                </div>
                                <VitrineCard
                                    vitrine={selectedMapStore.raw}
                                    userCoords={centerCoords}
                                    locationContext={locationContext}
                                    className="w-full"
                                    showOpenStatus={true}
                                />
                            </div>
                        )}

                        {/* Sheet arrastável estilo Airbnb */}
                        <div
                            className={`absolute inset-x-0 bottom-0 z-20 bg-white dark:bg-dark-surface rounded-t-[24px] shadow-[0_-6px_24px_rgba(0,0,0,0.14)] border-t border-brand-border dark:border-dark-border flex flex-col transition-all duration-300 ease-out ${
                                mobileSheet === "collapsed" ? "h-[64px]" : "h-[58%]"
                            }`}
                        >
                            {/* Alça de arraste + contador */}
                            <div
                                onTouchStart={handleSheetTouchStart}
                                onTouchEnd={handleSheetTouchEnd}
                                onClick={cycleMobileSheet}
                                className="shrink-0 pt-2.5 pb-3 px-4 flex flex-col items-center cursor-pointer select-none"
                            >
                                <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-dark-border mb-2" />
                                <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
                                    {summaryCountLabel}
                                </span>
                            </div>

                            {/* Conteúdo rolável quando o sheet está aberto (half) */}
                            {mobileSheet === "half" && (
                                <div className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden px-4 pb-20">
                                    {discoveryFeedContent}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </section>
    )
}
