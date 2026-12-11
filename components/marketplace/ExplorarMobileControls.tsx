"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/reusable"
import { SlidersHorizontal, ListOrdered } from "lucide-react"
import { Badge } from "@/components/reusable/Badge"

interface ExplorarMobileControlsProps {
    activeFiltersCount: number
    onOpenFilters: () => void
    onOpenSort: () => void
    isVisible?: boolean
    /** Classe de posicionamento vertical (padrão: top-[52px]). */
    topClassName?: string
}

export function ExplorarMobileControls({
    activeFiltersCount,
    onOpenFilters,
    onOpenSort,
    isVisible: explicitIsVisible,
    topClassName = "top-[52px]",
}: ExplorarMobileControlsProps) {
    const [scrolled, setScrolled] = useState(true)
    const lastScrollY = useRef(0)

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

    const isVisible = explicitIsVisible !== undefined ? explicitIsVisible : scrolled

    return (
        <div
            className={`lg:hidden fixed ${topClassName} left-0 right-0 h-[46px] z-40 bg-brand-dark dark:bg-dark-surface border-b border-white/10 flex items-center px-4 gap-2 transition-all duration-200 ${
                isVisible
                    ? "opacity-100 translate-y-0 pointer-events-auto"
                    : "opacity-0 -translate-y-2 pointer-events-none"
            }`}
        >
            {/* Filtros Button */}
            <Button
                variant="outline"
                onClick={onOpenFilters}
                className="h-9 flex-1 flex items-center justify-center gap-2 relative bg-white/10 border-white/20 text-white hover:bg-white/20 hover:border-white/30 dark:bg-white/10 dark:border-white/20 dark:text-white dark:hover:bg-white/20"
            >
                <SlidersHorizontal className="w-4 h-4" />
                <span className="text-xs font-medium">Filtros</span>
                {activeFiltersCount > 0 && (
                    <Badge variant="green" className="absolute top-0 right-0 transform translate-x-1 -translate-y-1 h-5 w-5 flex items-center justify-center p-0 text-[10px]">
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
        </div>
    )
}
