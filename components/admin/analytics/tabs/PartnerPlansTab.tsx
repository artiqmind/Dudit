"use client"

import React, { useState, useMemo, useEffect } from "react"
import { AnimatePresence } from "framer-motion"
import {
    BriefcaseIcon,
    StoreIcon,
    CrownIcon,
    TrendingUpIcon,
} from "@/lib/icons"
import { IconPlaceholder, Pagination } from "@/components/reusable"
import FilterSheet, { FilterSectionConfig } from "@/components/reusable/FilterSheet"
import { HorizontalKPICard } from "@/components/erp/dashboard/cards/HorizontalKPICard"
import { FadeIn } from "@/components/animations/FadeIn"
import { useEntityState } from "@/hooks/use-entity-state"
import {
    isDatePeriodFilterActive,
    resolveDatePeriodBounds,
} from "@/lib/utils/filter-date-period"
import type { PartnerAnalyticsData, PlanChangeEvent } from "@/app/actions/admin/analytics"
import PartnerPlansPageControls, {
    INITIAL_PARTNER_PLANS_FILTERS,
    type PartnerPlansFilterState,
} from "../PartnerPlansPageControls"
import PartnerPlanChangeListRow, {
    PartnerPlanChangeMobileCard,
} from "../PartnerPlanChangeListRow"
import { PartnerPlanChangeDetailLoader } from "../PartnerPlanChangeDetailView"

interface PartnerPlansTabProps {
    data: PartnerAnalyticsData
}

const ITEMS_PER_PAGE = 8

type SortKey = "store" | "type" | "plan" | "date"
type SortDirection = "asc" | "desc"

