"use client"

import React from "react"
import { motion } from "framer-motion"
import { Badge, ActionsDropdown, DropdownItem } from "@/components/reusable"
import {
    ArrowRightIcon,
    CalendarIcon,
    StoreIcon,
} from "@/lib/icons"
import { formatDate, formatDateTime, formatCurrency } from "@/lib/utils"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import type { PlanChangeEvent, PlanChangeType } from "@/app/actions/admin/analytics"
import type { BadgeVariant } from "@/components/reusable/Badge"

interface PartnerPlanChangeListRowProps {
    event: PlanChangeEvent
    isPending?: boolean
    onDetail: (event: PlanChangeEvent) => void
}

export function getPlanChangeMeta(eventType: PlanChangeType): {
    label: string
    variant: BadgeVariant
} {
    switch (eventType) {
        case "upgrade":
            return { label: "Upgrade", variant: "green" }
        case "downgrade":
            return { label: "Downgrade", variant: "orange" }
        case "cancellation":
            return { label: "Cancelamento", variant: "red" }
        default:
            return { label: "Alteração de plano", variant: "blue" }
    }
}

export function getPlanChangeRawLabel(eventTypeRaw: string): string {
    const raw = String(eventTypeRaw || "").toLowerCase()
    if (raw.includes("downgrade_scheduled")) return "Downgrade agendado"
    if (raw.includes("downgrade_applied")) return "Downgrade aplicado"
    if (raw.includes("cancel_scheduled")) return "Cancelamento agendado"
    if (raw.includes("cancelled") || raw.includes("canceled")) return "Cancelamento efetivado"
    if (raw.includes("upgraded")) return "Upgrade registrado"
    if (raw.includes("downgraded")) return "Downgrade registrado"
    return raw || "Evento de plano"
}

function StoreAvatar({ logoUrl }: { logoUrl: string | null }) {
    return (
        <div className="w-10 h-10 rounded-xl bg-brand-gray dark:bg-dark-border/50 border border-brand-border dark:border-dark-border flex items-center justify-center overflow-hidden shrink-0">
            {logoUrl ? (
                <img src={getR2ImageUrl(logoUrl)} alt="" className="w-full h-full object-cover" />
            ) : (
                <StoreIcon className="w-5 h-5 text-brand-inactive-text" />
            )}
        </div>
    )
}

function PlanFlow({ event, compact = false }: { event: PlanChangeEvent; compact?: boolean }) {
    const isCancellation = event.eventType === "cancellation"
    return (
        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <span className="text-[13px] font-medium text-brand-inactive-text dark:text-dark-body">
                {event.previousPlanName}
            </span>
            <ArrowRightIcon
                size={compact ? 13 : 15}
                className="text-brand-inactive-text dark:text-dark-body shrink-0"
            />
            <span
                className={`text-[13px] font-bold truncate ${isCancellation
                    ? "text-brand-red dark:text-red-400"
                    : event.eventType === "upgrade"
                        ? "text-brand-green"
                        : "text-brand-dark dark:text-dark-heading"
                    }`}
            >
                {event.newPlanName}
            </span>
        </div>
    )
}

