"use client"

import { useState, useEffect, useMemo } from "react"
import Portal from "@/components/Portal"
import { Button, Checkbox, MoneyInput } from "@/components/reusable"
import { XIcon, CheckIcon, MapPinIcon, StarIcon } from "@/lib/icons"
import type { FilterConfig } from "./contextual-filters"
import {
    CONDITION_OPTIONS,
    DELIVERY_OPTIONS,
    RATING_OPTIONS,
    sortCategoriesOutrosLast,
    type DeliveryFilter,
} from "./explorar-filters"
import { motion, AnimatePresence, useMotionValue } from "framer-motion"
import { useMediaQuery } from "@/components/erp/hooks"
import { useModalLayer, useBodyScrollLock } from "@/lib/modal-stack"
import { useSwipeToDismiss } from "@/hooks/use-swipe-to-dismiss"

export interface AppliedFilters {
    type: string
    categories: string[]
    minPrice: string | number
    maxPrice: string | number
    promoOn: boolean
    condition?: string
    shipping?: boolean
    inStock?: boolean
    minRating?: number | null
    delivery?: DeliveryFilter
    maxDistanceKm?: number | null
    showcaseOnly?: boolean
    groupByProximity?: boolean
    brands?: string[]
    selectedBrands?: string[]
}

interface ExplorarFiltersBottomSheetProps {
    isOpen: boolean
    onClose: () => void
    onApply: (filters: AppliedFilters) => void
    onClear: () => void
    onCitySelect: () => void
    selectedCitySlug: string | null
    formatCitySlug: (slug: string) => string
    currentType: string
    selectedCategories: string[]
    selectedCondition?: string
    minPrice: string | number
    maxPrice: string | number
    promoOn: boolean
    typeOptions: { value: string; label: string }[]
    productCategories: { name: string; icon_url: string | null }[]
    serviceCategories: { name: string; icon_url: string | null }[]
    partnerCategories: { name: string; icon_url: string | null }[]
    shipping?: boolean
    inStock?: boolean
    userProfile?: any
    filterConfig?: FilterConfig
    minRating?: number | null
    delivery?: DeliveryFilter
    maxDistanceKm?: number | null
    showcaseOnly?: boolean
    groupByProximity?: boolean
    showProximityGrouping?: boolean
    brands?: string[]
    selectedBrands?: string[]
    /** Tipos (do filtro "Tipo") para os quais o filtro de marca se aplica. */
    brandTypes?: string[]
}

const DEFAULT_FILTER_CONFIG: FilterConfig = {
    showLocation: true,
    showType: true,
    showCategory: true,
    showPrice: true,
    showSort: true,
    showPromo: true,
    showShipping: true,
    showCondition: true,
    showRating: true,
    showDistance: true,
    showStoreFilters: true,
    showBrands: false,
}

