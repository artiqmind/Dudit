"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Button, RadioButton } from "@/components/reusable"
import { SlidersHorizontal, ListOrdered } from "lucide-react"
import { Badge } from "@/components/reusable/Badge"
import BottomSheet from "@/components/BottomSheet"
import {
    ChevronDownIcon,
    FilterIcon,
    GridIcon,
    PackageIcon,
    ServiceIcon,
    TruckIcon,
} from "@/lib/icons"

// useLayoutEffect no cliente (mede o header antes do paint) e useEffect no SSR.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect

type MobileVerticalOption = "delivery" | "produtos" | "servicos"

const VERTICAL_OPTIONS: { value: MobileVerticalOption; label: string }[] = [
    { value: "delivery", label: "Delivery" },
    { value: "produtos", label: "Produtos" },
    { value: "servicos", label: "Serviços" },
]

interface ExplorarMobileControlsProps {
    activeFiltersCount: number
    onOpenFilters: () => void
    onOpenSort: () => void
    isVisible?: boolean
    /** Classe de posicionamento vertical fixa. Quando omitida, a barra se posiciona logo abaixo do header. */
    topClassName?: string
    /**
     * Reserva no fluxo da página o espaço ocupado pelo header fixo + pela barra.
     * Necessário em páginas cujo conteúdo começa no topo do documento (sem
     * padding para o header), como a vitrine do vendedor no modo "Ver tudo".
     */
    reserveHeaderSpace?: boolean
    /**
     * Quando informado, usa o layout compacto estilo VendorPage:
     * seletor de vertical (Delivery / Produtos / Serviços) à esquerda +
     * botões circulares de Filtros e Ordenar à direita.
     */
    activeVertical?: "all" | MobileVerticalOption
    /** Cidade atual (slug) para preservar na navegação de Delivery e Serviços. */
    citySlug?: string | null
}

