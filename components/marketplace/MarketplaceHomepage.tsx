"use client"

import { useState, useMemo, useEffect, useRef } from "react"
import { MarketplaceHeader } from "./MarketplaceHeader"
import MarketplaceFooter from "./MarketplaceFooter"
import { HeroBanner, HorizontalCarousel, ItemCard, VitrineCard } from "./shared-components"
import type { MarketplaceVertical } from "@/lib/marketplace/verticals"
import { getOpenNowStatus } from "@/lib/utils/opening-hours"
import { isStoreDeliveryActive, estimateDeliveryFeeLabel } from "@/lib/services/location.service"
import dynamic from "next/dynamic"
import type { PersonalizedLoadedPayload } from "./PersonalizedRecommendationsSection"
import { SponsoredAdsCarousel } from "@/components/marketplace/ads/SponsoredAdsCarousel"
import { IndiqueEGanheBanner } from "./IndiqueEGanheBanner"
import type { SponsoredAd } from "@/lib/ads/types"
import type { HomeSection } from "@/app/actions/marketplace/discover"
import { useRouter } from "next/navigation"
import { useLocationRedirect } from "@/hooks/use-location-redirect"
import { useNotification } from "@/hooks/use-notification"
import { Button } from "@/components/reusable/Button"
import { Input } from "@/components/reusable/Input"
import { formatCitySlugWithAccents, getCitiesData } from "@/lib/data/cities-loader"
import { XIcon, SearchIcon, WhatsappIcon, MapPinIcon, CheckIcon, ChevronDownIcon, GlobeIcon, CalendarIcon, TruckIcon } from "@/lib/icons"
import { ESTADO_MAP } from "@/components/marketplace/explorar-constants"
import type { LocationContext } from "@/lib/utils/location-label"
import { InfoCard } from "../reusable"

const HomeSellerBanner = dynamic(
    () => import("./HomeSellerBanner").then((mod) => mod.HomeSellerBanner),
    {
        ssr: false,
        loading: () => <div className="py-10 min-h-[340px] md:min-h-[300px]" aria-hidden="true" />,
    },
)

const AddressFormModal = dynamic(
    () => import("@/components/reusable/AddressFormModal").then((mod) => mod.AddressFormModal),
    { ssr: false, loading: () => null },
)

const DefaultModal = dynamic(
    () => import("@/components/reusable/DefaultModal"),
    { ssr: false, loading: () => null },
)

const MarketplaceLandingView = dynamic(
    () => import("./MarketplaceLandingView").then((mod) => mod.MarketplaceLandingView),
    { ssr: false, loading: () => null },
)

const QuickAnnounceModal = dynamic(
    () => import("@/components/marketplace/QuickAnnounceModal").then((mod) => mod.QuickAnnounceModal),
    { ssr: false, loading: () => null },
)

interface MarketplaceHomeProps {
    sections?: HomeSection[]
    user?: any
    userProfile?: any
    cartCount?: number
    hideHeaderAndFooter?: boolean
    selectedCitySlug?: string | null
    selectedCityName?: string | null
    homeAds?: SponsoredAd[]
    activeVertical?: MarketplaceVertical
}

// Seção "Recomendados para você" (personalizada) na homepage.
// Desativada por enquanto: evita o fetch de /api/marketplace/recommendations
// e deixa a homepage mais rápida. Basta voltar para true para reativar.
const HOME_PERSONALIZED_RECOMMENDATIONS_ENABLED = false

// Carregada sob demanda: enquanto a flag estiver false o chunk nem é baixado.
const PersonalizedRecommendationsSection = dynamic(
    () => import("./PersonalizedRecommendationsSection").then((mod) => mod.PersonalizedRecommendationsSection),
    { ssr: false, loading: () => null },
)

const TRENDS = [
    "Copos personalizados",
    "Esculturas",
    "Presentes de natal",
    "Bebê reborn",
    "Tapeçaria",
    "Terrário",
    "Papai noel",
]

