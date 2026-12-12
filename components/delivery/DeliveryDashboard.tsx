"use client"

import React, { useState, useMemo, useEffect } from "react"
import Link from "next/link"
import { FadeIn } from "@/components/animations/FadeIn"
import { Button, FormSection, IconPlaceholder, ListItem } from "@/components/reusable"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { ReferralHomeBanner } from "@/components/erp/quick-mode/ReferralHomeBanner"
import { HorizontalKPICard } from "@/components/erp/dashboard/cards/HorizontalKPICard"
import { toast } from "@/hooks/use-notification"
import { setMyDeliveryAvailabilityAction } from "@/app/actions/delivery-drivers"
import {
    DRIVER_AVAILABILITY_EVENT,
    DRIVER_LOCATION_EVENT,
    type DriverLocationBeaconState,
    type DriverPositionQuality,
} from "./DriverLocationBeacon"
import { CancelCircleIcon, CheckCircleIcon, ClockIcon, HelpCircleIcon, MessageCircleIcon, MoneyIcon, ReloadIcon, TruckIcon } from "@/lib/icons"
import { formatCurrency } from "@/lib/utils"
import DeliveryAssignmentListRow, {
    type DeliveryAssignmentItem,
} from "./DeliveryAssignmentListRow"

interface DeliveryDashboardProps {
    dashboard: {
        pending?: number
        in_progress?: number
        completed?: number
        availability?: "available" | "offline" | "occupied" | string
        position_quality?: DriverPositionQuality
        location_source?: string | null
        located_at?: string | null
        reject_streak?: number
        declined?: number
    } | null
    deliveries: DeliveryAssignmentItem[]
}