export function PartnerPlansTab({ data }: PartnerPlansTabProps) {
    const { state: entityState, open: openEntity, close: closeEntity } = useEntityState()

    const [activeTab, setActiveTab] = useState<string>("all")
    const [search, setSearch] = useState("")
    const [filters, setFilters] = useState<PartnerPlansFilterState>(INITIAL_PARTNER_PLANS_FILTERS)
    const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false)
    const [page, setPage] = useState(1)
    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection } | null>({
        key: "date",
        direction: "desc",
    })

    const {
        periodRange,
        totalPartners,
        newPartners,
        newPartnersChange,
        activePartners,
        partnerRetentionRate,
        totalStores,
        planUpgrades,
        planDowngrades,
        planCancellations,
        recentPlanChanges,
    } = data

    const handleSort = (key: SortKey) => {
        setSortConfig((prev) => {
            if (prev?.key === key) {
                return { key, direction: prev.direction === "asc" ? "desc" : "asc" }
            }
            return { key, direction: "desc" }
        })
    }

    // Available plan names for the filter sheet
    const planOptions = useMemo(() => {
        const names = new Set<string>()
        recentPlanChanges.forEach((event) => {
            if (event.previousPlanName) names.add(event.previousPlanName)
            if (event.newPlanName && event.newPlanName !== "Cancelado") names.add(event.newPlanName)
        })
        return Array.from(names).sort((a, b) => a.localeCompare(b, "pt-BR"))
    }, [recentPlanChanges])

    const filterSections: FilterSectionConfig[] = useMemo(() => {
        const sections: FilterSectionConfig[] = [
            {
                id: "datePeriod",
                title: "Período",
                type: "date-period",
            },
        ]
        if (planOptions.length > 0) {
            sections.unshift({
                id: "plans",
                title: "Plano",
                type: "checkbox-list",
                options: planOptions,
            })
        }
        return sections
    }, [planOptions])

    const stats = useMemo(() => ({
        total: recentPlanChanges.length,
        upgrades: recentPlanChanges.filter((e) => e.eventType === "upgrade").length,
        downgrades: recentPlanChanges.filter((e) => e.eventType === "downgrade").length,
        cancellations: recentPlanChanges.filter((e) => e.eventType === "cancellation").length,
    }), [recentPlanChanges])

    const hasActiveFilters = useMemo(() => (
        search.trim().length > 0 ||
        activeTab !== "all" ||
        filters.plans.length > 0 ||
        isDatePeriodFilterActive(filters.datePeriod)
    ), [search, activeTab, filters])

    const filteredEvents = useMemo(() => {
        const term = search.trim().toLowerCase()
        const dateBounds = isDatePeriodFilterActive(filters.datePeriod)
            ? resolveDatePeriodBounds(filters.datePeriod)
            : { startYmd: null, endYmd: null }

        let result = recentPlanChanges.filter((event) => {
            if (activeTab !== "all" && event.eventType !== activeTab) return false

            if (filters.plans.length > 0) {
                const matchesPlan =
                    filters.plans.includes(event.previousPlanName) ||
                    filters.plans.includes(event.newPlanName)
                if (!matchesPlan) return false
            }

            if (term) {
                const haystack = [
                    event.storeName,
                    event.partnerName,
                    event.previousPlanName,
                    event.newPlanName,
                    event.reason,
                    event.eventTypeRaw,
                    event.partnerId,
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase()
                if (!haystack.includes(term)) return false
            }

            if (dateBounds.startYmd && new Date(event.createdAt) < new Date(dateBounds.startYmd)) return false
            if (dateBounds.endYmd && new Date(event.createdAt) > new Date(`${dateBounds.endYmd}T23:59:59`)) return false

            return true
        })

        if (sortConfig) {
            result = [...result].sort((a, b) => {
                let aVal: any = ""
                let bVal: any = ""
                switch (sortConfig.key) {
                    case "store":
                        aVal = (a.storeName || a.partnerName || "").toLowerCase()
                        bVal = (b.storeName || b.partnerName || "").toLowerCase()
                        break
                    case "type":
                        aVal = a.eventType || ""
                        bVal = b.eventType || ""
                        break
                    case "plan":
                        aVal = `${a.previousPlanName} ${a.newPlanName}`.toLowerCase()
                        bVal = `${b.previousPlanName} ${b.newPlanName}`.toLowerCase()
                        break
                    case "date":
                        aVal = new Date(a.createdAt).getTime()
                        bVal = new Date(b.createdAt).getTime()
                        break
                }
                if (aVal === bVal) return 0
                const cmp = aVal < bVal ? -1 : 1
                return sortConfig.direction === "asc" ? cmp : -cmp
            })
        }

        return result
    }, [recentPlanChanges, activeTab, filters, search, sortConfig])

    const totalPages = Math.max(1, Math.ceil(filteredEvents.length / ITEMS_PER_PAGE))
    const paginatedItems = useMemo(() => {
        const start = (page - 1) * ITEMS_PER_PAGE
        return filteredEvents.slice(start, start + ITEMS_PER_PAGE)
    }, [filteredEvents, page])

    // Reset page on tab/search/filter change
    useEffect(() => {
        setPage(1)
    }, [activeTab, search, filters])

    // Detail view via URL (?view=id)
    if (entityState.isOpen && entityState.action === "view" && entityState.entityId) {
        const selected = recentPlanChanges.find((event) => event.id === entityState.entityId) || null
        return (
            <PartnerPlanChangeDetailLoader
                eventId={entityState.entityId}
                initialEvent={selected}
                periodRange={periodRange}
                onBack={closeEntity}
            />
        )
    }

    const kpiItems = [
        {
            title: "Total de Parceiros",
            value: totalPartners.toLocaleString("pt-BR"),
            trend: `+${newPartners} criados no período`,
            subtext: `${newPartnersChange >= 0 ? `+${newPartnersChange}%` : `${newPartnersChange}%`} vs período anterior`,
            icon: BriefcaseIcon,
            iconBg: "bg-brand-green-light dark:bg-dark-border/50",
            iconColor: "text-brand-dark dark:text-dark-heading",
        },
        {
            title: "Parceiros Ativos",
            value: activePartners.toLocaleString("pt-BR"),
            trend: `${partnerRetentionRate}% retenção`,
            subtext: "Com assinatura ativa",
            icon: StoreIcon,
            iconBg: "bg-brand-green-light dark:bg-dark-border/50",
            iconColor: "text-brand-dark dark:text-dark-heading",
        },
        {
            title: "Lojas Ativas",
            value: totalStores.toLocaleString("pt-BR"),
            trend: "Na plataforma",
            subtext: "Lojas cadastradas e disponíveis",
            icon: TrendingUpIcon,
            iconBg: "bg-brand-green-light dark:bg-dark-border/50",
            iconColor: "text-brand-dark dark:text-dark-heading",
        },
        {
            title: "Mudanças de Plano",
            value: `+${planUpgrades} / -${planDowngrades} / -${planCancellations}`,
            trend: "Movimentação",
            subtext: "Upgrades / Downgrades / Cancelamentos",
            icon: CrownIcon,
            iconBg: "bg-brand-green-light dark:bg-dark-border/50",
            iconColor: "text-brand-dark dark:text-dark-heading",
        },
    ]

    return (
        <div className="flex flex-col gap-6">
            <style>{`
                .custom-scrollbar::-webkit-scrollbar { height: 8px; width: 8px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 9999px; border: 2px solid #fff; }
                .dark .custom-scrollbar::-webkit-scrollbar-thumb { background: #374151; border: 2px solid #1f2937; }
                .dark .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .hide-scrollbar::-webkit-scrollbar { display: none; }
                .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            `}</style>

            {/* Top KPI Cards */}
            <HorizontalKPICard items={kpiItems} />

            {/* Plan changes list - standard ERP pattern */}
            <div className="flex flex-col gap-2">
                <PartnerPlansPageControls
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    search={search}
                    onSearchChange={setSearch}
                    onOpenFilter={() => setIsFilterSheetOpen(true)}
                    filters={filters}
                    setFilters={setFilters}
                    hasActiveFilters={hasActiveFilters}
                    stats={stats}
                />

                <AnimatePresence mode="wait">
                    {paginatedItems.length === 0 ? (
                        <FadeIn key="empty" className="w-full flex items-center justify-center min-h-[360px]">
                            <IconPlaceholder
                                icon={CrownIcon}
                                containerSize="w-16 h-16 mb-2"
                                iconSize="w-6 h-6"
                                title="Nenhuma mudança de plano encontrada"
                                subtitle={hasActiveFilters
                                    ? "Tente ajustar seus filtros de busca."
                                    : "Nenhuma mudança de plano registrada neste período."}
                                itemButton={hasActiveFilters ? {
                                    text: "Limpar Filtros",
                                    action: () => {
                                        setSearch("")
                                        setFilters(INITIAL_PARTNER_PLANS_FILTERS)
                                        setActiveTab("all")
                                    },
                                    variant: "outline",
                                } : undefined}
                            />
                        </FadeIn>
                    ) : (
                        <FadeIn key="list" className="w-full space-y-4">
                            {/* Mobile View (Cards) */}
                            <div className="md:hidden flex flex-col w-full divide-y divide-brand-border dark:divide-dark-border">
                                {paginatedItems.map((event) => (
                                    <PartnerPlanChangeMobileCard
                                        key={event.id}
                                        event={event}
                                        onDetail={() => openEntity("view", event.id)}
                                    />
                                ))}
                            </div>

                            {/* Desktop View (Table) */}
                            <div className="hidden md:block w-full overflow-hidden rounded-xl relative">
                                <div className="overflow-x-auto pb-4 custom-scrollbar">
                                    <table className="w-full text-left border-separate border-spacing-0 min-w-[1000px]">
                                        <thead>
                                            <tr className="bg-brand-gray dark:bg-dark-border/50 select-none">
                                                <th
                                                    onClick={() => handleSort("store")}
                                                    className="py-3 px-2 pl-6 rounded-l-lg text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight cursor-pointer hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                                                >
                                                    Loja / Parceiro {sortConfig?.key === "store" ? (sortConfig.direction === "asc" ? "▲" : "▼") : ""}
                                                </th>
                                                <th
                                                    onClick={() => handleSort("type")}
                                                    className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight cursor-pointer hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                                                >
                                                    Mudança {sortConfig?.key === "type" ? (sortConfig.direction === "asc" ? "▲" : "▼") : ""}
                                                </th>
                                                <th
                                                    onClick={() => handleSort("plan")}
                                                    className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight cursor-pointer hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                                                >
                                                    Plano anterior → Novo plano {sortConfig?.key === "plan" ? (sortConfig.direction === "asc" ? "▲" : "▼") : ""}
                                                </th>
                                                <th className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight">
                                                    Motivo
                                                </th>
                                                <th className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight">
                                                    Valor
                                                </th>
                                                <th
                                                    onClick={() => handleSort("date")}
                                                    className="py-3 px-2 text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight text-center cursor-pointer hover:text-brand-dark dark:hover:text-dark-heading transition-colors"
                                                >
                                                    Data {sortConfig?.key === "date" ? (sortConfig.direction === "asc" ? "▲" : "▼") : ""}
                                                </th>
                                                <th className="py-3 px-2 pr-6 rounded-r-lg text-[13px] font-medium text-gray-500 dark:text-dark-body tracking-tight text-center">
                                                    Ações
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {paginatedItems.map((event) => (
                                                <PartnerPlanChangeListRow
                                                    key={event.id}
                                                    event={event}
                                                    onDetail={(item: PlanChangeEvent) => openEntity("view", item.id)}
                                                />
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Pagination */}
                            {totalPages > 1 && (
                                <div className="pt-4">
                                    <Pagination
                                        currentPage={page}
                                        totalPages={totalPages}
                                        onPageChange={setPage}
                                        fixedUntil="lg"
                                    />
                                </div>
                            )}
                        </FadeIn>
                    )}
                </AnimatePresence>
            </div>

            {/* Filter Sheet */}
            <FilterSheet
                isOpen={isFilterSheetOpen}
                onClose={() => setIsFilterSheetOpen(false)}
                sections={filterSections}
                filters={filters}
                setFilters={setFilters}
                onClear={() => {
                    setFilters(INITIAL_PARTNER_PLANS_FILTERS)
                    setIsFilterSheetOpen(false)
                }}
            />
        </div>
    )
}

export default PartnerPlansTab
