"use client"

import React from "react"
import {
    Users,
    BriefcaseIcon,
    ShoppingCartIcon,
    CalendarIcon,
    TrendingUpIcon,
    ArrowDownIcon,
    StoreIcon,
    ArrowRightIcon,
    CrownIcon,
    CancelCircleIcon,
} from "@/lib/icons"
import { Badge, Button } from "@/components/reusable"
import { HorizontalKPICard } from "@/components/erp/dashboard/cards/HorizontalKPICard"
import { DashboardSectionCard } from "@/components/erp/dashboard/cards/DashboardSectionCard"
import type { OverviewAnalyticsData } from "@/app/actions/admin/analytics"

interface OverviewTabProps {
    data: OverviewAnalyticsData
    onNavigateTab: (tabId: string) => void
}

export function OverviewTab({ data, onNavigateTab }: OverviewTabProps) {
    const { periodRange, userStats, partnerStats, activityStats, plansStats } = data

    const kpiItems = [
        {
            title: "Total de Usuários",
            value: userStats.total.toLocaleString("pt-BR"),
            trend: `+${userStats.newPeriod} no período`,
            subtext: `${userStats.activePeriod} ativos | ${userStats.retentionRate}% retenção`,
            icon: Users,
            iconBg: "bg-brand-green-light dark:bg-dark-border/50",
            iconColor: "text-brand-dark dark:text-dark-heading",
        },
        {
            title: "Parceiros Cadastrados",
            value: partnerStats.total.toLocaleString("pt-BR"),
            trend: `+${partnerStats.newPeriod} novos`,
            subtext: `${partnerStats.totalStores} lojas ativas | ${partnerStats.activePeriod} parceiros ativos`,
            icon: BriefcaseIcon,
            iconBg: "bg-brand-green-light dark:bg-dark-border/50",
            iconColor: "text-brand-dark dark:text-dark-heading",
        },
        {
            title: "Pedidos no Período",
            value: activityStats.ordersCount.toLocaleString("pt-BR"),
            trend: `${activityStats.appointmentsCount} agendamentos`,
            subtext: periodRange.label,
            icon: ShoppingCartIcon,
            iconBg: "bg-brand-green-light dark:bg-dark-border/50",
            iconColor: "text-brand-dark dark:text-dark-heading",
        },
        {
            title: "Upgrades / Downgrades",
            value: `+${plansStats.upgrades} / -${plansStats.downgrades}`,
            trend: `${plansStats.cancellations} cancelamentos`,
            subtext: "Planos SaaS",
            icon: CrownIcon,
            iconBg: "bg-brand-green-light dark:bg-dark-border/50",
            iconColor: "text-brand-dark dark:text-dark-heading",
        },
    ]

    return (
        <div className="flex flex-col gap-6">
            {/* Top KPI Cards - Using HorizontalKPICard from ERP */}
            <HorizontalKPICard items={kpiItems} />

            {/* Middle Section: Platform Activity & Plan Changes */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <DashboardSectionCard
                    title="Atividade da Plataforma"
                    icon={TrendingUpIcon}
                    action={<Badge variant="blue" icon={null}>{periodRange.label}</Badge>}
                    className="lg:col-span-8"
                >
                    <div className="space-y-4">
                        <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                            Volume de operações e estrutura de parceiros acompanhados no período selecionado
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="p-4 rounded-[24px] bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-800">
                                <div className="flex items-center gap-2 text-xs font-bold text-brand-dark dark:text-dark-heading mb-1">
                                    <ShoppingCartIcon size={14} className="text-emerald-500" /> Pedidos
                                </div>
                                <div className="text-2xl font-bold text-brand-dark dark:text-dark-heading">
                                    {activityStats.ordersCount.toLocaleString("pt-BR")}
                                </div>
                                <div className="text-xs text-brand-inactive-text dark:text-dark-body mt-1">
                                    Pedidos criados no período
                                </div>
                            </div>

                            <div className="p-4 rounded-[24px] bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-800">
                                <div className="flex items-center gap-2 text-xs font-bold text-brand-dark dark:text-dark-heading mb-1">
                                    <CalendarIcon size={14} className="text-purple-500" /> Agendamentos
                                </div>
                                <div className="text-2xl font-bold text-brand-dark dark:text-dark-heading">
                                    {activityStats.appointmentsCount.toLocaleString("pt-BR")}
                                </div>
                                <div className="text-xs text-brand-inactive-text dark:text-dark-body mt-1">
                                    Serviços agendados na plataforma
                                </div>
                            </div>

                            <div className="p-4 rounded-[24px] bg-gray-50 dark:bg-gray-900/40 border border-gray-100 dark:border-gray-800">
                                <div className="flex items-center gap-2 text-xs font-bold text-brand-dark dark:text-dark-heading mb-1">
                                    <StoreIcon size={14} className="text-blue-500" /> Lojas Ativas
                                </div>
                                <div className="text-2xl font-bold text-brand-dark dark:text-dark-heading">
                                    {partnerStats.totalStores.toLocaleString("pt-BR")}
                                </div>
                                <div className="text-xs text-brand-inactive-text dark:text-dark-body mt-1">
                                    Lojas disponíveis na plataforma
                                </div>
                            </div>
                        </div>
                    </div>
                </DashboardSectionCard>

                <DashboardSectionCard
                    title="Mudanças de Plano"
                    icon={CrownIcon}
                    action={<Badge variant="green" icon={null}>Planos SaaS</Badge>}
                    className="lg:col-span-4 flex flex-col justify-between"
                >
                    <div className="flex flex-col gap-3">
                        <div className="p-3 rounded-[24px] bg-emerald-50/60 dark:bg-emerald-900/10 border border-emerald-100 dark:border-emerald-900/20 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-sm font-bold text-brand-dark dark:text-dark-heading">
                                <TrendingUpIcon size={15} className="text-brand-green" /> Upgrades
                            </div>
                            <Badge variant="green" icon={null}>{plansStats.upgrades}</Badge>
                        </div>

                        <div className="p-3 rounded-[24px] bg-orange-50/60 dark:bg-orange-900/10 border border-orange-100 dark:border-orange-900/20 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-sm font-bold text-brand-dark dark:text-dark-heading">
                                <ArrowDownIcon size={15} className="text-brand-orange" /> Downgrades
                            </div>
                            <Badge variant="orange" icon={null}>{plansStats.downgrades}</Badge>
                        </div>

                        <div className="p-3 rounded-[24px] bg-red-50/60 dark:bg-red-900/10 border border-red-100 dark:border-red-900/20 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-sm font-bold text-brand-dark dark:text-dark-heading">
                                <CancelCircleIcon size={15} className="text-brand-red" /> Cancelamentos
                            </div>
                            <Badge variant="red" icon={null}>{plansStats.cancellations}</Badge>
                        </div>
                    </div>

                    <div className="pt-4 border-t border-brand-border/40 dark:border-dark-border/40 mt-4">
                        <Button
                            variant="outline"
                            className="w-full text-xs font-semibold"
                            onClick={() => onNavigateTab("parceiros")}
                        >
                            Ver Parceiros & Planos <ArrowRightIcon size={14} className="ml-1" />
                        </Button>
                    </div>
                </DashboardSectionCard>
            </div>
        </div>
    )
}