export default function MarketplaceHome({
    sections = [],
    user,
    userProfile,
    cartCount,
    hideHeaderAndFooter,
    selectedCitySlug,
    selectedCityName,
    homeAds = [],
    activeVertical = "all",
}: MarketplaceHomeProps) {
    const router = useRouter()
    const { requestLocation, loading: isLocationLoading, error: locationError } = useLocationRedirect('/')
    const { success: notifySuccess, error: notifyError } = useNotification()

    const hasNoLocation = !selectedCityName
    const isCountryScope = selectedCityName === "Brasil" || selectedCitySlug === "brasil"
    const localSections = sections.filter(s => s.id !== "brasilTodo" && s.id !== "brasilTodoVitrines" && s.id !== "servicesState" && s.id !== "servicesBrasil" && s.id !== "deliveryStoresBrasil" && s.items && s.items.length > 0)
    const hasNoProductsOrVitrines = isCountryScope
        ? sections.length === 0
        : (activeVertical === "all" && localSections.length === 0)

    const [activeTrend, setActiveTrend] = useState(TRENDS[0])
    const [deliveryFilter, setDeliveryFilter] = useState<"all" | "open" | "free">("all")
    const [isAnnounceModalOpen, setIsAnnounceModalOpen] = useState(false)
    const [isAddressModalOpen, setIsAddressModalOpen] = useState(false)

    const [isVisitorModalOpen, setIsVisitorModalOpen] = useState(false)
    const [showStateList, setShowStateList] = useState(false)
    const [showStateDropdown, setShowStateDropdown] = useState(false)
    const [selectedStateFilter, setSelectedStateFilter] = useState<string>(() => {
        if (selectedCitySlug?.startsWith("estado-")) {
            return selectedCitySlug.replace("estado-", "").toLowerCase()
        }
        return "brasil"
    })
    const [searchQuery, setSearchQuery] = useState("")
    const [isIpLoading, setIsIpLoading] = useState(false)
    const [citiesList, setCitiesList] = useState<string[]>([])
    const [personalizedMeta, setPersonalizedMeta] = useState<PersonalizedLoadedPayload>({
        hasProductsSection: false,
        itemKeys: [],
    })
    const stateDropdownRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if ((isVisitorModalOpen || hasNoLocation || hasNoProductsOrVitrines) && citiesList.length === 0) {
            getCitiesData().then(setCitiesList)
        }
    }, [isVisitorModalOpen, hasNoLocation, hasNoProductsOrVitrines, citiesList.length])

    // Close state dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (stateDropdownRef.current && !stateDropdownRef.current.contains(e.target as Node)) {
                setShowStateDropdown(false)
            }
        }
        if (showStateDropdown) {
            document.addEventListener("mousedown", handleClickOutside)
            return () => document.removeEventListener("mousedown", handleClickOutside)
        }
    }, [showStateDropdown])

    // Reset dropdown when modal closes
    useEffect(() => {
        if (!isVisitorModalOpen) {
            setShowStateDropdown(false)
        }
    }, [isVisitorModalOpen])

    const filteredCities = useMemo(() => {
        if (!searchQuery || searchQuery.trim().length < 2 || citiesList.length === 0) return []
        const q = searchQuery
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[-\s]+/g, " ")
            .trim()
        return citiesList
            .filter((slug: string) => {
                // Filter by selected state if not "brasil"
                if (selectedStateFilter !== "brasil") {
                    const cityState = slug.split("-").pop()?.toLowerCase()
                    if (cityState !== selectedStateFilter) return false
                }
                const norm = slug
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .replace(/[-\s]+/g, " ")
                return norm.includes(q)
            })
            .slice(0, 5)
    }, [searchQuery, citiesList, selectedStateFilter])

    const formatCitySlugForDisplay = (slug: string): string => formatCitySlugWithAccents(slug)

    const handleSelectCitySlug = (slug: string) => {
        document.cookie = `dudit_city=${slug}; path=/; max-age=${60 * 60 * 24 * 30}`
        document.cookie = "dudit_coords=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 UTC;"
        try {
            localStorage.setItem('dudit_city', slug)
        } catch { }
        if (typeof window !== 'undefined') {
            if (window.location.pathname === '/') {
                window.location.reload()
            } else {
                window.location.href = `/`
            }
        }
    }

    const handleIpLocation = async () => {
        setIsIpLoading(true)
        try {
            const res = await fetch("https://ipapi.co/json/")
            if (!res.ok) throw new Error("Falha ao buscar IP")
            const data = await res.json()
            if (data.city && data.region_code) {
                const cityStr = data.city
                const stateIso = data.region_code
                const uf = stateIso.toLowerCase()
                const formattedCity = cityStr
                    .toLowerCase()
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/(^-|-$)/g, '')
                const slug = `${formattedCity}-${uf}`

                document.cookie = `dudit_city=${slug}; path=/; max-age=${60 * 60 * 24 * 30}`
                document.cookie = "dudit_coords=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 UTC;"
                try {
                    localStorage.setItem('dudit_city', slug)
                } catch { }
                if (typeof window !== 'undefined') {
                    if (window.location.pathname === '/') {
                        window.location.reload()
                    } else {
                        window.location.href = `/`
                    }
                }
            } else {
                throw new Error("Dados de IP incompletos")
            }
        } catch (err) {
            console.warn("IP location failed, falling back to navigator geolocation:", err)
            requestLocation()
        } finally {
            setIsIpLoading(false)
        }
    }

    const userCoords = useMemo(() => {
        return userProfile?.latitude && userProfile?.longitude
            ? { lat: userProfile.latitude, lng: userProfile.longitude }
            : null
    }, [userProfile?.latitude, userProfile?.longitude])

    const locationContext = useMemo<LocationContext | null>(() => {
        if (!selectedCitySlug || selectedCityName === "Brasil" || selectedCitySlug === "brasil") return { scope: "country" }
        if (selectedCitySlug.startsWith("estado-")) {
            return { scope: "state", state: selectedCitySlug.replace("estado-", "").toUpperCase() }
        }
        const state = selectedCitySlug.split("-").pop()?.toUpperCase() || null
        return { scope: "city", city: selectedCityName || null, state }
    }, [selectedCitySlug, selectedCityName])

    const handleNewAddressSaved = async (savedAddress: any) => {
        notifySuccess("Sucesso", "Endereço cadastrado com sucesso!")
        setIsAddressModalOpen(false)
        window.location.reload()
    }

    const renderAddressModal = () => {
        if (!user || !isAddressModalOpen) return null

        return (
            <AddressFormModal
                isOpen={isAddressModalOpen}
                onClose={() => setIsAddressModalOpen(false)}
                entityId={user.id}
                isFirstAddress={true}
                onSaved={handleNewAddressSaved}
            />
        )
    }

    const renderVisitorModal = () => {
        if (!isVisitorModalOpen) return null

        return (
            <DefaultModal
                isOpen={isVisitorModalOpen}
                onClose={() => setIsVisitorModalOpen(false)}
                maxWidth="md"
                hideHeader={true}
            >
                <div className="flex flex-col relative">
                    {/* Close X Button - Desktop Only */}
                    <button
                        onClick={() => setIsVisitorModalOpen(false)}
                        className="absolute top-3 right-3 z-10 w-10 h-10 rounded-full bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/20 flex items-center justify-center text-brand-dark dark:text-dark-heading transition-colors hidden md:flex"
                        title="Fechar"
                    >
                        <XIcon size={18} />
                    </button>

                    {/* Header with Dual Squares */}
                    <div className="h-[200px] rounded-2xl flex items-end justify-center mb-8 relative overflow-hidden bg-[#eaf7f0]">
                        <img
                            src="/images/mascots/OndeVoceEsta.png"
                            alt="Onde você está?"
                            className="w-64 h-auto object-contain transform translate-y-7"
                        />
                    </div>

                    <h4 className="text-xl font-bold text-brand-dark dark:text-dark-heading mb-4 text-center">Onde você está?</h4>
                    <p className="text-brand-inactive-text text-[15px] text-center mb-6 leading-relaxed dark:text-dark-body">
                        Informe sua cidade para ver os produtos, vitrines e serviços pertinho de você.
                    </p>

                    <div className="space-y-4">
                        {/* Location scope selector: Brasil / Estado */}
                        <div className="relative" ref={stateDropdownRef}>
                            <button
                                onClick={() => setShowStateDropdown(!showStateDropdown)}
                                className="w-full text-left px-4 py-3 flex items-center justify-between text-sm font-medium text-brand-dark dark:text-dark-heading hover:bg-brand-gray/10 dark:hover:bg-dark-border/20 rounded-lg border border-brand-border dark:border-dark-border"
                            >
                                <span className="flex items-center gap-3">
                                    {selectedStateFilter === "brasil" ? (
                                        <GlobeIcon className="w-4 h-4 text-brand-green" />
                                    ) : (
                                        <MapPinIcon className="w-4 h-4 text-brand-green" />
                                    )}
                                    <span>
                                        {selectedStateFilter === "brasil" ? "Brasil" : ESTADO_MAP[selectedStateFilter] || selectedStateFilter.toUpperCase()}
                                    </span>
                                </span>
                                <ChevronDownIcon className={`w-4 h-4 text-brand-inactive-text transition-transform ${showStateDropdown ? 'rotate-180' : ''}`} />
                            </button>

                            {showStateDropdown && (
                                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-xl shadow-lg max-h-60 overflow-y-auto divide-y divide-gray-100 dark:divide-dark-border">
                                    <button
                                        onClick={() => {
                                            setSelectedStateFilter("brasil")
                                            setShowStateDropdown(false)
                                            setSearchQuery("")
                                            handleSelectCitySlug("brasil")
                                        }}
                                        className="w-full text-left px-4 py-3 flex items-center gap-3 text-sm font-medium text-brand-dark dark:text-dark-heading hover:bg-brand-gray/10 dark:hover:bg-dark-border/20"
                                    >
                                        <GlobeIcon className="w-4 h-4 text-brand-green" />
                                        <span>Brasil (todos os estados)</span>
                                        {selectedStateFilter === "brasil" && <CheckIcon className="w-4 h-4 text-brand-green ml-auto" />}
                                    </button>
                                    {Object.entries(ESTADO_MAP).map(([uf, name]) => (
                                        <button
                                            key={uf}
                                            onClick={() => {
                                                setSelectedStateFilter(uf)
                                                setShowStateDropdown(false)
                                                setSearchQuery("")
                                                handleSelectCitySlug(`estado-${uf}`)
                                            }}
                                            className="w-full text-left px-4 py-3 flex items-center justify-between text-sm font-medium text-brand-dark dark:text-dark-heading hover:bg-brand-gray/10 dark:hover:bg-dark-border/20"
                                        >
                                            <span className="flex items-center gap-3">
                                                <MapPinIcon className="w-4 h-4 text-brand-green" />
                                                {name}
                                            </span>
                                            {selectedStateFilter === uf && <CheckIcon className="w-4 h-4 text-brand-green" />}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* City search - filters by selected state */}
                        <div className="relative pt-2">
                            <Input
                                placeholder={selectedStateFilter === "brasil" ? "Buscar cidade... (ex: São Paulo, Bauru)" : `Buscar cidade em ${ESTADO_MAP[selectedStateFilter] || selectedStateFilter.toUpperCase()}...`}
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-[42px] w-full"
                                variant="full-rounded"
                                prefix={<SearchIcon size={18} className="text-brand-inactive-text shrink-0" />}
                            />
                            {filteredCities.length > 0 && (
                                <div className="flex flex-col gap-1 border-t pt-2">
                                    {filteredCities.map((slug) => (
                                        <button
                                            key={slug}
                                            onClick={() => handleSelectCitySlug(slug)}
                                            className="w-full text-left px-4 py-3 flex items-center justify-between text-sm font-medium text-brand-dark dark:text-dark-heading"
                                        >
                                            <span>{formatCitySlugForDisplay(slug)}</span>
                                            {selectedCitySlug === slug && <CheckIcon className="w-4 h-4 text-brand-green" />}
                                        </button>
                                    ))}
                                </div>
                            )}
                            {searchQuery.trim().length >= 2 && filteredCities.length === 0 && citiesList.length > 0 && (
                                <p className="text-center text-xs text-brand-inactive-text py-3">
                                    Nenhuma cidade encontrada{selectedStateFilter !== "brasil" ? ` em ${ESTADO_MAP[selectedStateFilter]}` : ""}
                                </p>
                            )}
                        </div>
                    </div>

                    <Button
                        onClick={requestLocation}
                        disabled={isIpLoading || isLocationLoading}
                        variant="outline"
                        className="w-full mt-4"
                    >
                        <MapPinIcon className="w-4 h-4" />
                        <span>{isLocationLoading ? "Localizando..." : "Usar minha localização"}</span>
                    </Button>

                    {locationError && (
                        <InfoCard className="mt-2" message={locationError} color="red"></InfoCard>
                    )}

                    {/* Account / saved addresses footer */}
                    {user ? (
                        <div className="text-center mt-6 pt-4 border-t border-brand-border dark:border-dark-border">
                            <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                Para cálculo de frete e entrega, use seus endereços salvos ou informe um CEP no produto.
                            </p>
                            <Button
                                onClick={() => {
                                    setIsVisitorModalOpen(false)
                                    router.push("/perfil?tab=enderecos")
                                }}
                                variant="link"
                                className="text-sm mt-1 inline-block"
                            >
                                Gerenciar meus endereços
                            </Button>
                        </div>
                    ) : (
                        <div className="text-center mt-8 pt-5 border-t border-brand-border dark:border-dark-border">
                            <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                Já tem uma conta cadastrada com endereço salvo?
                            </p>
                            <Button
                                onClick={() => {
                                    setIsVisitorModalOpen(false)
                                    router.push("/auth/login")
                                }}
                                variant="link"
                                className="text-sm mt-1 inline-block"
                            >
                                Entrar na minha conta
                            </Button>
                        </div>
                    )}
                </div>
            </DefaultModal >
        )
    }

    let content;

    const brasilTodoSection = sections.find(s => s.id === "brasilTodo")
    const brasilTodoVitrinesSection = sections.find(s => s.id === "brasilTodoVitrines")

    if (hasNoLocation || hasNoProductsOrVitrines) {
        content = (
            <div className="w-full flex-grow flex flex-col pb-28 lg:pb-12">
                <MarketplaceLandingView
                    user={user}
                    userProfile={userProfile}
                    selectedCityName={selectedCityName}
                    selectedCitySlug={selectedCitySlug}
                    isCityEmpty={Boolean(hasNoProductsOrVitrines && selectedCityName && selectedCityName !== "Brasil")}
                    onOpenAddressModal={() => setIsAddressModalOpen(true)}
                    onOpenVisitorModal={() => setIsVisitorModalOpen(true)}
                    onRequestLocation={requestLocation}
                    onOpenAnnounceModal={() => setIsAnnounceModalOpen(true)}
                    isLocationLoading={isLocationLoading}
                    locationError={locationError}
                    onSelectCitySlug={handleSelectCitySlug}
                    citiesList={citiesList}
                    brasilTodoSection={brasilTodoSection}
                    brasilTodoVitrinesSection={brasilTodoVitrinesSection}
                    userCoords={userCoords}
                />

                {isAnnounceModalOpen && (
                    <QuickAnnounceModal
                        isOpen={isAnnounceModalOpen}
                        onClose={() => setIsAnnounceModalOpen(false)}
                        userProfile={userProfile}
                    />
                )}

                {renderAddressModal()}
                {renderVisitorModal()}
            </div>
        )
    } else {
        const rawProductSection = sections.find(s =>
            s.id !== "services" &&
            s.id !== "servicesState" &&
            s.id !== "servicesBrasil" &&
            s.id !== "topVitrines" &&
            s.id !== "deliveryStores" &&
            s.id !== "deliveryStoresFurther" &&
            s.id !== "deliveryProducts" &&
            s.id !== "brasilTodo" &&
            s.id !== "brasilTodoVitrines"
        )
        const rawServiceSection = sections.find(s => s.id === "services")
        const servicesStateSection = sections.find(s => s.id === "servicesState")
        const servicesBrasilSection = sections.find(s => s.id === "servicesBrasil")
        const vitrineSection = sections.find(s => s.id === "topVitrines")
        const deliveryStoresSection = sections.find(s => s.id === "deliveryStores")
        const deliveryStoresFurtherSection = sections.find(s => s.id === "deliveryStoresFurther")
        const deliveryProductsSection = sections.find(s => s.id === "deliveryProducts")
        const rawOtherSections = sections.filter(s =>
            s !== rawProductSection &&
            s !== rawServiceSection &&
            s !== servicesStateSection &&
            s !== servicesBrasilSection &&
            s !== vitrineSection &&
            s !== deliveryStoresSection &&
            s !== deliveryStoresFurtherSection &&
            s !== deliveryProductsSection &&
            s !== brasilTodoSection &&
            s !== brasilTodoVitrinesSection
        )

        const dedupeHomeSection = (
            sec: HomeSection | undefined,
            seen: Set<string>,
            limit = 20,
        ): HomeSection | undefined => {
            if (!sec) return undefined
            const kept: any[] = []
            for (const item of sec.items || []) {
                if (item?.id == null) continue
                const key = `${item.itemType || "produto"}-${item.id}`
                if (seen.has(key)) continue
                seen.add(key)
                kept.push(item)
                if (kept.length >= limit) break
            }
            if (kept.length < limit && Array.isArray(sec._allItems)) {
                for (const item of sec._allItems) {
                    if (item?.id == null) continue
                    const key = `${item.itemType || "produto"}-${item.id}`
                    if (seen.has(key)) continue
                    seen.add(key)
                    kept.push(item)
                    if (kept.length >= limit) break
                }
            }
            return { ...sec, items: kept }
        }

        const seenItemKeys = new Set<string>(personalizedMeta.itemKeys)
        const productSection = dedupeHomeSection(rawProductSection, seenItemKeys, 20)
        const serviceSection = dedupeHomeSection(rawServiceSection, seenItemKeys, 20)
        const dedupedBrasilTodo = dedupeHomeSection(brasilTodoSection, seenItemKeys, 20)
        const dedupedOtherSections = rawOtherSections
            .filter((section) => !(personalizedMeta.hasProductsSection && section.id === "personalized"))
            .map((section) =>
                section.id === "topVitrines" ? section : (dedupeHomeSection(section, seenItemKeys, 20) || section),
            )
            .filter((section) => section.items && section.items.length > 0)

        const showBrasilTodoSection = !isCountryScope && Boolean(dedupedBrasilTodo) && (dedupedBrasilTodo?.items.length || 0) >= 4

        const trustCards = [
            {
                title: "Fale direto com a loja",
                description: "Tire dúvidas ou combine o pedido pelo WhatsApp do vendedor.",
                icon: WhatsappIcon,
            },
            {
                title: "Retirada ou entrega local",
                description: "Veja lojas perto de você para retirar no balcão ou receber na cidade.",
                icon: MapPinIcon,
            },
            {
                title: "Agende serviços online",
                description: "Escolha data e horário disponíveis ou combine direto pelo WhatsApp.",
                icon: CalendarIcon,
            },
            {
                title: "Envio para todo o Brasil",
                description: "Compre de lojas que enviam pelos Correios e transportadoras.",
                icon: TruckIcon,
            },
        ]

        const typeSuffix = activeVertical === "produtos"
            ? "?type=produtos"
            : activeVertical === "servicos"
                ? "?type=servicos"
                : activeVertical === "delivery"
                    ? "?type=vitrines"
                    : ""
        const exploreHref = selectedCityName === "Brasil"
            ? `/explorar/brasil${typeSuffix}`
            : selectedCitySlug
                ? `/explorar/${selectedCitySlug}${typeSuffix}`
                : `/explorar${typeSuffix}`

        const isStateScope = Boolean(selectedCitySlug?.startsWith("estado-"))
        const allDeliveryStores = deliveryStoresSection?.items || []
        const furtherDeliveryStores = deliveryStoresFurtherSection?.items || []

        const filteredDeliveryStores = deliveryFilter === "all"
            ? allDeliveryStores
            : (() => {
                const now = new Date()
                return allDeliveryStores.filter((store: any) => {
                    if (deliveryFilter === "open") {
                        const st = getOpenNowStatus(store.opening_hours, now, store.timezone || undefined)
                        return st?.status === "open" || st?.status === "closing_soon"
                    }
                    if (deliveryFilter === "free") {
                        const ds = store.delivery_settings ?? store.partners?.delivery_settings
                        const fee = estimateDeliveryFeeLabel({
                            distanceKm: typeof store.distance_km === "number" ? store.distance_km : null,
                            baseFee: ds?.base_fee,
                            includedKm: ds?.included_km,
                            extraKmPrice: ds?.extra_km_price,
                            maxDeliveryKm: ds?.max_delivery_km,
                            isDeliveryEnabled: true,
                            deliveryPayer: ds?.delivery_payer,
                        })
                        return Boolean(fee && (fee.toLowerCase().includes("grátis") || fee.toLowerCase().includes("gratis")))
                    }
                    return true
                })
            })()

        if (activeVertical === "delivery") {
            const hasDeliveryCity = !isCountryScope && !isStateScope && Boolean(selectedCityName)
            const deliveryAddressText = userProfile?.street
                ? `${userProfile.street}${userProfile.number ? `, ${userProfile.number}` : ""} • ${selectedCityName}`
                : selectedCityName

            content = (
                <div className="w-full bg-white flex-grow dark:bg-dark-surface pb-28 lg:pb-12">
                    <div className="mx-auto max-w-[1400px] px-4 xl:px-0 pt-6 space-y-10">
                        {!hasDeliveryCity ? (
                            <InfoCard
                                color="gray"
                                title="Informe seu endereço para usar o Delivery"
                                message="O Delivery mostra apenas lojas da sua cidade que entregam no seu endereço, com tempo estimado e taxa calculada."
                                bottomElement={
                                    <div className="flex flex-wrap gap-2 mt-2">
                                        <Button
                                            size="sm"
                                            onClick={() => user ? setIsAddressModalOpen(true) : setIsVisitorModalOpen(true)}
                                        >
                                            Informar meu endereço
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={requestLocation}
                                            disabled={isLocationLoading}
                                        >
                                            {isLocationLoading ? "Localizando..." : "Usar minha localização"}
                                        </Button>
                                    </div>
                                }
                            />
                        ) : (
                            <>
                                {/* Contexto claro do endereço de entrega ativo */}
                                <div className="flex items-center justify-between gap-3 pb-3 border-b border-brand-border dark:border-dark-border">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <MapPinIcon size={16} className="text-brand-green shrink-0" />
                                        <span className="text-sm text-brand-inactive-text dark:text-dark-body truncate">
                                            Entregando em{" "}
                                            <strong className="text-brand-dark dark:text-dark-heading font-bold">
                                                {deliveryAddressText}
                                            </strong>
                                        </span>
                                    </div>
                                    <Button
                                        variant="link"
                                        size="sm"
                                        onClick={() => user ? setIsAddressModalOpen(true) : setIsVisitorModalOpen(true)}
                                        className="shrink-0 text-xs"
                                    >
                                        Alterar
                                    </Button>
                                </div>

                                {/* 1. Lojas que entregam no endereço (dentro do raio) */}
                                {allDeliveryStores.length > 0 ? (
                                    <section className="space-y-4">
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <h2 className="text-xl md:text-2xl font-bold text-brand-dark dark:text-dark-heading">
                                                {deliveryStoresSection?.title || `Entregam em ${selectedCityName}`}
                                            </h2>
                                            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                                                {[
                                                    { id: "all" as const, label: `Todas (${allDeliveryStores.length})` },
                                                    { id: "open" as const, label: "Abertas agora" },
                                                    { id: "free" as const, label: "Entrega grátis" },
                                                ].map((pill) => {
                                                    const active = deliveryFilter === pill.id
                                                    return (
                                                        <button
                                                            key={pill.id}
                                                            type="button"
                                                            onClick={() => setDeliveryFilter(pill.id)}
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
                                        </div>

                                        {filteredDeliveryStores.length > 0 ? (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                                                {filteredDeliveryStores.map((store: any, idx: number) => (
                                                    <VitrineCard
                                                        key={store.id}
                                                        vitrine={store}
                                                        userCoords={userCoords}
                                                        locationContext={locationContext}
                                                        className="w-full"
                                                        priority={idx < 4}
                                                        showOpenStatus={true}
                                                    />
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="rounded-2xl border border-brand-border dark:border-dark-border p-6 text-center">
                                                <p className="text-sm text-brand-inactive-text dark:text-dark-body">
                                                    Nenhuma loja encontrada com esse filtro agora.
                                                </p>
                                                <Button onClick={() => setDeliveryFilter("all")} variant="link" size="sm" className="mt-2">
                                                    Ver todas as lojas
                                                </Button>
                                            </div>
                                        )}
                                    </section>
                                ) : (
                                    <InfoCard
                                        color="gray"
                                        title={`Ainda não há lojas com entrega no seu endereço em ${selectedCityName}`}
                                        message="Assim que lojas ativarem a entrega rápida na sua região elas aparecem aqui. Você pode alterar o endereço ou explorar produtos com envio para todo o Brasil."
                                        bottomElement={
                                            <div className="flex flex-wrap gap-2 mt-2">
                                                <Button
                                                    size="sm"
                                                    onClick={() => user ? setIsAddressModalOpen(true) : setIsVisitorModalOpen(true)}
                                                >
                                                    Alterar endereço
                                                </Button>
                                                <Button size="sm" variant="outline" onClick={() => setIsAnnounceModalOpen(true)}>
                                                    Cadastrar minha loja
                                                </Button>
                                            </div>
                                        }
                                    />
                                )}

                                {/* 2. Produtos para receber hoje (das lojas dentro do raio) */}
                                {deliveryProductsSection && deliveryProductsSection.items.length > 0 && (
                                    <HorizontalCarousel
                                        key={deliveryProductsSection.id}
                                        title={deliveryProductsSection.title}
                                        items={deliveryProductsSection.items}
                                        seeAllHref={deliveryProductsSection.seeMoreLink || undefined}
                                        renderItem={(item: any) => (
                                            <ItemCard
                                                product={item}
                                                userCoords={userCoords}
                                                locationContext={locationContext}
                                                className="w-full"
                                            />
                                        )}
                                        itemWidthClass="w-[150px] md:w-[230px]"
                                    />
                                )}

                                {/* 3. Mais lojas da mesma cidade (fora do raio padrão de entrega) */}
                                {furtherDeliveryStores.length > 0 && (
                                    <HorizontalCarousel
                                        key={deliveryStoresFurtherSection?.id || "deliveryStoresFurther"}
                                        title={deliveryStoresFurtherSection?.title || `Mais lojas em ${selectedCityName}`}
                                        items={furtherDeliveryStores}
                                        seeAllHref={deliveryStoresFurtherSection?.seeMoreLink || undefined}
                                        renderItem={(item: any) => (
                                            <VitrineCard
                                                vitrine={item}
                                                userCoords={userCoords}
                                                locationContext={locationContext}
                                                className="w-full"
                                                showOpenStatus={true}
                                            />
                                        )}
                                        itemWidthClass="w-[270px] sm:w-[320px]"
                                    />
                                )}
                            </>
                        )}

                        <SponsoredAdsCarousel ads={homeAds || []} slot="home" title="Patrocinados na sua região" className="!mb-0 !px-0" />
                        <HomeSellerBanner />
                    </div>

                    {isAnnounceModalOpen && (
                        <QuickAnnounceModal
                            isOpen={isAnnounceModalOpen}
                            onClose={() => setIsAnnounceModalOpen(false)}
                            userProfile={userProfile}
                        />
                    )}

                    {renderAddressModal()}
                    {renderVisitorModal()}
                </div>
            )
        } else if (activeVertical === "produtos") {
            content = (
                <div className="w-full bg-white flex-grow dark:bg-dark-surface pb-28 lg:pb-12">
                    <HeroBanner href={exploreHref} />

                    <div className="mx-auto max-w-[1400px] px-4 xl:px-0 space-y-10">
                        <SponsoredAdsCarousel ads={homeAds || []} slot="home" title="Patrocinados na sua região" className="!mb-0 !px-0" />

                        {productSection && productSection.items.length > 0 && (
                            <HorizontalCarousel
                                key={productSection.id}
                                title={productSection.title}
                                items={productSection.items}
                                seeAllHref={productSection.seeMoreLink || undefined}
                                renderItem={(item: any) => <ItemCard product={item} userCoords={userCoords} locationContext={locationContext} className="w-full" />}
                                itemWidthClass="w-[150px] md:w-[230px]"
                            />
                        )}

                        {vitrineSection && vitrineSection.items.length > 0 && (
                            <HorizontalCarousel
                                key={vitrineSection.id}
                                title={vitrineSection.title}
                                items={vitrineSection.items}
                                seeAllHref={vitrineSection.seeMoreLink || undefined}
                                renderItem={(item: any) => <VitrineCard vitrine={item} userCoords={userCoords} locationContext={locationContext} className="w-full" />}
                                itemWidthClass="w-[270px] sm:w-[320px]"
                            />
                        )}

                        {showBrasilTodoSection && dedupedBrasilTodo && (
                            <HorizontalCarousel
                                key={dedupedBrasilTodo.id}
                                title={dedupedBrasilTodo.title}
                                items={dedupedBrasilTodo.items}
                                seeAllHref={dedupedBrasilTodo.seeMoreLink || undefined}
                                renderItem={(item: any) => (
                                    <ItemCard
                                        product={item}
                                        userCoords={userCoords}
                                        locationContext={{ scope: "country" }}
                                        className="w-full"
                                    />
                                )}
                                itemWidthClass="w-[150px] md:w-[230px]"
                            />
                        )}

                        <HomeSellerBanner />
                    </div>

                    {isAnnounceModalOpen && (
                        <QuickAnnounceModal
                            isOpen={isAnnounceModalOpen}
                            onClose={() => setIsAnnounceModalOpen(false)}
                            userProfile={userProfile}
                        />
                    )}

                    {renderAddressModal()}
                    {renderVisitorModal()}
                </div>
            )
        } else if (activeVertical === "servicos") {
            const hasAnyServiceCarousel =
                Boolean(serviceSection && serviceSection.items.length > 0) ||
                Boolean(servicesStateSection && servicesStateSection.items.length > 0) ||
                Boolean(servicesBrasilSection && servicesBrasilSection.items.length > 0)

            content = (
                <div className="w-full bg-white flex-grow dark:bg-dark-surface pb-28 lg:pb-12">
                    <div className="mx-auto max-w-[1400px] px-4 xl:px-0 pt-6 space-y-10">
                        <SponsoredAdsCarousel ads={homeAds || []} slot="home" title="Patrocinados na sua região" className="!mb-0 !px-0" />

                        {/* 1. Serviços perto de você (cidade do usuário) */}
                        {serviceSection && serviceSection.items.length > 0 && (
                            <HorizontalCarousel
                                key={serviceSection.id}
                                title={serviceSection.title}
                                items={serviceSection.items}
                                seeAllHref={serviceSection.seeMoreLink || undefined}
                                renderItem={(item: any) => (
                                    <ItemCard
                                        product={item}
                                        userCoords={userCoords}
                                        locationContext={locationContext}
                                        className="w-full"
                                    />
                                )}
                                itemWidthClass="w-[150px] md:w-[230px]"
                            />
                        )}

                        {/* 2. Serviços em outras cidades do seu estado (estilo OLX) */}
                        {servicesStateSection && servicesStateSection.items.length > 0 && (
                            <HorizontalCarousel
                                key={servicesStateSection.id}
                                title={servicesStateSection.title}
                                items={servicesStateSection.items}
                                seeAllHref={servicesStateSection.seeMoreLink || undefined}
                                renderItem={(item: any) => (
                                    <ItemCard
                                        product={item}
                                        userCoords={userCoords}
                                        locationContext={{ scope: "state" }}
                                        className="w-full"
                                    />
                                )}
                                itemWidthClass="w-[150px] md:w-[230px]"
                            />
                        )}

                        {/* 3. Serviços em todo o Brasil */}
                        {servicesBrasilSection && servicesBrasilSection.items.length > 0 && (
                            <HorizontalCarousel
                                key={servicesBrasilSection.id}
                                title={servicesBrasilSection.title}
                                items={servicesBrasilSection.items}
                                seeAllHref={servicesBrasilSection.seeMoreLink || undefined}
                                renderItem={(item: any) => (
                                    <ItemCard
                                        product={item}
                                        userCoords={userCoords}
                                        locationContext={{ scope: "country" }}
                                        className="w-full"
                                    />
                                )}
                                itemWidthClass="w-[150px] md:w-[230px]"
                            />
                        )}

                        {!hasAnyServiceCarousel && (
                            <InfoCard
                                color="gray"
                                title={`Ainda não há serviços em ${selectedCityName || "sua cidade"}`}
                                message="Você é prestador de serviço ou tem salão, oficina ou assistência? Cadastre-se grátis na Dudit."
                                rightElement={
                                    <Button size="sm" onClick={() => setIsAnnounceModalOpen(true)}>
                                        Oferecer meus serviços
                                    </Button>
                                }
                            />
                        )}

                        <IndiqueEGanheBanner />
                        <HomeSellerBanner />
                    </div>

                    {isAnnounceModalOpen && (
                        <QuickAnnounceModal
                            isOpen={isAnnounceModalOpen}
                            onClose={() => setIsAnnounceModalOpen(false)}
                            userProfile={userProfile}
                        />
                    )}

                    {renderAddressModal()}
                    {renderVisitorModal()}
                </div>
            )
        } else {
        content = (
            <div className="w-full bg-white flex-grow dark:bg-dark-surface pb-28 lg:pb-12">
                <HeroBanner href={exploreHref} />

                <div className="mx-auto max-w-[1400px] px-4 xl:px-0 space-y-10">
                    {/* Publicidade logo abaixo do banner do topo */}
                    <SponsoredAdsCarousel ads={homeAds || []} slot="home" title="Patrocinados na sua região" className="!mb-0 !px-0" />

                    {/* 1. Seção de Lojas e Vitrines */}
                    {vitrineSection && vitrineSection.items.length > 0 && (
                        <HorizontalCarousel
                            key={vitrineSection.id}
                            title={vitrineSection.title}
                            items={vitrineSection.items}
                            seeAllHref={vitrineSection.seeMoreLink || undefined}
                            renderItem={(item: any) => <VitrineCard vitrine={item} userCoords={userCoords} locationContext={locationContext} className="w-full" />}
                            itemWidthClass="w-[270px] sm:w-[320px]"
                        />
                    )}

                    {/* Recomendações personalizadas estilo OLX (produtos e serviços) */}
                    {HOME_PERSONALIZED_RECOMMENDATIONS_ENABLED && (
                        <PersonalizedRecommendationsSection
                            citySlug={selectedCitySlug}
                            userCoords={userCoords}
                            locationContext={locationContext}
                            isLoggedIn={Boolean(user)}
                            onLoaded={setPersonalizedMeta}
                        />
                    )}

                    {/* 2. Seção de Produtos */}
                    {productSection && productSection.items.length > 0 && (
                        <>
                            <HorizontalCarousel
                                key={productSection.id}
                                title={productSection.title}
                                items={productSection.items}
                                seeAllHref={productSection.seeMoreLink || undefined}
                                renderItem={(item: any) => <ItemCard product={item} userCoords={userCoords} locationContext={locationContext} className="w-full" />}
                                itemWidthClass="w-[150px] md:w-[230px]"
                            />
                        </>
                    )}

                    {/* Banner Indique e Ganhe acima da seção de serviços */}
                    <IndiqueEGanheBanner />

                    {/* 3. Seção de Serviços */}
                    {serviceSection && serviceSection.items.length > 0 && (
                        <HorizontalCarousel
                            key={serviceSection.id}
                            title={serviceSection.title}
                            items={serviceSection.items}
                            seeAllHref={serviceSection.seeMoreLink || undefined}
                            renderItem={(item: any) => <ItemCard product={item} userCoords={userCoords} locationContext={locationContext} className="w-full" />}
                            itemWidthClass="w-[150px] md:w-[230px]"
                        />
                    )}

                    {/* Bloco de confiança (2x2 no celular) acima de Destaques em todo o Brasil */}
                    <section aria-label="Como funciona comprar na Dudit" className="grid grid-cols-2 lg:grid-cols-4 gap-0">
                        {trustCards.map((card, idx) => {
                            const Icon = card.icon
                            const mobileRightBorder = idx % 2 === 0 ? "border-r border-dashed border-brand-border dark:border-dark-border" : ""
                            const mobileBottomBorder = idx < 2 ? "border-b border-dashed border-brand-border dark:border-dark-border lg:border-b-0" : ""
                            const desktopRightBorder = idx < trustCards.length - 1
                                ? "lg:border-r lg:border-dashed lg:border-brand-border dark:lg:border-dark-border"
                                : "lg:border-r-0"
                            return (
                                <div
                                    key={card.title}
                                    className={`py-5 px-4 md:py-6 md:px-6 ${mobileRightBorder} ${mobileBottomBorder} ${desktopRightBorder}`}
                                >
                                    <div className="flex items-center gap-3 mb-2.5">
                                        <div className="w-9 h-9 md:w-10 md:h-10 bg-brand-dark dark:bg-dark-border/50 rounded-full flex items-center justify-center shrink-0">
                                            <Icon size={18} className="text-brand-green" />
                                        </div>
                                        <h2 className="text-sm md:text-base font-bold text-brand-dark dark:text-dark-heading leading-snug">
                                            {card.title}
                                        </h2>
                                    </div>
                                    <p className="text-xs md:text-sm text-brand-inactive-text dark:text-dark-body leading-relaxed">
                                        {card.description}
                                    </p>
                                </div>
                            )
                        })}
                    </section>

                    {/* 4. Seção de Destaques em todo o Brasil (oculta quando já está vendo o Brasil todo ou quando há menos de 4 itens distintos) */}
                    {showBrasilTodoSection && dedupedBrasilTodo && (
                        <HorizontalCarousel
                            key={dedupedBrasilTodo.id}
                            title={dedupedBrasilTodo.title}
                            items={dedupedBrasilTodo.items}
                            seeAllHref={dedupedBrasilTodo.seeMoreLink || undefined}
                            renderItem={(item: any) => (
                                <ItemCard
                                    product={item}
                                    userCoords={userCoords}
                                    locationContext={{ scope: "country" }}
                                    className="w-full"
                                />
                            )}
                            itemWidthClass="w-[150px] md:w-[230px]"
                        />
                    )}

                    {/* 5. Banner Venda na Dudit */}
                    <HomeSellerBanner />

                    {/* 7. Outras seções eventuais */}
                    {dedupedOtherSections.map((section) => {
                        const seeAllHref = section.seeMoreLink || undefined
                        if (section.id === "topVitrines") {
                            return (
                                <HorizontalCarousel
                                    key={section.id}
                                    title={section.title}
                                    items={section.items}
                                    seeAllHref={seeAllHref}
                                    renderItem={(item: any) => <VitrineCard vitrine={item} userCoords={userCoords} locationContext={locationContext} className="w-full" />}
                                    itemWidthClass="w-[270px] sm:w-[320px]"
                                />
                            )
                        }
                        return (
                            <HorizontalCarousel
                                key={section.id}
                                title={section.title}
                                items={section.items}
                                seeAllHref={seeAllHref}
                                renderItem={(item: any) => <ItemCard product={item} userCoords={userCoords} locationContext={locationContext} className="w-full" />}
                                itemWidthClass="w-[150px] md:w-[230px]"
                            />
                        )
                    })}
                </div>

                {isAnnounceModalOpen && (
                    <QuickAnnounceModal
                        isOpen={isAnnounceModalOpen}
                        onClose={() => setIsAnnounceModalOpen(false)}
                        userProfile={userProfile}
                    />
                )}

                {renderAddressModal()}
                {renderVisitorModal()}
            </div>
        )
        }
    }
    if (hideHeaderAndFooter) {
        return content
    }

    return (
        <div className="min-h-screen bg-white pt-[40px] lg:pt-[110px] font-sans flex flex-col dark:bg-dark-background">
            {/* Header com setView opcional para evitar erros */}
            <MarketplaceHeader currentView="home" userProfile={userProfile} cartCount={cartCount} activeVertical={activeVertical} />

            {/* Espaçador para o Header Fixo */}
            <div className="pt-[50px]" />

            {content}

            <MarketplaceFooter />
        </div>
    )
}
