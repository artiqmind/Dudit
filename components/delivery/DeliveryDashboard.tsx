"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import { FadeIn } from "@/components/animations/FadeIn"
import { Button, ListItem } from "@/components/reusable"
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
import { type DeliveryAssignmentItem } from "./DeliveryAssignmentListRow"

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
                        <ListItem icon={<HelpCircleIcon className="text-brand-green" />} title="Ajuda e suporte" description="Consulte as regras de entrega ou fale com o suporte." showChevron className="px-4 py-3" />
                    </Link>
                    <ListItem
                        icon={<TruckIcon className="text-brand-green" />}
                        title="Dica para entregas"
                        description={positionQuality === "live" ? "GPS ativo: sua posição está sendo atualizada para organizar as ofertas próximas." : "Mantenha o GPS ativo para receber ofertas próximas e atualizar o cliente sobre sua rota."}
                        className="px-4 py-3"
                    />
                    <a href="mailto:suporte@dudit.com.br?subject=Feedback%20do%20entregador">
                        <ListItem icon={<MessageCircleIcon className="text-brand-green" />} title="Envie seu feedback" description="Compartilhe uma sugestão para melhorar o portal do entregador." showChevron className="px-4 py-3" />
                    </a>
                </div>
            </div>
        </FadeIn>
    )
}
