"use client"

import { HomeIcon, TruckIcon, ShoppingBagIcon, WrenchIcon } from "@/lib/icons"
import { IntentPrefetchLink } from "@/components/navigation/IntentPrefetchLink"
import { MARKETPLACE_VERTICALS, type MarketplaceVertical } from "@/lib/marketplace/verticals"

interface VerticalSwitcherProps {
    activeVertical: MarketplaceVertical
    className?: string
}

function VerticalIcon({ id, isActive }: { id: MarketplaceVertical; isActive: boolean }) {
    const colorClass = isActive
        ? "text-white dark:text-brand-dark"
        : "text-brand-green"

    switch (id) {
        case "delivery":
            return <TruckIcon size={16} className={colorClass} />
        case "produtos":
            return <ShoppingBagIcon size={16} className={colorClass} />
        case "servicos":
            return <WrenchIcon size={16} className={colorClass} />
        case "all":
        default:
            return <HomeIcon size={16} className={colorClass} />
    }
}

export function VerticalSwitcher({ activeVertical, className = "" }: VerticalSwitcherProps) {
    return (
        <nav
            aria-label="Modos de navegação da Dudit"
            className={`w-full bg-white/95 dark:bg-dark-surface/95 backdrop-blur-md border-b border-gray-100 dark:border-dark-border ${className}`}
        >
            <div className="mx-auto max-w-[1400px] px-4 xl:px-0 py-2.5">
                <div
                    className="flex items-center gap-2 overflow-x-auto scrollbar-none sm:justify-start"
                    style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                >
                    {MARKETPLACE_VERTICALS.map((vertical) => {
                        const isActive = activeVertical === vertical.id
                        return (
                            <IntentPrefetchLink
                                key={vertical.id}
                                href={vertical.href}
                                aria-current={isActive ? "page" : undefined}
                                className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold transition-all duration-200 select-none ${
                                    isActive
                                        ? "bg-brand-dark text-white dark:bg-brand-green dark:text-brand-dark shadow-sm"
                                        : "bg-gray-100/90 text-brand-dark hover:bg-gray-200/80 dark:bg-dark-border/40 dark:text-dark-heading dark:hover:bg-dark-border/70"
                                }`}
                            >
                                <VerticalIcon id={vertical.id} isActive={isActive} />
                                <span>{vertical.label}</span>
                            </IntentPrefetchLink>
                        )
                    })}
                </div>
            </div>
        </nav>
    )
}
