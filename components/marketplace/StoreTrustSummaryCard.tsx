"use client"

import React from "react"
import { UserProfileImage } from "@/lib/utils/UserProfileImage"
import { StoreVerificationIcon } from "@/components/marketplace/StoreVerificationIcon"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import {
  calculateSellerReputationLevel,
  resolveStoreVerificationStatus,
} from "@/lib/marketplace/seller-level"
import type { StoreTrustMetrics } from "@/app/actions/marketplace/store-trust"

interface StoreTrustSummaryCardProps {
  metrics: StoreTrustMetrics
  fallbackStoreName?: string
  className?: string
}

function formatJoinedDate(iso: string | null): string {
  if (!iso) return "Recente"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "Recente"
  return new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "numeric",
  }).format(date)
}

export function StoreTrustSummaryCard({
  metrics,
  fallbackStoreName,
  className = "",
}: StoreTrustSummaryCardProps) {
  const storeName = metrics.storeName || fallbackStoreName || "Loja Parceira"
  const locationText = [metrics.city, metrics.state].filter(Boolean).join(" - ")
  const avatarUrl =
    metrics.logoUrl && !metrics.logoUrl.includes("Placeholder.png")
      ? getR2ImageUrl(metrics.logoUrl, "thumb")
      : null

  const verificationStatus = resolveStoreVerificationStatus({
    isVerified: metrics.isVerified,
    createdAt: metrics.storeCreatedAt,
  })

  const reputationLevel = calculateSellerReputationLevel({
    sales: metrics.totalSales,
    rating: metrics.rating,
    isVerified: metrics.isVerified,
  })

  const displayRating = metrics.rating > 0 ? metrics.rating.toFixed(1) : "Novo"
  const formattedJoinedDate = formatJoinedDate(metrics.storeCreatedAt)

  return (
    <div
      className={`border border-brand-border dark:border-dark-border rounded-2xl bg-white dark:bg-dark-surface p-4 ${className}`}
    >
      {/* Header sem banner: logo ao lado do nome + ícone de verificação + cidade */}
      <div className="flex items-center gap-3">
        <UserProfileImage
          fullName={storeName}
          imageUrl={avatarUrl}
          className="w-12 h-12 shrink-0"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-bold text-brand-dark dark:text-dark-heading text-base truncate">
              {storeName}
            </span>
            <StoreVerificationIcon status={verificationStatus} size="sm" />
          </div>
          {locationText && (
            <p className="text-xs text-brand-inactive-text dark:text-dark-body mt-0.5 font-medium truncate">
              {locationText}
            </p>
          )}
        </div>
      </div>

      {/* Selo Dudit + Barra de 5 segmentos (exato estilo do card de vendedor) */}
      <div className="my-5 flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <img
            src={reputationLevel.badgeSrc}
            alt={reputationLevel.name}
            className="h-7 w-7 shrink-0"
          />
          <div className="flex flex-col min-w-0">
            <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
              Selo Dudit: {reputationLevel.name}
            </span>
            <span className="text-xs text-brand-inactive-text dark:text-dark-body">
              Nível do vendedor baseado em reputação e vendas
            </span>
          </div>
        </div>

        <div className="flex gap-1 h-1.5 w-full bg-transparent rounded-full overflow-hidden mt-1 select-none">
          {[1, 2, 3, 4, 5].map((lvl) => (
            <div
              key={lvl}
              className={`flex-1 h-full rounded-sm transition-all duration-300 ${
                reputationLevel.level >= lvl
                  ? "bg-brand-green"
                  : "bg-gray-200 dark:bg-dark-border"
              }`}
            />
          ))}
        </div>
      </div>

      {/* 3 colunas de métricas (exato estilo do card de vendedor) */}
      <div className="grid grid-cols-3 gap-2 pt-4 border-t border-brand-border dark:border-dark-border text-center select-none">
        <div className="flex flex-col items-center">
          <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
            {displayRating}
          </span>
          <span className="text-[10px] font-semibold text-brand-inactive-text dark:text-dark-body mt-0.5">
            Avaliação
          </span>
        </div>
        <div className="flex flex-col items-center border-x border-brand-border dark:border-dark-border">
          <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
            {metrics.totalSales}
          </span>
          <span className="text-[10px] font-semibold text-brand-inactive-text dark:text-dark-body mt-0.5">
            Vendas
          </span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-sm font-bold text-brand-dark dark:text-dark-heading">
            {formattedJoinedDate}
          </span>
          <span className="text-[10px] font-semibold text-brand-inactive-text dark:text-dark-body mt-0.5">
            Cadastro
          </span>
        </div>
      </div>
    </div>
  )
}
