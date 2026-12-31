"use client"

import React, { useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { HorizontalCarousel, ItemCard, VitrineCard } from "./shared-components"
import { CommunityVideosCarousel } from "./CommunityVideosCarousel"
import { Button, FormSection, InfoCard } from "@/components/reusable"
import { XIcon } from "@/lib/icons"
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
    const [mobileTab, setMobileTab] = useState<"explorar" | "mapa">("explorar")
    const [selectedMapStore, setSelectedMapStore] = useState<ExploreMapStore | null>(null)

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

    return (
        <section className="flex min-h-[calc(100dvh-110px)] flex-col bg-white dark:bg-dark-background">
            {/* Abas mobile (mesmo padrão do AvailableDeliveryMapLayout do ERP) */}
            <div className="grid grid-cols-2 border-b border-brand-border dark:border-dark-border lg:hidden">
                {([
                    ["explorar", `Explorar (${filteredStores.length})`],
                    ["mapa", `Mapa (${mapStores.length})`],
                ] as const).map(([tab, label]) => (
                    <button
                        key={tab}
                        type="button"
                        onClick={() => setMobileTab(tab)}
                        className={`py-3 text-sm font-semibold transition-colors ${
                            mobileTab === tab
                                ? "border-b-2 border-brand-green text-brand-green"
                                : "text-brand-inactive-text dark:text-dark-body"
                        }`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            {/* Split-screen meio a meio no desktop (padrão Airbnb / DoorDash / ERP Dudit) */}
            <div className="grid min-h-0 flex-1 lg:grid-cols-2">
                {/* Coluna esquerda: Descoberta + Filtros + Raio + Categorias */}
                <div
                    className={`${mobileTab === "mapa" ? "hidden lg:block" : ""} min-h-0 border-r border-brand-border dark:border-dark-border px-4 py-5 md:px-6 pb-24 lg:pb-12 space-y-8`}
                >
                    <FormSection
                        title={citySlug === "brasil" ? "Explorar na Dudit" : `Explorar em ${cityDisplay}`}
                        description="Filtre por tipo ou raio de distância para descobrir o que há perto de você."
                    >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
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
                                <div className="flex items-center gap-1 bg-brand-gray dark:bg-dark-border/40 p-1 rounded-full">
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
                    </FormSection>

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
                            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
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

                {/* Coluna direita: Mapa fixo (sticky) meio a meio no desktop */}
                <div
                    className={`${mobileTab === "explorar" ? "hidden lg:block" : ""} relative bg-brand-gray p-3 dark:bg-dark-border/20 lg:sticky lg:top-[108px] lg:h-[calc(100dvh-108px)]`}
                >
                    <ExploreMapLibre
                        centerLat={effectiveCenter.lat}
                        centerLng={effectiveCenter.lng}
                        stores={mapStores}
                        selectedStoreId={selectedMapStore?.id ?? null}
                        onSelectStore={setSelectedMapStore}
                        radiusKm={radiusKm}
                        className="h-[calc(100dvh-195px)] lg:h-full"
                    />

                    {selectedMapStore && (
                        <div className="absolute bottom-6 left-6 right-6 lg:right-auto lg:w-[340px] z-30 bg-white dark:bg-dark-surface rounded-2xl p-3 shadow-lg border border-brand-border dark:border-dark-border">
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
                </div>
            </div>
        </section>
    )
}