export function ExplorarFiltersBottomSheet({
    isOpen,
    onClose,
    onApply,
    onClear,
    onCitySelect,
    selectedCitySlug,
    formatCitySlug,
    currentType,
    selectedCategories,
    selectedCondition,
    minPrice,
    maxPrice,
    promoOn,
    typeOptions,
    productCategories,
    serviceCategories,
    partnerCategories,
    shipping,
    filterConfig = DEFAULT_FILTER_CONFIG,
    minRating = null,
    delivery = "",
    maxDistanceKm = null,
    showcaseOnly = false,
    inStock = false,
    groupByProximity = true,
    showProximityGrouping = false,
    brands = [],
    selectedBrands = [],
    brandTypes = [],
}: ExplorarFiltersBottomSheetProps) {
    const isMobile = useMediaQuery("(max-width: 1023px)")

    // z-index dinâmico: abre acima de tudo que já estava aberto.
    const zIndex = useModalLayer(isOpen)
    useBodyScrollLock(isOpen)

    // Off-screen inicial da sheet mobile (sobe de baixo).
    const [initialY, setInitialY] = useState(() =>
        typeof window !== "undefined" ? window.innerHeight : 800
    )

    useEffect(() => {
        setInitialY(window.innerHeight)
    }, [])

    const y = useMotionValue(initialY)

    // Arrastar pelo handle para fechar (gesto nativo de bottom sheet).
    const swipe = useSwipeToDismiss({ y, onDismiss: onClose, armKey: isOpen })

    const [draftType, setDraftType] = useState(currentType)
    const [draftCategories, setDraftCategories] = useState<string[]>(selectedCategories)
    const [draftMinPrice, setDraftMinPrice] = useState<string | number>(minPrice)
    const [draftMaxPrice, setDraftMaxPrice] = useState<string | number>(maxPrice)
    const [draftPromo, setDraftPromo] = useState(promoOn)
    const [draftCondition, setDraftCondition] = useState(selectedCondition || "")
    const [draftShipping, setDraftShipping] = useState(shipping === true)
    const [draftInStock, setDraftInStock] = useState(inStock === true)
    const [draftMinRating, setDraftMinRating] = useState<number | null>(minRating)
    const [draftDelivery, setDraftDelivery] = useState<DeliveryFilter>(delivery)
    const [draftMaxDistance, setDraftMaxDistance] = useState<number | null>(maxDistanceKm)
    const [draftShowcaseOnly, setDraftShowcaseOnly] = useState(showcaseOnly)
    const [draftGroupByProximity, setDraftGroupByProximity] = useState(groupByProximity)
    const [draftBrands, setDraftBrands] = useState<string[]>(selectedBrands)

    useEffect(() => {
        if (!isOpen) return
        setDraftType(currentType)
        setDraftCategories(selectedCategories)
        setDraftMinPrice(minPrice)
        setDraftMaxPrice(maxPrice)
        setDraftPromo(promoOn)
        setDraftCondition(selectedCondition || "")
        setDraftShipping(shipping === true)
        setDraftInStock(inStock === true)
        setDraftMinRating(minRating)
        setDraftDelivery(delivery)
        setDraftMaxDistance(maxDistanceKm)
        setDraftShowcaseOnly(showcaseOnly)
        setDraftGroupByProximity(groupByProximity)
        setDraftBrands(selectedBrands)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen])

    // Mantém o rascunho do tipo sincronizado quando ele muda por fora
    // (ex.: pelo menu lateral da vitrine do vendedor) com o painel aberto.
    useEffect(() => {
        if (!isOpen) return
        setDraftType(currentType)
    }, [currentType, isOpen])

    const hasDraftFilters = (typeOptions.length > 0 && draftType !== currentType)
        || draftCategories.length > 0
        || !!draftMinPrice
        || !!draftMaxPrice
        || draftPromo
        || !!draftCondition
        || draftShipping
        || draftInStock
        || !!draftMinRating
        || !!draftDelivery
        || !!draftMaxDistance
        || draftShowcaseOnly
        || !draftGroupByProximity
        || draftBrands.length > 0

    const normalizedDraftType = (draftType || "").toLowerCase()
    const isStoreMode = normalizedDraftType === "vitrines" || normalizedDraftType === "negocios"

    const draftCategoryList = useMemo(() => {
        if (normalizedDraftType === "servicos") return sortCategoriesOutrosLast(serviceCategories)
        if (normalizedDraftType === "vitrines" || normalizedDraftType === "negocios") return sortCategoriesOutrosLast(partnerCategories)
        if (normalizedDraftType === "produtos") return sortCategoriesOutrosLast(productCategories)
        return []
    }, [normalizedDraftType, productCategories, serviceCategories, partnerCategories])

    const hasCategoriesToShow = draftCategoryList.length > 0

    const handleApply = () => {
        onApply({
            type: draftType,
            categories: draftCategories,
            minPrice: draftMinPrice,
            maxPrice: draftMaxPrice,
            promoOn: draftPromo,
            condition: draftCondition,
            shipping: draftShipping,
            inStock: draftInStock,
            minRating: draftMinRating,
            delivery: draftDelivery,
            maxDistanceKm: draftMaxDistance,
            showcaseOnly: draftShowcaseOnly,
            groupByProximity: draftGroupByProximity,
            brands: draftBrands,
        })
        onClose()
    }

    const handleClear = () => {
        onClear()
        onClose()
    }

    const handleTypeSelect = (value: string) => {
        const normalized = (value || "").toLowerCase()
        setDraftType(value)
        setDraftCategories([])
        if (normalized === "vitrines" || normalized === "negocios") {
            setDraftMinPrice("")
            setDraftMaxPrice("")
            setDraftPromo(false)
            setDraftCondition("")
            setDraftShipping(false)
        } else if (normalized === "servicos") {
            setDraftPromo(false)
            setDraftCondition("")
            setDraftShipping(false)
        } else if (normalized === "planos") {
            setDraftCondition("")
            setDraftShipping(false)
        }
    }

    const handleToggleCategory = (cat: string) => {
        setDraftCategories(prev => prev.includes(cat) ? [] : [cat])
    }

    const optionRowClass = (selected: boolean) => `flex w-full items-center justify-between text-left px-3 py-2 rounded-[8px] text-[15px] transition-colors gap-3 ${selected
        ? "bg-[#ecfdf5] dark:bg-brand-dark/10 text-brand-green font-semibold"
        : "text-brand-inactive-text dark:text-dark-body hover:bg-brand-gray dark:hover:bg-dark-border/50"
        }`

    const bodySections = (
        <>
            {/* Local Section */}
            {filterConfig.showLocation !== false && (
                <section>
                    <h4 className="mb-3 text-sm font-bold text-brand-dark dark:text-dark-heading">Local</h4>
                    <button
                        onClick={() => {
                            onCitySelect()
                            onClose()
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-gray-200 dark:border-dark-border px-3 py-2.5 text-left text-sm font-semibold text-brand-dark dark:text-dark-heading hover:border-brand-green transition-colors"
                    >
                        <span className="truncate">
                            {selectedCitySlug
                                ? formatCitySlug(selectedCitySlug)
                                : "Selecionar cidade"}
                        </span>
                        <MapPinIcon className="h-4 w-4 shrink-0 text-brand-green" />
                    </button>
                </section>
            )}

            {/* Type Section */}
            {filterConfig.showType !== false && (
                <section>
                    <h4 className="mb-3 text-sm font-bold text-brand-dark dark:text-dark-heading">Tipo</h4>
                    <div className="space-y-2">
                        {typeOptions.map((option) => (
                            <button
                                key={option.value}
                                onClick={() => handleTypeSelect(option.value)}
                                className={optionRowClass(draftType === option.value)}
                            >
                                <span>{option.label}</span>
                                {draftType === option.value && (
                                    <CheckIcon className="h-4 w-4" />
                                )}
                            </button>
                        ))}
                    </div>
                </section>
            )}

            {/* Condition Section */}
            {filterConfig.showCondition !== false && !isStoreMode && normalizedDraftType !== "servicos" && normalizedDraftType !== "planos" && (
                <section>
                    <h4 className="mb-3 text-sm font-bold text-brand-dark dark:text-dark-heading">Condição</h4>
                    <div className="space-y-2">
                        {CONDITION_OPTIONS.map((option) => (
                            <button
                                key={option.value}
                                onClick={() => setDraftCondition(option.value)}
                                className={optionRowClass(draftCondition === option.value)}
                            >
                                <span>{option.label}</span>
                                {draftCondition === option.value && (
                                    <CheckIcon className="h-4 w-4" />
                                )}
                            </button>
                        ))}
                    </div>
                </section>
            )}

            {/* Categories Section */}
            {filterConfig.showCategory !== false && hasCategoriesToShow && (
                <section>
                    <div className="mb-3 flex items-center justify-between gap-2">
                        <h4 className="text-sm font-bold text-brand-dark dark:text-dark-heading">Categorias</h4>
                        {draftCategories.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setDraftCategories([])}
                                className="text-xs font-semibold text-brand-green hover:underline"
                            >
                                Limpar
                            </button>
                        )}
                    </div>
                    <div className="space-y-2">
                        {draftCategoryList.map((cat) => {
                            const isSelected = draftCategories.includes(cat.name)
                            return (
                                <button
                                    key={cat.name}
                                    type="button"
                                    onClick={() => handleToggleCategory(cat.name)}
                                    className={optionRowClass(isSelected)}
                                >
                                    <span className="flex items-center gap-2.5 min-w-0">
                                        {cat.icon_url ? (
                                            <img
                                                src={cat.icon_url}
                                                alt={cat.name}
                                                className="h-5 w-5 object-contain shrink-0"
                                            />
                                        ) : (
                                            <span className="text-lg shrink-0">
                                                {normalizedDraftType === "servicos" ? "🔧" : isStoreMode ? "🏪" : "📦"}
                                            </span>
                                        )}
                                        <span className="min-w-0 truncate text-left">
                                            {cat.name}
                                        </span>
                                    </span>
                                    {isSelected && (
                                        <CheckIcon className="h-4 w-4 shrink-0" />
                                    )}
                                </button>
                            )
                        })}
                    </div>
                </section>
            )}

            {/* Brand Section */}
            {filterConfig.showBrands !== false && brands.length > 0 && (brandTypes.length === 0 || brandTypes.some((t) => t.toLowerCase() === normalizedDraftType)) && (
                <section>
                    <h4 className="mb-3 text-sm font-bold text-brand-dark dark:text-dark-heading">Marca</h4>
                    <div className="space-y-2">
                        {brands.map((brand) => {
                            const isSelected = draftBrands.includes(brand)
                            return (
                                <Checkbox
                                    key={brand}
                                    checked={isSelected}
                                    onChange={() => setDraftBrands(prev => prev.includes(brand) ? prev.filter(b => b !== brand) : [...prev, brand])}
                                    label={<span className="truncate">{brand}</span>}
                                    className="w-full px-1 py-1"
                                />
                            )
                        })}
                    </div>
                </section>
            )}

            {/* Price Section */}
            {filterConfig.showPrice !== false && !isStoreMode && (
                <section>
                    <h4 className="mb-3 text-sm font-bold text-brand-dark dark:text-dark-heading">Preço</h4>
                    <div className="grid grid-cols-2 gap-2">
                        <MoneyInput
                            value={draftMinPrice}
                            onChange={(val) => setDraftMinPrice(val > 0 ? val : "")}
                            placeholder="Mín."
                            className="h-10"
                        />
                        <MoneyInput
                            value={draftMaxPrice}
                            onChange={(val) => setDraftMaxPrice(val > 0 ? val : "")}
                            placeholder="Máx."
                            className="h-10"
                        />
                    </div>
                </section>
            )}

            {/* Rating Section */}
            {filterConfig.showRating !== false && (
                <section>
                    <h4 className="mb-3 text-sm font-bold text-brand-dark dark:text-dark-heading">Avaliação</h4>
                    <div className="space-y-2">
                        {RATING_OPTIONS.map((option) => {
                            const isSelected = (draftMinRating || 0) === option.value
                            return (
                                <button
                                    key={option.value}
                                    onClick={() => setDraftMinRating(option.value > 0 ? option.value : null)}
                                    className={optionRowClass(isSelected)}
                                >
                                    <span className="flex items-center gap-2">
                                        {option.value > 0 && <StarIcon className="h-4 w-4 text-brand-green fill-brand-green" />}
                                        {option.label}
                                    </span>
                                    {isSelected && (
                                        <CheckIcon className="h-4 w-4" />
                                    )}
                                </button>
                            )
                        })}
                    </div>
                </section>
            )}

            {/* Distância máxima (slider até 20km e opções rápidas) */}
            {filterConfig.showDistance !== false && (
                <section>
                    <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-bold text-brand-dark dark:text-dark-heading">Distância máxima</h4>
                        <span className={`text-xs font-semibold ${draftMaxDistance ? "text-brand-green" : "text-brand-inactive-text dark:text-dark-body"}`}>
                            {draftMaxDistance ? `Até ${draftMaxDistance} km` : "Qualquer distância"}
                        </span>
                    </div>

                    <div className="space-y-2 py-2">
                        <div className="relative flex items-center">
                            <input
                                type="range"
                                min="1"
                                max="20"
                                step="1"
                                value={draftMaxDistance ?? 20}
                                onChange={(e) => setDraftMaxDistance(Number(e.target.value))}
                                className={`w-full h-2 rounded-lg appearance-none cursor-pointer accent-brand-green transition-opacity ${draftMaxDistance ? "bg-gray-200 dark:bg-dark-border" : "bg-gray-200/70 dark:bg-dark-border/50 opacity-70"
                                    }`}
                                style={{
                                    background: draftMaxDistance
                                        ? `linear-gradient(to right, #79c325 0%, #79c325 ${((draftMaxDistance - 1) / 19) * 100}%, var(--dark-border, #e5e7eb) ${((draftMaxDistance - 1) / 19) * 100}%, var(--dark-border, #e5e7eb) 100%)`
                                        : undefined,
                                }}
                            />
                        </div>
                        <div className="relative w-full h-4 text-[11px] text-brand-inactive-text select-none">
                            {[
                                { value: 1, label: "1 km" },
                                { value: 5, label: "5 km" },
                                { value: 10, label: "10 km" },
                                { value: 15, label: "15 km" },
                                { value: 20, label: "20 km" },
                            ].map((mark) => {
                                const isMin = mark.value === 1
                                const isMax = mark.value === 20
                                const ratio = (mark.value - 1) / 19
                                const isSelected = draftMaxDistance === mark.value

                                return (
                                    <button
                                        key={mark.value}
                                        type="button"
                                        onClick={() => setDraftMaxDistance(mark.value)}
                                        style={
                                            isMin
                                                ? { left: 0 }
                                                : isMax
                                                    ? { right: 0 }
                                                    : {
                                                        left: `calc(8px + (100% - 16px) * ${ratio})`,
                                                        transform: "translateX(-50%)",
                                                    }
                                        }
                                        className={`absolute text-center hover:text-brand-green transition-colors cursor-pointer ${isSelected ? "font-bold text-brand-green" : ""
                                            }`}
                                    >
                                        {mark.label}
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5 mt-2">
                        {[
                            { value: null, label: "Qualquer" },
                            { value: 2, label: "2 km" },
                            { value: 5, label: "5 km" },
                            { value: 10, label: "10 km" },
                            { value: 20, label: "20 km" },
                        ].map((opt) => {
                            const isSelected = opt.value === null ? !draftMaxDistance : draftMaxDistance === opt.value
                            return (
                                <button
                                    key={opt.label}
                                    type="button"
                                    onClick={() => setDraftMaxDistance(opt.value)}
                                    className={`py-1.5 px-0.5 rounded-full text-xs font-semibold border transition-all text-center ${isSelected
                                        ? "bg-brand-green text-white border-brand-green shadow-xs"
                                        : "bg-white dark:bg-dark-surface text-brand-dark dark:text-dark-heading border-gray-200 dark:border-dark-border hover:border-brand-green/60"
                                        }`}
                                >
                                    {opt.label}
                                </button>
                            )
                        })}
                    </div>
                </section>
            )}

            {/* Store / Delivery filters (entrega / retirada / vitrine ativa) */}
            {filterConfig.showStoreFilters !== false && (isStoreMode || filterConfig.showStoreFilters === true) && (
                <>
                    <section>
                        <h4 className="mb-3 text-sm font-bold text-brand-dark dark:text-dark-heading">Entrega</h4>
                        <div className="space-y-2">
                            {DELIVERY_OPTIONS.filter((option) =>
                                isStoreMode ? true : (option.value === "entrega" || option.value === "retirada")
                            ).map((option) => {
                                const isSelected = draftDelivery === option.value
                                return (
                                    <button
                                        key={option.value || "todas"}
                                        onClick={() => setDraftDelivery(option.value)}
                                        className={optionRowClass(isSelected)}
                                    >
                                        <span>{option.label}</span>
                                        {isSelected && (
                                            <CheckIcon className="h-4 w-4" />
                                        )}
                                    </button>
                                )
                            })}
                        </div>
                    </section>

                    {isStoreMode && (
                        <section>
                            <Checkbox
                                checked={draftShowcaseOnly}
                                onChange={setDraftShowcaseOnly}
                                label="Vitrine online ativa"
                                className="w-full px-1 py-1"
                            />
                        </section>
                    )}
                </>
            )}

            {/* Promo Section */}
            {filterConfig.showPromo !== false && !isStoreMode && normalizedDraftType !== "servicos" && (
                <section>
                    <Checkbox
                        checked={draftPromo}
                        onChange={setDraftPromo}
                        label="Em promoção"
                        className="w-full px-1 py-1"
                    />
                </section>
            )}

            {/* Envio fácil Section */}
            {filterConfig.showShipping !== false && !isStoreMode && normalizedDraftType !== "servicos" && normalizedDraftType !== "planos" && (
                <section>
                    <Checkbox
                        checked={draftShipping}
                        onChange={setDraftShipping}
                        label="Envio fácil"
                        className="w-full px-1 py-1"
                    />
                </section>
            )}

            {/* Em estoque Section */}
            {!isStoreMode && normalizedDraftType !== "servicos" && normalizedDraftType !== "planos" && (
                <section>
                    <Checkbox
                        checked={draftInStock}
                        onChange={setDraftInStock}
                        label="Apenas em estoque"
                        className="w-full px-1 py-1"
                    />
                </section>
            )}

            {/* Agrupar por proximidade (seções de cidades vizinhas / envio fácil / Brasil) */}
            {showProximityGrouping && (
                <section>
                    <Checkbox
                        checked={draftGroupByProximity}
                        onChange={setDraftGroupByProximity}
                        label={
                            <span className="flex flex-col text-left">
                                <span>Agrupar por proximidade</span>
                                <span className="text-[11px] font-normal text-brand-inactive-text dark:text-dark-body">
                                    Separa cidades vizinhas, envio fácil e Brasil
                                </span>
                            </span>
                        }
                        className="w-full px-1 py-1"
                    />
                </section>
            )}
        </>
    )

    const footerButtons = (
        <>
            {hasDraftFilters && (
                <Button
                    onClick={handleClear}
                    variant="outline"
                    className="flex-1"
                >
                    Limpar
                </Button>
            )}
            <Button
                onClick={handleApply}
                className="flex-1"
            >
                Aplicar
            </Button>
        </>
    )

    return (
        <Portal>
            <AnimatePresence>
                {isOpen && (
                    isMobile ? (
                        <motion.div
                            key="mobile-filter-sheet-container"
                            className="fixed inset-0 flex items-end pointer-events-none z-[100]"
                            style={{ zIndex }}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.25 }}
                        >
                            <motion.div
                                key="mobile-filter-backdrop"
                                className="fixed inset-0 bg-black/60 pointer-events-auto"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 0.6 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                onClick={onClose}
                            />
                            <motion.div
                                key="mobile-filter-sheet"
                                className="relative w-full bg-white dark:bg-dark-surface shadow-2xl flex flex-col overflow-hidden rounded-t-3xl max-h-[85vh] pointer-events-auto"
                                style={{ y }}
                                initial={{ y: initialY }}
                                animate={{ y: 0 }}
                                exit={{ y: initialY }}
                                transition={{ type: "spring", stiffness: 260, damping: 30 }}
                                onClick={(e) => e.stopPropagation()}
                                {...swipe.layerProps}
                            >
                                <div
                                    {...swipe.handleProps}
                                    className="shrink-0 flex justify-center pt-3 pb-1 cursor-grab active:cursor-grab select-none touch-none"
                                >
                                    <div className="w-10 h-1.5 bg-gray-300 dark:bg-dark-border rounded-full" />
                                </div>
                                <header className="shrink-0 border-b border-brand-border p-6 flex justify-between items-center">
                                    <h2 className="text-xl font-bold text-brand-dark dark:text-dark-heading">Filtros</h2>
                                    <Button variant="filled" onClick={onClose} size="icon">
                                        <XIcon className="w-5 h-5" />
                                    </Button>
                                </header>
                                <div className="flex-1 overflow-y-auto custom-scrollbar">
                                    <div className="space-y-6 py-4 px-6">
                                        {bodySections}
                                    </div>
                                </div>
                                <footer className="shrink-0 border-t border-brand-border bg-white dark:bg-dark-surface p-4">
                                    <div className="flex items-center gap-4">
                                        {footerButtons}
                                    </div>
                                </footer>
                            </motion.div>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="desktop-filter-sheet-container"
                            className="fixed inset-0 pointer-events-none z-[100]"
                            style={{ zIndex }}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.25 }}
                        >
                            <motion.div
                                key="desktop-filter-backdrop"
                                className="fixed inset-0 bg-black/60 pointer-events-auto"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 0.6 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                onClick={onClose}
                            />
                            <motion.div
                                key="desktop-filter-sheet"
                                className="fixed right-4 top-4 bottom-4 w-96 max-w-[calc(100vw-2rem)] bg-white dark:bg-dark-surface shadow-2xl rounded-2xl overflow-hidden flex flex-col pointer-events-auto"
                                initial={{ x: "120%", opacity: 0 }}
                                animate={{ x: 0, opacity: 1 }}
                                exit={{ x: "120%", opacity: 0 }}
                                transition={{ type: "spring", stiffness: 260, damping: 30 }}
                                onClick={(e) => e.stopPropagation()}
                            >
                                <header className="border-b border-brand-border p-6 flex justify-between items-center shrink-0">
                                    <h2 className="text-xl font-bold text-brand-dark dark:text-dark-heading">Filtros</h2>
                                    <Button variant="filled" onClick={onClose} size="icon">
                                        <XIcon className="w-5 h-5" />
                                    </Button>
                                </header>

                                <div className="flex-1 overflow-y-auto custom-scrollbar">
                                    <div className="space-y-6 py-4 px-6">
                                        {bodySections}
                                    </div>
                                </div>

                                <footer className="shrink-0 border-t border-brand-border bg-white dark:bg-dark-surface p-4">
                                    <div className="flex items-center gap-4">
                                        {footerButtons}
                                    </div>
                                </footer>
                            </motion.div>
                        </motion.div>
                    )
                )}
            </AnimatePresence>
        </Portal>
    )
}