export default function DeliveryDashboard({ dashboard, deliveries = [] }: DeliveryDashboardProps) {
    const [availability, setAvailability] = useState<string>(String(dashboard?.availability || "offline"))
    const [positionQuality, setPositionQuality] = useState<DriverPositionQuality>(dashboard?.position_quality || "unknown")
    const [saving, setSaving] = useState(false)
    const [recentTab, setRecentTab] = useState<"all" | "pending" | "in_progress" | "completed">("all")

    useEffect(() => {
        const handleLoc = (event: Event) => {
            const detail = (event as CustomEvent<DriverLocationBeaconState>).detail
            if (detail?.quality) setPositionQuality(detail.quality)
        }
        const handleAvail = (event: Event) => {
            const detail = (event as CustomEvent<{ status: string }>).detail
            if (detail?.status) setAvailability(detail.status)
        }
        window.addEventListener(DRIVER_LOCATION_EVENT, handleLoc)
        window.addEventListener(DRIVER_AVAILABILITY_EVENT, handleAvail)
        return () => {
            window.removeEventListener(DRIVER_LOCATION_EVENT, handleLoc)
            window.removeEventListener(DRIVER_AVAILABILITY_EVENT, handleAvail)
        }
    }, [])

    const changeAvailability = async (value: "available" | "offline") => {
        setSaving(true)
        const result = await setMyDeliveryAvailabilityAction(value)
        setSaving(false)
        if (!result.success) {
            toast.error(result.error || "Não foi possível atualizar a disponibilidade.")
            return
        }
        setAvailability(value)
        window.dispatchEvent(new CustomEvent(DRIVER_AVAILABILITY_EVENT, { detail: { status: value } }))
        toast.success(value === "available" ? "Você está online para receber entregas!" : "Você está offline.")
    }

    const filteredDeliveries = useMemo(() => deliveries.filter((item) => {
        if (recentTab === "pending") return ["assigned", "accepted"].includes(item.status)
        if (recentTab === "in_progress") return ["picked_up", "out_for_delivery"].includes(item.status)
        if (recentTab === "completed") return item.status === "delivered"
        return true
    }), [deliveries, recentTab])

    const isAvailable = availability === "available"
    const isOccupied = availability === "occupied"
    const completedEarnings = deliveries
        .filter((item) => item.status === "delivered")
        .reduce((total, item) => total + Number(item.delivery_fee || 0), 0)

    return (
        <FadeIn className="flex h-full flex-col bg-white transition-colors duration-300 dark:bg-dark-background">
            <ERPPageHeader title="Início" />
            <div className="mx-auto flex w-full flex-col gap-8 px-4 pb-20 pt-4 md:px-8">
                <header className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                    <div>
                        <h1 className="text-[32px] font-bold leading-tight tracking-tight text-brand-dark dark:text-dark-heading">Início</h1>
                        <p className="mt-1 text-sm font-medium text-brand-inactive-text dark:text-dark-body">Acompanhe seus ganhos, entregas e disponibilidade.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2 rounded-2xl border border-brand-border bg-white p-1.5 shadow-xs dark:border-dark-border dark:bg-dark-surface">
                            <span className="flex items-center gap-2 pl-2.5 pr-1 text-xs font-bold text-brand-dark dark:text-dark-heading">
                                <span className={`h-2.5 w-2.5 rounded-full ${isOccupied ? "animate-pulse bg-amber-500" : isAvailable ? "animate-pulse bg-emerald-500" : "bg-gray-400"}`} />
                                {isOccupied ? "Ocupado" : isAvailable ? "Disponível" : "Offline"}
                            </span>
                            <select
                                aria-label="Disponibilidade para entregas"
                                value={isOccupied ? "available" : availability}
                                onChange={(event) => changeAvailability(event.target.value as "available" | "offline")}
                                disabled={saving || isOccupied}
                                className="cursor-pointer rounded-xl border border-brand-border bg-brand-gray px-3 py-1.5 text-xs font-semibold text-brand-dark outline-none disabled:opacity-50 dark:border-dark-border dark:bg-dark-border dark:text-dark-heading"
                            >
                                <option value="available">Ficar Disponível</option>
                                <option value="offline">Ficar Offline</option>
                            </select>
                        </div>
                        <Button variant="outline" onClick={() => window.location.reload()} className="hidden sm:inline-flex" leftIcon={<ReloadIcon size={15} />}>Atualizar</Button>
                    </div>
                </header>

                <ReferralHomeBanner />

                <HorizontalKPICard items={[
                    { title: "Ganhos recentes", value: formatCurrency(completedEarnings), icon: MoneyIcon, iconColor: "text-brand-green" },
                    { title: "Entregas aceitas", value: Number(dashboard?.pending || 0) + Number(dashboard?.in_progress || 0) + Number(dashboard?.completed || 0), icon: CheckCircleIcon, iconColor: "text-brand-green" },
                    { title: "Entregas recusadas", value: Number(dashboard?.declined || 0), icon: CancelCircleIcon, iconColor: "text-amber-600" },
                    { title: "Pendentes", value: Number(dashboard?.pending || 0), icon: ClockIcon, iconColor: "text-amber-600" },
                    { title: "Em andamento", value: Number(dashboard?.in_progress || 0), icon: TruckIcon, iconColor: "text-blue-600" },
                ]} />

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                    <Link href="/ajuda/entregas/regras-e-limites-entregas-dudit">
                        <ListItem icon={<HelpCircleIcon className="h-5 w-5 text-brand-green" />} title="Ajuda e suporte" description="Consulte as regras de entrega ou fale com o suporte." showChevron className="rounded-2xl p-5 transition-colors hover:border-brand-green/60" />
                    </Link>
                    <ListItem
                        icon={<TruckIcon className="h-5 w-5 text-brand-green" />}
                        title="Dica para entregas"
                        description={positionQuality === "live" ? "GPS ativo: sua posição está sendo atualizada para organizar as ofertas próximas." : "Mantenha o GPS ativo para receber ofertas próximas e atualizar o cliente sobre sua rota."}
                        className="rounded-2xl border border-brand-border p-5 dark:border-dark-border"
                    />
                    <a href="mailto:suporte@dudit.com.br?subject=Feedback%20do%20entregador">
                        <ListItem icon={<MessageCircleIcon className="h-5 w-5 text-brand-green" />} title="Envie seu feedback" description="Compartilhe uma sugestão para melhorar o portal do entregador." showChevron className="rounded-2xl p-5 transition-colors hover:border-brand-green/60" />
                    </a>
                </div>

                <FormSection title="Últimas Entregas Atribuídas">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-brand-gray p-1 text-xs font-semibold dark:bg-dark-border/50">
                            {([ ["all", "Todas"], ["pending", "Pendentes"], ["in_progress", "Em Rota"], ["completed", "Concluídas"] ] as const).map(([key, label]) => (
                                <button key={key} onClick={() => setRecentTab(key)} className={`rounded-lg px-3 py-1.5 transition-colors ${recentTab === key ? "bg-white text-brand-dark shadow-xs dark:bg-dark-surface dark:text-dark-heading" : "text-brand-inactive-text hover:text-brand-dark"}`}>{label}</button>
                            ))}
                        </div>
                        <Link href="/entregadores/entregas"><Button variant="outline" size="sm">Ver todas</Button></Link>
                    </div>
                    {deliveries.length === 0 ? (
                        <div className="py-8"><IconPlaceholder placeholderType="image" imageSrc="/images/mascots/Entregas.png" imageAlt="Sem entregas recentes" title="Nenhuma entrega atribuída" subtitle="Assim que novas entregas forem designadas, elas aparecerão aqui." /></div>
                    ) : filteredDeliveries.length === 0 ? (
                        <div className="py-8 text-center text-sm text-brand-inactive-text">Nenhuma entrega nesta categoria.</div>
                    ) : (
                        <div className="overflow-x-auto rounded-2xl border border-brand-border dark:border-dark-border">
                            <table className="min-w-[700px] w-full border-collapse text-left">
                                <thead><tr className="border-b border-brand-border bg-brand-gray/60 text-xs font-semibold text-brand-inactive-text dark:border-dark-border dark:bg-dark-border/30"><th className="py-3 pl-5 pr-3">Pedido</th><th className="px-3 py-3">Loja</th><th className="px-3 py-3">Cliente</th><th className="px-3 py-3">Endereço</th><th className="px-3 py-3">Valores</th><th className="px-3 py-3 text-center">Status</th><th className="py-3 pl-3 pr-5 text-center">Ações</th></tr></thead>
                                <tbody>{filteredDeliveries.slice(0, 6).map((item) => <DeliveryAssignmentListRow key={item.assignment_id} assignment={item} />)}</tbody>
                            </table>
                        </div>
                    )}
                </FormSection>
            </div>
        </FadeIn>
    )
}
