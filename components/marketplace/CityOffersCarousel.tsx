"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ChevronLeftIcon, ChevronRightIcon, TagIcon, CheckIcon } from "@/lib/icons"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import {
  getCityCouponAndCashbackStoresAction,
  type CityOfferStore,
} from "@/app/actions/marketplace/city-offers"
import type { MarketplaceVertical } from "@/lib/marketplace/verticals"

export interface CityOffersCarouselProps {
  city?: string | null
  state?: string | null
  citySlug?: string | null
  cityLabel?: string | null
  vertical?: MarketplaceVertical | null
  excludePartnerId?: string | null
  excludeCategory?: string | null
  title?: string
  subtitle?: string
  limit?: number
  className?: string
  compact?: boolean
}

type OfferFilter = "all" | "coupon" | "cashback"

export function CityOffersCarousel({
  city,
  state,
  citySlug,
  cityLabel,
  vertical = "all",
  excludePartnerId,
  excludeCategory,
  title,
  subtitle,
  limit = 12,
  className = "",
  compact = false,
}: CityOffersCarouselProps) {
  const [items, setItems] = useState<CityOfferStore[]>([])
  const [loaded, setLoaded] = useState(false)
  const [filter, setFilter] = useState<OfferFilter>("all")
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const res = await getCityCouponAndCashbackStoresAction({
        city,
        state,
        citySlug,
        vertical,
        excludePartnerId,
        excludeCategory,
        limit,
      })
      if (!cancelled) {
        setItems(res.items || [])
        setLoaded(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [city, state, citySlug, vertical, excludePartnerId, excludeCategory, limit])

  const hasCoupons = useMemo(() => items.some((i) => Boolean(i.topCoupon)), [items])
  const hasCashback = useMemo(() => items.some((i) => Boolean(i.cashbackPercentage)), [items])

  const filteredItems = useMemo(() => {
    if (filter === "coupon") return items.filter((i) => Boolean(i.topCoupon))
    if (filter === "cashback") return items.filter((i) => Boolean(i.cashbackPercentage))
    return items
  }, [items, filter])

  if (!loaded || items.length === 0) return null

  const verticalLabel =
    vertical === "delivery"
      ? "em Delivery"
      : vertical === "produtos"
        ? "em Produtos"
        : vertical === "servicos"
          ? "em Serviços"
          : ""

  const resolvedTitle =
    title ||
    (cityLabel && cityLabel !== "Brasil"
      ? `Cupons e Cashback ${verticalLabel ? `${verticalLabel} ` : ""}em ${cityLabel}`
      : verticalLabel
        ? `Cupons e Cashback ${verticalLabel}`
        : "Cupons e Cashback disponíveis")

  const handleCopyCoupon = (e: React.MouseEvent, code: string) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      navigator.clipboard?.writeText(code)
      sessionStorage.setItem("dudit_pending_coupon", code)
    } catch {
      // Ignore clipboard failures
    }
    setCopiedCode(code)
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000)
  }

  const scrollBy = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" })
  }

  return (
    <section className={`w-full ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <TagIcon className="w-5 h-5 text-brand-primary shrink-0" />
            <h2 className={compact ? "text-base md:text-lg font-bold text-brand-dark dark:text-dark-heading" : "text-lg md:text-xl font-bold text-brand-dark dark:text-dark-heading"}>
              {resolvedTitle}
            </h2>
          </div>
          {subtitle && (
            <p className="text-xs md:text-sm text-brand-inactive-text dark:text-dark-body mt-0.5">
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hasCoupons && hasCashback && (
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: "Todos" },
                  { id: "coupon", label: "Com cupom" },
                  { id: "cashback", label: "Cashback" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilter(chip.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                    filter === chip.id
                      ? "bg-brand-primary text-white"
                      : "bg-brand-gray dark:bg-dark-border/40 text-brand-dark dark:text-dark-heading hover:bg-brand-border/60"
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          )}

          <div className="hidden md:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollBy(-320)}
              aria-label="Anterior"
              className="w-8 h-8 rounded-full border border-brand-border dark:border-dark-border flex items-center justify-center text-brand-dark dark:text-dark-heading hover:bg-brand-gray dark:hover:bg-dark-border/40 transition-colors"
            >
              <ChevronLeftIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(320)}
              aria-label="Próximo"
              className="w-8 h-8 rounded-full border border-brand-border dark:border-dark-border flex items-center justify-center text-brand-dark dark:text-dark-heading hover:bg-brand-gray dark:hover:bg-dark-border/40 transition-colors"
            >
              <ChevronRightIcon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex gap-3 overflow-x-auto pb-2 scrollbar-none snap-x snap-mandatory"
      >
        {filteredItems.map((store) => {
          const avatarUrl = store.storeAvatar ? getR2ImageUrl(store.storeAvatar) : null
          const isCopied = Boolean(store.topCoupon && copiedCode === store.topCoupon.code)

          return (
            <Link
              key={store.storeId}
              href={`/loja/${encodeURIComponent(store.storeSlug)}`}
              className="snap-start shrink-0 w-[260px] sm:w-[285px] rounded-2xl border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface hover:border-brand-primary/50 hover:shadow-md transition-all p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-xl overflow-hidden bg-brand-gray dark:bg-dark-border/40 shrink-0 flex items-center justify-center border border-brand-border/50 dark:border-dark-border">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={store.storeName}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="text-base font-bold text-brand-primary">
                      {store.storeName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-brand-dark dark:text-dark-heading truncate">
                      {store.storeName}
                    </p>
                  </div>
                  <p className="text-xs text-brand-inactive-text dark:text-dark-body truncate">
                    {[store.category, store.city && store.state ? `${store.city} - ${store.state}` : store.city]
                      .filter(Boolean)
                      .join(" • ") || "Vitrine na Dudit"}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {store.topCoupon && (
                  <button
                    type="button"
                    onClick={(e) => handleCopyCoupon(e, store.topCoupon!.code)}
                    title="Clique para copiar o cupom"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                  >
                    {isCopied ? (
                      <>
                        <CheckIcon className="w-3.5 h-3.5" />
                        <span>Copiado: {store.topCoupon.code}</span>
                      </>
                    ) : (
                      <>
                        <span>{store.topCoupon.label}</span>
                        <span className="opacity-75 font-mono text-[11px]">· {store.topCoupon.code}</span>
                      </>
                    )}
                  </button>
                )}

                {store.cashbackPercentage && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                    {store.cashbackPercentage % 1 === 0
                      ? store.cashbackPercentage.toFixed(0)
                      : store.cashbackPercentage.toFixed(1).replace(".", ",")}
                    % Cashback
                  </span>
                )}
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
