"use client"

import type React from "react"
import { useState, useRef, useEffect, useMemo } from "react"
import {
    GlobeIcon,
    MapPinIcon,
    ChevronDownIcon,
    SearchIcon,
    CheckIcon,
    XIcon,
} from "@/lib/icons"
import BottomSheet from "@/components/BottomSheet"
import { ESTADO_MAP } from "@/components/marketplace/explorar-constants"
import { getCitiesData } from "@/lib/data/cities-loader"

const STATES_ENTRIES = Object.entries(ESTADO_MAP).sort((a, b) =>
    a[1].localeCompare(b[1], "pt-BR"),
)

interface SearchRegionSelectorProps {
    citySlug: string | null
    savedCitySlug?: string | null
    savedCityLabel?: string | null
    onSelectSlug: (slug: string) => void
    onRequestLocation: () => void
    isLocationLoading?: boolean
    variant?: "desktop-bar" | "mobile-pill"
    formatCitySlugForDisplay: (slug: string) => string
    onOpenChange?: (open: boolean) => void
}

export const SearchRegionSelector: React.FC<SearchRegionSelectorProps> = ({
    citySlug,
    savedCitySlug,
    savedCityLabel,
    onSelectSlug,
    onRequestLocation,
    isLocationLoading = false,
    variant = "desktop-bar",
    formatCitySlugForDisplay,
    onOpenChange,
}) => {
    const [isOpen, setIsOpen] = useState(false)
    const [cityQuery, setCityQuery] = useState("")
    const [citiesList, setCitiesList] = useState<string[]>([])
    const containerRef = useRef<HTMLDivElement>(null)

    const setOpen = (next: boolean) => {
        setIsOpen(next)
        onOpenChange?.(next)
        if (!next) {
            setCityQuery("")
        }
    }

    useEffect(() => {
        if (isOpen && citiesList.length === 0) {
            getCitiesData().then(setCitiesList).catch(() => {})
        }
    }, [isOpen, citiesList.length])

    useEffect(() => {
        if (variant !== "desktop-bar" || !isOpen) return
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false)
            }
        }
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setOpen(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        document.addEventListener("keydown", handleKeyDown)
        return () => {
            document.removeEventListener("mousedown", handleClickOutside)
            document.removeEventListener("keydown", handleKeyDown)
        }
    }, [isOpen, variant])

    const activeScope = useMemo(() => {
        if (!citySlug || citySlug === "brasil") {
            return {
                kind: "country" as const,
                shortLabel: "BR",
                mobileLabel: "BR",
                fullLabel: "Todo o Brasil",
                activeUf: null as string | null,
            }
        }
        if (citySlug.startsWith("estado-")) {
            const uf = citySlug.replace("estado-", "").toLowerCase()
            const ufUpper = uf.toUpperCase()
            const stateName = ESTADO_MAP[uf] || ufUpper
            return {
                kind: "state" as const,
                shortLabel: ufUpper,
                mobileLabel: ufUpper,
                fullLabel: `${stateName} (${ufUpper})`,
                activeUf: uf,
            }
        }
        const formatted = formatCitySlugForDisplay(citySlug)
        const cityOnly = formatted.split(" - ")[0] || formatted
        const ufUpper = citySlug.split("-").pop()?.toUpperCase() || ""
        return {
            kind: "city" as const,
            shortLabel: formatted,
            mobileLabel: cityOnly.length > 10 ? ufUpper || cityOnly : cityOnly,
            fullLabel: formatted,
            activeUf: null as string | null,
        }
    }, [citySlug, formatCitySlugForDisplay])

    const filteredCities = useMemo(() => {
        const trimmed = cityQuery.trim()
        if (trimmed.length < 2 || citiesList.length === 0) return []
        const q = trimmed
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[-\s]+/g, " ")
            .trim()
        return citiesList
            .filter((slug) => {
                const norm = slug
                    .toLowerCase()
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .replace(/[-\s]+/g, " ")
                return norm.includes(q)
            })
            .slice(0, 5)
    }, [cityQuery, citiesList])

    const handlePick = (slug: string) => {
        setOpen(false)
        onSelectSlug(slug)
    }

    const renderPanelContent = () => (
        <div className="flex flex-col">
            {/* Header */}
            <div className="px-4 pt-4 pb-3 border-b border-gray-100 dark:border-dark-border flex items-start justify-between gap-2">
                <div>
                    <h4 className="text-[14px] font-bold text-brand-dark dark:text-dark-heading leading-tight">
                        Onde você quer buscar?
                    </h4>
                    <p className="text-[12px] text-brand-inactive-text dark:text-dark-body mt-0.5">
                        Alterne entre delivery local, seu estado ou todo o Brasil
                    </p>
                </div>
                {variant === "desktop-bar" && (
                    <button
                        type="button"
                        onClick={() => setOpen(false)}
                        className="p-1 rounded-full text-gray-400 hover:text-brand-dark dark:hover:text-dark-heading hover:bg-gray-100 dark:hover:bg-dark-border/40 transition-colors"
                        aria-label="Fechar"
                    >
                        <XIcon size={15} />
                    </button>
                )}
            </div>

            {/* Quick Scopes: Brasil + Saved City + GPS */}
            <div className="p-3 space-y-1.5 border-b border-gray-100 dark:border-dark-border">
                <button
                    type="button"
                    onClick={() => handlePick("brasil")}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                        activeScope.kind === "country"
                            ? "bg-brand-green/10 border border-brand-green/30"
                            : "hover:bg-brand-gray dark:hover:bg-dark-border/30 border border-transparent"
                    }`}
                >
                    <div className="w-8 h-8 rounded-full bg-brand-green/15 text-brand-green flex items-center justify-center shrink-0">
                        <GlobeIcon size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                            <span className="text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                                Todo o Brasil
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-green/15 text-brand-green">
                                BR
                            </span>
                        </div>
                        <p className="text-[11px] text-brand-inactive-text dark:text-dark-body truncate">
                            Envio nacional (Correios e transportadoras)
                        </p>
                    </div>
                    {activeScope.kind === "country" && (
                        <CheckIcon size={16} className="text-brand-green shrink-0" />
                    )}
                </button>

                {savedCitySlug && savedCityLabel && (
                    <button
                        type="button"
                        onClick={() => handlePick(savedCitySlug)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                            citySlug === savedCitySlug
                                ? "bg-brand-green/10 border border-brand-green/30"
                                : "hover:bg-brand-gray dark:hover:bg-dark-border/30 border border-transparent"
                        }`}
                    >
                        <div className="w-8 h-8 rounded-full bg-brand-orange/15 text-brand-orange flex items-center justify-center shrink-0">
                            <MapPinIcon size={16} />
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                                <span className="text-[13px] font-bold text-brand-dark dark:text-dark-heading truncate">
                                    {savedCityLabel}
                                </span>
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-orange/15 text-brand-orange shrink-0">
                                    Local
                                </span>
                            </div>
                            <p className="text-[11px] text-brand-inactive-text dark:text-dark-body truncate">
                                Lojas e delivery perto do seu endereço
                            </p>
                        </div>
                        {citySlug === savedCitySlug && (
                            <CheckIcon size={16} className="text-brand-green shrink-0" />
                        )}
                    </button>
                )}

                {/* Search city + GPS row */}
                <div className="pt-1 flex items-center gap-2">
                    <div className="relative flex-1 flex items-center h-[36px] bg-brand-gray dark:bg-dark-border/30 rounded-full px-3 border border-transparent focus-within:border-brand-green/50 transition-colors">
                        <SearchIcon size={14} className="text-brand-inactive-text shrink-0 mr-2" />
                        <input
                            type="text"
                            value={cityQuery}
                            onChange={(e) => setCityQuery(e.target.value)}
                            placeholder="Buscar cidade... (ex: Bauru)"
                            className="bg-transparent border-none outline-none text-[13px] text-brand-dark dark:text-dark-heading placeholder-gray-400 w-full"
                        />
                        {cityQuery && (
                            <button
                                type="button"
                                onClick={() => setCityQuery("")}
                                className="text-gray-400 hover:text-brand-dark dark:hover:text-dark-heading p-0.5"
                                aria-label="Limpar cidade"
                            >
                                <XIcon size={13} />
                            </button>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setOpen(false)
                            onRequestLocation()
                        }}
                        disabled={isLocationLoading}
                        title="Usar minha localização atual"
                        className="h-[36px] px-3 rounded-full border border-brand-border dark:border-dark-border text-[12px] font-medium text-brand-dark dark:text-dark-heading hover:border-brand-green hover:text-brand-green flex items-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
                    >
                        <MapPinIcon size={14} className="text-brand-green shrink-0" />
                        <span>{isLocationLoading ? "..." : "Perto de mim"}</span>
                    </button>
                </div>

                {filteredCities.length > 0 && (
                    <div className="pt-1 space-y-0.5">
                        {filteredCities.map((slug) => (
                            <button
                                key={slug}
                                type="button"
                                onClick={() => handlePick(slug)}
                                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] text-brand-dark dark:text-dark-heading hover:bg-brand-gray dark:hover:bg-dark-border/30 transition-colors text-left"
                            >
                                <span className="flex items-center gap-2 truncate">
                                    <MapPinIcon size={13} className="text-brand-inactive-text shrink-0" />
                                    <span className="truncate">{formatCitySlugForDisplay(slug)}</span>
                                </span>
                                {citySlug === slug && (
                                    <CheckIcon size={14} className="text-brand-green shrink-0" />
                                )}
                            </button>
                        ))}
                    </div>
                )}

                {cityQuery.trim().length >= 2 && filteredCities.length === 0 && citiesList.length > 0 && (
                    <p className="text-center text-[12px] text-brand-inactive-text py-2">
                        Nenhuma cidade encontrada para &ldquo;{cityQuery.trim()}&rdquo;
                    </p>
                )}
            </div>

            {/* States Grid (OLX style) */}
            <div className="p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body px-1 mb-2">
                    Filtrar por estado
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[210px] overflow-y-auto pr-1">
                    {STATES_ENTRIES.map(([uf, name]) => {
                        const isSelected = activeScope.activeUf === uf
                        return (
                            <button
                                key={uf}
                                type="button"
                                onClick={() => handlePick(`estado-${uf}`)}
                                title={name}
                                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-left text-[12px] transition-colors border ${
                                    isSelected
                                        ? "bg-brand-green/10 border-brand-green/40 text-brand-green font-bold"
                                        : "border-transparent hover:bg-brand-gray dark:hover:bg-dark-border/30 text-brand-dark dark:text-dark-heading"
                                }`}
                            >
                                <span
                                    className={`text-[11px] font-bold shrink-0 w-5 ${
                                        isSelected ? "text-brand-green" : "text-brand-inactive-text dark:text-dark-body"
                                    }`}
                                >
                                    {uf.toUpperCase()}
                                </span>
                                <span className="truncate">{name}</span>
                            </button>
                        )
                    })}
                </div>
            </div>
        </div>
    )

    if (variant === "mobile-pill") {
        return (
            <>
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation()
                        setOpen(true)
                    }}
                    aria-label={`Região da busca: ${activeScope.fullLabel}`}
                    className="shrink-0 flex items-center gap-1 pl-2 pr-1.5 py-1 border-l border-gray-200 dark:border-dark-border text-[12px] font-bold text-brand-dark dark:text-dark-heading hover:text-brand-green transition-colors"
                >
                    {activeScope.kind === "country" ? (
                        <GlobeIcon size={13} className="text-brand-green shrink-0" />
                    ) : (
                        <MapPinIcon size={13} className="text-brand-green shrink-0" />
                    )}
                    <span className="max-w-[74px] truncate">{activeScope.mobileLabel}</span>
                    <ChevronDownIcon size={12} className="text-gray-400 shrink-0" />
                </button>

                {isOpen && (
                    <BottomSheet isOpen={isOpen} onClose={() => setOpen(false)}>
                        <div className="pb-4">{renderPanelContent()}</div>
                    </BottomSheet>
                )}
            </>
        )
    }

    return (
        <div className="relative flex items-center h-full shrink-0" ref={containerRef}>
            <div className="h-5 w-px bg-gray-200 shrink-0" aria-hidden="true" />
            <button
                type="button"
                onClick={() => setOpen(!isOpen)}
                title={`Buscando em: ${activeScope.fullLabel}`}
                aria-expanded={isOpen}
                aria-haspopup="dialog"
                className="h-full px-3 flex items-center gap-1.5 text-[13px] font-semibold text-brand-dark hover:bg-gray-50 transition-colors cursor-pointer shrink-0"
            >
                {activeScope.kind === "country" ? (
                    <GlobeIcon size={14} className="text-brand-green shrink-0" />
                ) : (
                    <MapPinIcon size={14} className="text-brand-green shrink-0" />
                )}
                <span className="max-w-[130px] truncate">{activeScope.shortLabel}</span>
                <ChevronDownIcon
                    size={13}
                    className={`text-gray-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                    }`}
                />
            </button>

            {isOpen && (
                <div className="absolute top-[calc(100%+8px)] right-0 w-[390px] bg-white dark:bg-dark-surface rounded-2xl shadow-xl border border-gray-100 dark:border-dark-border overflow-hidden animate-fade-in z-[130]">
                    {renderPanelContent()}
                </div>
            )}
        </div>
    )
}
