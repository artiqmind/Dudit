"use client"

import React from "react"
import { CheckCircleIcon, ClockIcon, ShieldIcon } from "@/lib/icons"
import { Badge } from "@/components/reusable"
import type { StoreTrustMetrics } from "@/app/actions/marketplace/store-trust"

interface StoreTrustSummaryCardProps {
  metrics: StoreTrustMetrics
  className?: string
}

function formatSinceMonthYear(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "numeric",
  }).format(date)
  return `Na Dudit desde ${formatted}`
}

export function StoreTrustSummaryCard({ metrics, className = "" }: StoreTrustSummaryCardProps) {
  const sinceLabel = formatSinceMonthYear(metrics.storeCreatedAt)

  return (
    <div
      className={`border border-brand-border dark:border-dark-border rounded-xl bg-white dark:bg-dark-surface p-4 space-y-3 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <ShieldIcon className="w-4 h-4 text-brand-dark dark:text-dark-heading" />
          <span className="text-xs font-bold text-brand-dark dark:text-dark-heading">
            Indicadores de Confiança
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {metrics.isVerified ? (
            <Badge variant="green" icon={<CheckCircleIcon className="w-3.5 h-3.5" />}>
              Loja Verificada
            </Badge>
          ) : metrics.isNewStore ? (
            <Badge variant="gray">
              Loja Nova na Dudit
            </Badge>
          ) : null}
          {sinceLabel && (
            <span className="text-xs text-brand-inactive-text dark:text-dark-body">
              {sinceLabel}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-brand-border dark:border-dark-border">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-brand-inactive-text dark:text-dark-body">
            Prazo de resposta
          </span>
          <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading flex items-center gap-1">
            <ClockIcon className="w-3.5 h-3.5 text-brand-inactive-text dark:text-dark-body" />
            Até {metrics.slaBusinessDays} dias úteis
          </span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-brand-inactive-text dark:text-dark-body">
            Pedidos sem problemas (90d)
          </span>
          <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
            {metrics.issueFreeRate != null && metrics.totalOrders90d >= 3
              ? `${metrics.issueFreeRate}%`
              : "Sem histórico suficiente"}
          </span>
        </div>

        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-brand-inactive-text dark:text-dark-body">
            Respostas no prazo (90d)
          </span>
          <span className="text-sm font-semibold text-brand-dark dark:text-dark-heading">
            {metrics.onTimeResponseRate != null
              ? `${metrics.onTimeResponseRate}%`
              : "Sem ocorrências"}
          </span>
        </div>
      </div>
    </div>
  )
}
