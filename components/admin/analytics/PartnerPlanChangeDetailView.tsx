"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import {
    ChevronLeftIcon,
    StoreIcon,
    ArrowRightIcon,
    CalendarIcon,
    ClockIcon,
    FileTextIcon,
    CrownIcon,
} from "@/lib/icons"
import {
    Button,
    Badge,
    IconPlaceholder,
    FormSection,
    SidebarCard,
    ThreeDotsLoader,
} from "@/components/reusable"
import { FadeIn } from "@/components/animations/FadeIn"
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import type { PlanChangeEvent } from "@/app/actions/admin/analytics"
import { getAdminPlanChangeDetailAction } from "@/app/actions/admin/analytics"
import { getPlanChangeMeta, getPlanChangeRawLabel } from "./PartnerPlanChangeListRow"

interface PartnerPlanChangeDetailViewProps {
    event?: PlanChangeEvent
    periodRange?: { label: string; start: string; end: string }
    onBack: () => void
}

function InfoField({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <p className="text-brand-inactive-text dark:text-dark-body font-medium text-sm">{label}</p>
            <div className="text-sm font-bold text-brand-dark dark:text-dark-heading mt-0.5 break-words">
                {children}
            </div>
        </div>
    )
}

export function PartnerPlanChangeDetailView({
    event,
    periodRange,
    onBack,
}: PartnerPlanChangeDetailViewProps) {
    if (!event) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] p-6 text-center">
                <IconPlaceholder
                    icon={FileTextIcon}
                    containerSize="w-16 h-16 mb-2"
                    iconSize="w-6 h-6"
                    title="Mudança de plano não encontrada"
                    subtitle="O registro pode pertencer a outro período de análise ou ter sido removido."
                    itemButton={{
                        text: "Voltar para a lista",
                        action: onBack,
                        variant: "outline",
                    }}
                />
            </div>
        )
    }

    const meta = getPlanChangeMeta(event.eventType)
    const rawLabel = getPlanChangeRawLabel(event.eventTypeRaw)
    const shortId = event.id.replace(/^(audit|billing)-/, "").slice(0, 8)
    const isCancellation = event.eventType === "cancellation"

    return (
        <FadeIn>
            <div className="flex flex-col bg-white dark:bg-dark-background min-h-screen">
                {/* Sticky Header */}
                <div className="sticky top-0 z-30 w-full bg-white dark:bg-dark-surface border-b border-brand-border dark:border-dark-border">
                    <div className="max-w-[1300px] mx-auto px-4 md:px-6 py-4">
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                                <Button
                                    variant="filled"
                                    onClick={onBack}
                                    className="w-10 h-10 p-0 flex items-center justify-center shrink-0"
                                    aria-label="Voltar"
                                >
                                    <ChevronLeftIcon className="w-5 h-5 text-brand-inactive-text dark:text-dark-body" />
                                </Button>
                                <div className="min-w-0">
                                    <h1 className="font-bold text-xl md:text-3xl text-brand-dark dark:text-dark-heading flex items-center gap-3 flex-wrap">
                                        <span className="truncate">Mudança de Plano #{shortId}</span>
                                        <Badge variant={meta.variant} icon={null}>{meta.label}</Badge>
                                    </h1>
                                    <p className="text-sm text-brand-inactive-text dark:text-dark-body font-medium mt-1 truncate">
                                        {event.storeName || event.partnerName} • {rawLabel}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Content */}
                <div className="px-4 md:px-6 py-6 max-w-[1300px] mx-auto w-full">
                    <div className="grid grid-cols-12 gap-8">
                        {/* Main column */}
                        <div className="col-span-12 xl:col-span-8">
                            <FormSection title="Fluxo de Planos" hasSeparator>
                                <div className="rounded-2xl border border-brand-border dark:border-dark-border bg-brand-gray/40 dark:bg-dark-border/20 p-5">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                        <div className="min-w-0">
                                            <p className="text-xs font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                                                Plano anterior
                                            </p>
                                            <p className="text-lg font-bold text-brand-dark dark:text-dark-heading truncate">
                                                {event.previousPlanName}
                                            </p>
                                            {event.previousPlanPrice != null && (
                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                    {formatCurrency(event.previousPlanPrice)}
                                                </p>
                                            )}
                                        </div>
                                        <div className="w-10 h-10 rounded-full bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border flex items-center justify-center shrink-0">
                                            <ArrowRightIcon
                                                size={18}
                                                className="text-brand-inactive-text dark:text-dark-body"
                                            />
                                        </div>
                                        <div className="min-w-0 sm:text-right">
                                            <p className="text-xs font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                                                {isCancellation ? "Situação" : "Novo plano"}
                                            </p>
                                            <p
                                                className={`text-lg font-bold truncate ${isCancellation
                                                    ? "text-brand-red dark:text-red-400"
                                                    : event.eventType === "upgrade"
                                                        ? "text-brand-green"
                                                        : "text-brand-dark dark:text-dark-heading"
                                                    }`}
                                            >
                                                {event.newPlanName}
                                            </p>
                                            {!isCancellation && event.newPlanPrice != null && (
                                                <p className="text-xs text-brand-inactive-text dark:text-dark-body">
                                                    {formatCurrency(event.newPlanPrice)}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </FormSection>

                            <FormSection title="Detalhes do Evento" hasSeparator>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <InfoField label="Loja / Parceiro">
                                        <div className="flex items-center gap-2.5">
                                            {event.storeLogoUrl && (
                                                <div className="w-8 h-8 rounded-lg overflow-hidden border border-brand-border dark:border-dark-border shrink-0">
                                                    <img
                                                        src={getR2ImageUrl(event.storeLogoUrl)}
                                                        alt=""
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                            )}
                                            <span>{event.storeName || event.partnerName}</span>
                                        </div>
                                    </InfoField>
                                    <InfoField label="Parceiro">
                                        <span className="inline-flex items-center gap-1.5">
                                            <StoreIcon size={14} /> {event.partnerName}
                                        </span>
                                    </InfoField>
                                    <InfoField label="Tipo de mudança">
                                        <Badge variant={meta.variant} icon={null}>{meta.label}</Badge>
                                    </InfoField>
                                    <InfoField label="Evento registrado">{rawLabel}</InfoField>
                                    <InfoField label="Motivo">{event.reason}</InfoField>
                                    <InfoField label="Valor do evento">
                                        {event.amount != null ? formatCurrency(event.amount) : "Não informado"}
                                    </InfoField>
                                    <InfoField label="Data do registro">
                                        <span className="inline-flex items-center gap-1.5">
                                            <CalendarIcon size={14} />
                                            {formatDateTime(event.createdAt)}
                                        </span>
                                    </InfoField>
                                    <InfoField label="Data de efeito">
                                        {event.effectiveAt ? (
                                            <span className="inline-flex items-center gap-1.5">
                                                <ClockIcon size={14} />
                                                {formatDateTime(event.effectiveAt)}
                                            </span>
                                        ) : (
                                            "Imediata / não informada"
                                        )}
                                    </InfoField>
                                    <InfoField label="Status">
                                        {event.status || "Não informado"}
                                    </InfoField>
                                    <InfoField label="Origem do registro">
                                        {event.source === "audit_log" ? "Log de auditoria" : "Evento de cobrança"}
                                    </InfoField>
                                    <InfoField label="ID do evento">
                                        <span className="font-mono text-xs">{event.id}</span>
                                    </InfoField>
                                    <InfoField label="Assinatura vinculada">
                                        {event.subscriptionId ? (
                                            <span className="font-mono text-xs">{event.subscriptionId}</span>
                                        ) : (
                                            "Não vinculada"
                                        )}
                                    </InfoField>
                                    {event.previousPlanSlug && (
                                        <InfoField label="Slug do plano anterior">
                                            <span className="font-mono text-xs">{event.previousPlanSlug}</span>
                                        </InfoField>
                                    )}
                                    {event.newPlanSlug && (
                                        <InfoField label="Slug do novo plano">
                                            <span className="font-mono text-xs">{event.newPlanSlug}</span>
                                        </InfoField>
                                    )}
                                </div>
                            </FormSection>

                            <FormSection title="Período Analisado" hasSeparator>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <InfoField label="Período">
                                        {periodRange?.label || "Período analisado"}
                                    </InfoField>
                                    <InfoField label="Início">
                                        {periodRange?.start ? formatDate(periodRange.start) : "-"}
                                    </InfoField>
                                    <InfoField label="Fim">
                                        {periodRange?.end ? formatDate(periodRange.end) : "-"}
                                    </InfoField>
                                </div>
                            </FormSection>
                        </div>

                        {/* Sidebar */}
                        <div className="col-span-12 xl:col-span-4 xl:pl-8 xl:border-l border-brand-border dark:border-dark-border">
                            <SidebarCard title="Resumo" hasTopStrip>
                                <div className="space-y-3 text-sm">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-brand-inactive-text dark:text-dark-body">Mudança</span>
                                        <Badge variant={meta.variant} icon={null}>{meta.label}</Badge>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-brand-inactive-text dark:text-dark-body">Plano anterior</span>
                                        <span className="font-bold text-brand-dark dark:text-dark-heading text-right">
                                            {event.previousPlanName}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-brand-inactive-text dark:text-dark-body">
                                            {isCancellation ? "Resultado" : "Novo plano"}
                                        </span>
                                        <span className="font-bold text-brand-dark dark:text-dark-heading text-right">
                                            {event.newPlanName}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-brand-inactive-text dark:text-dark-body">Data</span>
                                        <span className="font-bold text-brand-dark dark:text-dark-heading text-right">
                                            {formatDate(event.createdAt)}
                                        </span>
                                    </div>
                                </div>
                            </SidebarCard>

                            <SidebarCard title="Ações rápidas">
                                <div className="flex flex-col gap-2">
                                    <Button asChild variant="outline" className="w-full justify-start">
                                        <Link href="/ddt-admin/partners" prefetch={false}>
                                            <StoreIcon size={16} className="mr-2" />
                                            Ver parceiros
                                        </Link>
                                    </Button>
                                    <Button asChild variant="outline" className="w-full justify-start">
                                        <Link href="/ddt-admin/subscriptions" prefetch={false}>
                                            <CrownIcon size={16} className="mr-2" />
                                            Ver assinaturas
                                        </Link>
                                    </Button>
                                    {event.partnerId && (
                                        <div className="rounded-xl bg-brand-gray dark:bg-dark-border/30 p-3 mt-2">
                                            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                                                ID do parceiro
                                            </p>
                                            <p className="text-xs font-mono text-brand-dark dark:text-dark-heading break-all mt-0.5">
                                                {event.partnerId}
                                            </p>
                                        </div>
                                    )}
                                    {event.storeId && (
                                        <div className="rounded-xl bg-brand-gray dark:bg-dark-border/30 p-3">
                                            <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-inactive-text dark:text-dark-body">
                                                ID da loja
                                            </p>
                                            <p className="text-xs font-mono text-brand-dark dark:text-dark-heading break-all mt-0.5">
                                                {event.storeId}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </SidebarCard>
                        </div>
                    </div>
                </div>
            </div>
        </FadeIn>
    )
}

interface PartnerPlanChangeDetailLoaderProps {
    eventId: string
    initialEvent?: PlanChangeEvent | null
    periodRange?: { label: string; start: string; end: string }
    onBack: () => void
}

export function PartnerPlanChangeDetailLoader({
    eventId,
    initialEvent,
    periodRange,
    onBack,
}: PartnerPlanChangeDetailLoaderProps) {
    const [event, setEvent] = useState<PlanChangeEvent | null>(initialEvent || null)
    const [isLoading, setIsLoading] = useState(!initialEvent)

    useEffect(() => {
        if (initialEvent) {
            setEvent(initialEvent)
            setIsLoading(false)
            return
        }
        let cancelled = false
        setIsLoading(true)
        getAdminPlanChangeDetailAction(eventId)
            .then((data) => {
                if (!cancelled) setEvent(data)
            })
            .catch((err) => {
                console.error("[ADMIN_PLAN_CHANGE_DETAIL] Failed to fetch detail:", err)
            })
            .finally(() => {
                if (!cancelled) setIsLoading(false)
            })
        return () => {
            cancelled = true
        }
    }, [eventId, initialEvent])

    if (isLoading && !event) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <ThreeDotsLoader />
            </div>
        )
    }

    return (
        <PartnerPlanChangeDetailView
            event={event || undefined}
            periodRange={periodRange}
            onBack={onBack}
        />
    )
}

export default PartnerPlanChangeDetailView