const PartnerPlanChangeListRow = React.memo(({
    event,
    isPending,
    onDetail,
}: PartnerPlanChangeListRowProps) => {
    const meta = getPlanChangeMeta(event.eventType)
    const rawLabel = getPlanChangeRawLabel(event.eventTypeRaw)

    return (
        <motion.tr
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="group hover:[&:not(:has(.action-btn:hover))]:bg-brand-gray dark:hover:[&:not(:has(.action-btn:hover))]:bg-dark-border/10 transition-colors cursor-pointer bg-white dark:bg-dark-background"
            onClick={() => onDetail(event)}
        >
            {/* 1. Loja / Parceiro */}
            <td className="p-2 pl-6 border-b border-brand-border dark:border-dark-border text-left">
                <div className="flex items-center gap-3">
                    <StoreAvatar logoUrl={event.storeLogoUrl} />
                    <div className="flex flex-col min-w-0">
                        <span className="font-bold text-[13px] text-brand-dark dark:text-dark-heading leading-tight truncate max-w-[180px]">
                            {event.storeName || event.partnerName}
                        </span>
                        <span className="text-[11px] font-medium text-brand-inactive-text opacity-70 truncate max-w-[180px]">
                            {event.partnerName}
                        </span>
                    </div>
                </div>
            </td>

            {/* 2. Mudança */}
            <td className="p-2 border-b border-brand-border dark:border-dark-border text-left">
                <div className="flex flex-col items-start gap-1">
                    <Badge variant={meta.variant} icon={null}>
                        {meta.label}
                    </Badge>
                    <span className="text-[10px] font-medium text-brand-inactive-text opacity-80">
                        {rawLabel}
                    </span>
                </div>
            </td>

            {/* 3. Plano anterior -> Novo plano */}
            <td className="p-2 border-b border-brand-border dark:border-dark-border text-left">
                <PlanFlow event={event} />
            </td>

            {/* 4. Motivo */}
            <td className="p-2 border-b border-brand-border dark:border-dark-border text-left">
                <span className="text-[13px] text-brand-inactive-text dark:text-dark-body line-clamp-1 max-w-[220px]">
                    {event.reason}
                </span>
            </td>

            {/* 5. Valor */}
            <td className="p-2 border-b border-brand-border dark:border-dark-border text-left">
                <span className="text-[13px] font-bold text-brand-dark dark:text-dark-heading">
                    {event.amount != null
                        ? formatCurrency(event.amount)
                        : event.newPlanPrice != null
                            ? formatCurrency(event.newPlanPrice)
                            : "-"}
                </span>
            </td>

            {/* 6. Data */}
            <td className="p-2 border-b border-brand-border dark:border-dark-border text-center">
                <div className="flex flex-col items-center">
                    <span className="font-medium text-[13px] text-brand-dark dark:text-dark-heading">
                        {new Date(event.createdAt).toLocaleDateString("pt-BR")}
                    </span>
                    <span className="text-xs font-medium text-brand-inactive-text dark:text-dark-body opacity-70">
                        {new Date(event.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                </div>
            </td>

            {/* 7. Ações */}
            <td className="p-2 pr-6 border-b border-brand-border dark:border-dark-border text-center">
                <div className="flex justify-center action-btn" onClick={(e) => e.stopPropagation()}>
                    <ActionsDropdown
                        onView={() => onDetail(event)}
                        disabled={isPending}
                    >
                        <DropdownItem onClick={() => onDetail(event)}>
                            <CalendarIcon size={16} /> Ver detalhes do período
                        </DropdownItem>
                    </ActionsDropdown>
                </div>
            </td>
        </motion.tr>
    )
}, (prev, next) =>
    prev.event === next.event &&
    prev.isPending === next.isPending
)

PartnerPlanChangeListRow.displayName = "PartnerPlanChangeListRow"

export default PartnerPlanChangeListRow

export function PartnerPlanChangeMobileCard({
    event,
    onDetail,
}: {
    event: PlanChangeEvent
    onDetail: (event: PlanChangeEvent) => void
}) {
    const meta = getPlanChangeMeta(event.eventType)
    const rawLabel = getPlanChangeRawLabel(event.eventTypeRaw)

    return (
        <div
            className="py-4 flex flex-col gap-2.5 cursor-pointer active:bg-brand-gray/50 dark:active:bg-dark-border/20 transition-colors"
            onClick={() => onDetail(event)}
        >
            <div className="flex justify-between items-start gap-2">
                <div className="flex items-center gap-3 min-w-0">
                    <StoreAvatar logoUrl={event.storeLogoUrl} />
                    <div className="flex flex-col min-w-0">
                        <span className="font-bold text-sm text-brand-dark dark:text-dark-heading truncate">
                            {event.storeName || event.partnerName}
                        </span>
                        <span className="text-[11px] text-brand-inactive-text truncate">
                            {rawLabel}
                        </span>
                    </div>
                </div>
                <Badge variant={meta.variant} icon={null}>{meta.label}</Badge>
            </div>

            <div className="rounded-xl border border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-border/20 px-3 py-2">
                <PlanFlow event={event} compact />
                <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-1 line-clamp-2">
                    {event.reason}
                </p>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
                <span className="font-bold text-sm text-brand-dark dark:text-dark-heading">
                    {event.amount != null
                        ? formatCurrency(event.amount)
                        : event.newPlanPrice != null
                            ? formatCurrency(event.newPlanPrice)
                            : "-"}
                </span>
                <span className="font-semibold text-brand-green">Ver detalhes &rarr;</span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-brand-inactive-text pt-1">
                <span>{formatDate(event.createdAt)}</span>
                <span>{formatDateTime(event.createdAt)}</span>
            </div>
        </div>
    )
}