export function ExplorarMobileControls({
    activeFiltersCount,
    onOpenFilters,
    onOpenSort,
    isVisible: explicitIsVisible,
    topClassName,
    reserveHeaderSpace,
    activeVertical,
    citySlug,
}: ExplorarMobileControlsProps) {
    const router = useRouter()
    const [isVerticalSheetOpen, setIsVerticalSheetOpen] = useState(false)
    const [scrolled, setScrolled] = useState(true)
    const lastScrollY = useRef(0)
    // Altura real do header fixo mobile. A barra fica logo abaixo dele para
    // não sobrepor a linha de endereço / "Anunciar grátis".
    const [headerHeight, setHeaderHeight] = useState(84)
    const useCompactVerticalBar = activeVertical !== undefined

    useIsomorphicLayoutEffect(() => {
        if (topClassName) return

        const findVisibleHeader = () => Array.from(document.querySelectorAll<HTMLElement>("header")).find((el) => {
            const rect = el.getBoundingClientRect()
            return rect.width > 0 && rect.height > 0 && window.getComputedStyle(el).position === "fixed"
        })

        const updateHeaderHeight = () => {
            const header = findVisibleHeader()
            if (!header) return
            const next = header.getBoundingClientRect().height
            setHeaderHeight((prev) => (Math.abs(prev - next) < 0.5 ? prev : next))
        }

        updateHeaderHeight()

        const header = findVisibleHeader()
        const observer = header ? new ResizeObserver(updateHeaderHeight) : null
        if (header) observer?.observe(header)
        window.addEventListener("resize", updateHeaderHeight, { passive: true })

        return () => {
            observer?.disconnect()
            window.removeEventListener("resize", updateHeaderHeight)
        }
    }, [topClassName])

    useEffect(() => {
        if (explicitIsVisible !== undefined) return
        let ticking = false
        const onScroll = () => {
            if (ticking) return
            ticking = true
            window.requestAnimationFrame(() => {
                const y = window.scrollY

                // Perto do topo: mantém a barra visível.
                if (y <= 10) {
                    setScrolled(true)
                    lastScrollY.current = y
                    ticking = false
                    return
                }

                const delta = y - lastScrollY.current

                // Ignora micro-oscilações para não piscar a barra.
                if (Math.abs(delta) < 6) {
                    ticking = false
                    return
                }

                // Rolar para baixo esconde; rolar para cima mostra.
                setScrolled(delta < 0)
                lastScrollY.current = y
                ticking = false
            })
        }
        onScroll()
        window.addEventListener("scroll", onScroll, { passive: true })
        return () => window.removeEventListener("scroll", onScroll)
    }, [explicitIsVisible])

    const isVisible = explicitIsVisible !== undefined ? explicitIsVisible : (useCompactVerticalBar ? true : scrolled)

    const renderVerticalIcon = (vertical: "all" | MobileVerticalOption, size = 17) => {
        if (vertical === "delivery") return <TruckIcon size={size} />
        if (vertical === "produtos") return <PackageIcon size={size} />
        if (vertical === "servicos") return <ServiceIcon size={size} />
        return <GridIcon size={size} />
    }

    const currentVerticalLabel =
        activeVertical === "delivery"
            ? "Delivery"
            : activeVertical === "produtos"
                ? "Produtos"
                : activeVertical === "servicos"
                    ? "Serviços"
                    : "Explorar"

    const handleSelectVertical = (nextVertical: MobileVerticalOption) => {
        setIsVerticalSheetOpen(false)
        if (nextVertical === activeVertical) return
        const effectiveCity =
            citySlug && citySlug !== "brasil" && !citySlug.startsWith("estado-")
                ? citySlug
                : null
        if (nextVertical === "delivery") {
            router.push(effectiveCity ? `/delivery/${effectiveCity}` : "/delivery")
            return
        }
        if (nextVertical === "servicos") {
            router.push(effectiveCity ? `/servicos/${effectiveCity}` : "/servicos")
            return
        }
        router.push("/produtos")
    }

    return (
        <>
            {/* Espaço reservado (no fluxo) para o header fixo + esta barra. */}
            {reserveHeaderSpace && (
                <div
                    aria-hidden
                    className="lg:hidden"
                    style={{ height: headerHeight + 46 }}
                />
            )}
            <div
                style={topClassName ? undefined : { top: `${headerHeight}px` }}
                className={`lg:hidden fixed ${topClassName ?? ""} left-0 right-0 h-[46px] z-40 bg-brand-dark dark:bg-dark-surface border-b border-white/10 flex items-center ${useCompactVerticalBar ? "px-3 gap-2" : "px-4 gap-2"} transition-all duration-200 ${isVisible
                    ? "opacity-100 translate-y-0 pointer-events-auto"
                    : "opacity-0 -translate-y-2 pointer-events-none"
                    }`}
            >
                {useCompactVerticalBar ? (
                    <>
                        {/* Seletor de vertical (Delivery / Produtos / Serviços) estilo VendorPage */}
                        <button
                            type="button"
                            onClick={() => setIsVerticalSheetOpen(true)}
                            className="h-8 shrink-0 flex items-center gap-2 text-white hover:opacity-85 transition-opacity"
                            title="Selecionar tipo"
                        >
                            <span className="w-8 h-8 shrink-0 flex items-center justify-center text-white">
                                {renderVerticalIcon(activeVertical, 17)}
                            </span>
                            <span className="w-px h-5 bg-white/10 dark:bg-dark-border shrink-0" />
                            <span className="text-[13px] md:text-[14px] font-semibold text-white whitespace-nowrap pl-1">
                                {currentVerticalLabel}
                            </span>
                            <ChevronDownIcon size={15} className="text-white/70 shrink-0" />
                        </button>

                        {/* Espaço vazio no meio */}
                        <div className="flex-1 min-w-0" />

                        <div className="w-px h-5 bg-white/10 dark:bg-dark-border shrink-0" />

                        {/* Filtros (botão circular estilo VendorPage) */}
                        <button
                            type="button"
                            onClick={onOpenFilters}
                            className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full bg-white/10 border border-white/20 text-white relative"
                            title="Filtros"
                            aria-label="Filtros"
                        >
                            <FilterIcon size={16} />
                            {activeFiltersCount > 0 && (
                                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-brand-green text-white text-[9px] font-bold flex items-center justify-center">
                                    {activeFiltersCount}
                                </span>
                            )}
                        </button>

                        {/* Ordenar (botão circular estilo VendorPage) */}
                        <button
                            type="button"
                            onClick={onOpenSort}
                            className="w-8 h-8 shrink-0 flex items-center justify-center rounded-full bg-white/10 border border-white/20 text-white relative"
                            title="Ordenar"
                            aria-label="Ordenar"
                        >
                            <ListOrdered className="w-4 h-4" />
                        </button>
                    </>
                ) : (
                    <>
                        {/* Filtros Button */}
                        <Button
                            variant="outline"
                            onClick={onOpenFilters}
                            className="h-9 flex-1 flex items-center justify-center gap-2 relative bg-white/10 border-white/20 text-white hover:bg-white/20 hover:border-white/30 dark:bg-white/10 dark:border-white/20 dark:text-white dark:hover:bg-white/20"
                        >
                            <SlidersHorizontal className="w-4 h-4" />
                            <span className="text-xs font-medium">Filtros</span>
                            {activeFiltersCount > 0 && (
                                <Badge variant="green" icon={null} className="absolute top-0 right-0 transform translate-x-1 -translate-y-1 h-5 w-5 flex items-center justify-center p-0 text-[10px]">
                                    {activeFiltersCount}
                                </Badge>
                            )}
                        </Button>

                        {/* Ordenar Button */}
                        <Button
                            variant="outline"
                            onClick={onOpenSort}
                            className="h-9 flex-1 flex items-center justify-center gap-2 bg-white/10 border-white/20 text-white hover:bg-white/20 hover:border-white/30 dark:bg-white/10 dark:border-white/20 dark:text-white dark:hover:bg-white/20"
                        >
                            <ListOrdered className="w-4 h-4" />
                            <span className="text-xs font-medium">Ordenar</span>
                        </Button>
                    </>
                )}
            </div>

            {useCompactVerticalBar && (
                <BottomSheet
                    isOpen={isVerticalSheetOpen}
                    onClose={() => setIsVerticalSheetOpen(false)}
                    title="Selecione"
                >
                    <div className="px-5 pb-8">
                        {VERTICAL_OPTIONS.map((opt, i, arr) => {
                            const isSelected = activeVertical === opt.value
                            return (
                                <div
                                    key={opt.value}
                                    onClick={() => handleSelectVertical(opt.value)}
                                    className={`flex items-center justify-between py-5 cursor-pointer ${i < arr.length - 1 ? "border-b border-brand-border" : ""}`}
                                >
                                    <div className="flex items-center gap-3">
                                        <span className={isSelected ? "text-brand-green" : "text-brand-inactive-text dark:text-dark-body"}>
                                            {renderVerticalIcon(opt.value, 18)}
                                        </span>
                                        <span className={`text-[16px] ${isSelected ? "font-medium text-brand-green" : "font-normal text-brand-dark dark:text-dark-heading"}`}>
                                            {opt.label}
                                        </span>
                                    </div>
                                    <RadioButton
                                        name="marketplaceVertical"
                                        value={opt.value}
                                        checked={isSelected}
                                        onChange={() => {}}
                                    />
                                </div>
                            )
                        })}
                    </div>
                </BottomSheet>
            )}
        </>
    )
}
