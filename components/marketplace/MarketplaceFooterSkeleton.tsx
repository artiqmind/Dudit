import React from "react"
import { cn } from "@/lib/utils"

interface MarketplaceFooterSkeletonProps {
    /** Exibe o footer também no mobile, igual ao MarketplaceFooter. */
    showOnMobile?: boolean
    className?: string
}

/**
 * Placeholder do MarketplaceFooter usado nos estados de loading.
 *
 * Mantém a moldura real do footer (verde no tema claro, preto no tema escuro)
 * para que o rodapé nunca "desapareça" enquanto a página carrega: apenas o
 * conteúdo interno é trocado por barras de skeleton.
 */
const COLUMNS = [3, 5, 5, 5]
const COLUMN_WIDTHS = ["w-28", "w-36", "w-44", "w-24"]

const bar = "rounded bg-white/10"

export function MarketplaceFooterSkeleton({ showOnMobile = false, className }: MarketplaceFooterSkeletonProps) {
    return (
        <footer
            aria-hidden="true"
            aria-busy="true"
            className={cn(
                showOnMobile ? "block" : "hidden lg:block",
                "bg-brand-dark dark:bg-dark-surface py-16 border-t border-white/10 relative mt-auto w-full",
                className
            )}
        >
            <div className="max-w-[1400px] mx-auto px-4 lg:px-2 relative z-10 animate-pulse">
                {/* Seção Superior */}
                <div className="flex flex-col md:flex-row justify-between gap-12 mb-16">
                    {/* Logo + Descrição + Redes Sociais */}
                    <div className="md:w-1/3">
                        <div className={cn(bar, "h-10 w-[120px] mb-6")} />
                        <div className="max-w-sm space-y-2.5">
                            <div className={cn(bar, "h-3 w-full")} />
                            <div className={cn(bar, "h-3 w-[92%]")} />
                            <div className={cn(bar, "h-3 w-[68%]")} />
                        </div>
                        <div className="flex gap-4 mt-6">
                            <div className={cn(bar, "w-10 h-10 rounded-full")} />
                            <div className={cn(bar, "w-10 h-10 rounded-full")} />
                        </div>
                    </div>

                    {/* Colunas de Links */}
                    <div className="flex-1 flex flex-wrap justify-between gap-8">
                        {COLUMNS.map((itemCount, columnIndex) => (
                            <div key={columnIndex}>
                                <div className={cn(bar, "h-3.5 mb-6", COLUMN_WIDTHS[columnIndex])} />
                                <div className="space-y-3">
                                    {Array.from({ length: itemCount }).map((_, itemIndex) => (
                                        <div
                                            key={itemIndex}
                                            className={cn(bar, "h-3", itemIndex % 2 === 0 ? "w-32" : "w-24")}
                                        />
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Barra Inferior: Copyright + Links Legais */}
                <div className="flex flex-col md:flex-row justify-between items-center gap-6 border-t border-white/10 pt-8">
                    <div className={cn(bar, "h-3 w-56 max-w-full")} />
                    <div className="flex flex-wrap items-center justify-center gap-3">
                        <div className={cn(bar, "h-3 w-20")} />
                        <span className="w-1 h-1 rounded-full bg-white/20" />
                        <div className={cn(bar, "h-3 w-24")} />
                        <span className="w-1 h-1 rounded-full bg-white/20" />
                        <div className={cn(bar, "h-3 w-20")} />
                    </div>
                </div>
            </div>
        </footer>
    )
}

export default MarketplaceFooterSkeleton
