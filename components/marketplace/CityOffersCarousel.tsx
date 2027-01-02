"use client"

import React, { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CheckIcon } from "@/lib/icons"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import {
  getCityCouponAndCashbackStoresAction,
  type CityOfferStore,
} from "@/app/actions/marketplace/city-offers"
import type { MarketplaceVertical } from "@/lib/marketplace/verticals"
import { HorizontalCarousel } from "./shared-components"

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

interface PromoHeadline {
  line1: string
  line2Prefix?: string
  line2Highlight: string
}

const COUPON_HEADLINES: PromoHeadline[] = [
  { line1: "Economize agora", line2Prefix: "com ", line2Highlight: "desconto!" },
  { line1: "Aproveite hoje", line2Prefix: "com ", line2Highlight: "cupom!" },
  { line1: "Oferta especial", line2Prefix: "pra ", line2Highlight: "você!" },
  { line1: "Desconto ativo", line2Prefix: "nessa ", line2Highlight: "loja!" },
  { line1: "Garanta já o", line2Prefix: "seu ", line2Highlight: "desconto!" },
  { line1: "Compra esperta", line2Prefix: "com ", line2Highlight: "cupom!" },
  { line1: "Só aplicar e", line2Highlight: "economizar!" },
  { line1: "Bora aproveitar", line2Prefix: "com ", line2Highlight: "desconto!" },
]

const CASHBACK_HEADLINES: PromoHeadline[] = [
  { line1: "Compre e ganhe", line2Highlight: "cashback!" },
  { line1: "Dinheiro de volta", line2Prefix: "nessa ", line2Highlight: "loja!" },
  { line1: "Crédito na hora", line2Prefix: "pra ", line2Highlight: "voltar!" },
  { line1: "Cashback ativo", line2Prefix: "pra ", line2Highlight: "você!" },
]

function hashString(input: string): number {
  let hash = 0
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0
  }
  return Math.abs(hash)
}

function getPromoHeadline(store: CityOfferStore, showCashbackMode: boolean): PromoHeadline {
  const seed = hashString(store.storeId || store.storeSlug || store.storeName)
  if (showCashbackMode || !store.topCoupon) {
    return CASHBACK_HEADLINES[seed % CASHBACK_HEADLINES.length]
  }
  if (store.topCoupon.firstPurchaseOnly) {
    return { line1: "Na sua 1ª compra", line2Prefix: "com ", line2Highlight: "desconto!" }
  }
  if (store.topCoupon.discountType === "free_shipping") {
    return { line1: "Peça hoje com", line2Prefix: "frete ", line2Highlight: "grátis!" }
  }
  return COUPON_HEADLINES[seed % COUPON_HEADLINES.length]
}

function formatNumberPtBr(value: number): string {
  return value % 1 === 0 ? value.toFixed(0) : value.toFixed(2).replace(".", ",")
}

function formatPercentPtBr(value: number): string {
  return value % 1 === 0 ? value.toFixed(0) : value.toFixed(1).replace(".", ",")
}

interface OrangeStubDisplay {
  top?: string
  main: string
  bottom: string
  mainFontSize: string
}

function getOrangeStubDisplay(store: CityOfferStore, showCashbackMode: boolean): OrangeStubDisplay {
  if ((showCashbackMode || !store.topCoupon) && store.cashbackPercentage) {
    const pct = `${formatPercentPtBr(store.cashbackPercentage)}%`
    return {
      main: pct,
      bottom: "de volta",
      mainFontSize: pct.length <= 3 ? "4.6cqw" : pct.length === 4 ? "3.7cqw" : "3.1cqw",
    }
  }

  const coupon = store.topCoupon
  if (!coupon) {
    return { main: "OFF", bottom: "na loja", mainFontSize: "4.2cqw" }
  }

  if (coupon.discountType === "free_shipping") {
    return {
      top: "FRETE",
      main: "GRÁTIS",
      bottom: "pra usar",
      mainFontSize: "2.65cqw",
    }
  }

  if (coupon.discountType === "percentage") {
    const pct = `${formatPercentPtBr(Number(coupon.discountValue || 0))}%`
    return {
      main: pct,
      bottom: "OFF",
      mainFontSize: pct.length <= 3 ? "4.7cqw" : pct.length === 4 ? "3.75cqw" : "3.1cqw",
    }
  }

  // Fixed currency discount (R$)
  const val = formatNumberPtBr(Number(coupon.discountValue || 0))
  return {
    top: "R$",
    main: val,
    bottom: "pra usar",
    mainFontSize:
      val.length <= 2
        ? "5.2cqw"
        : val.length === 3
          ? "4.2cqw"
          : val.length <= 5
            ? "3.2cqw"
            : "2.65cqw",
  }
}

function getCouponCodeFontSize(code: string): string {
  const len = code.length
  if (len <= 8) return "4.35cqw"
  if (len <= 10) return "3.8cqw"
  if (len <= 12) return "3.35cqw"
  if (len <= 14) return "2.9cqw"
  if (len <= 17) return "2.5cqw"
  return "2.2cqw"
}

function getStoreNameFontSize(name: string): string {
  const len = name.length
  if (len <= 13) return "3.95cqw"
  if (len <= 22) return "3.45cqw"
  return "3.0cqw"
}

function CouponBannerCard({
  store,
  showCashbackMode,
  isCopied,
  onCopyCoupon,
}: {
  store: CityOfferStore
  showCashbackMode: boolean
  isCopied: boolean
  onCopyCoupon: (e: React.MouseEvent, code: string) => void
}) {
  const avatarUrl = store.storeAvatar ? getR2ImageUrl(store.storeAvatar) : null
  const headline = getPromoHeadline(store, showCashbackMode)
  const stub = getOrangeStubDisplay(store, showCashbackMode)
  const activeCoupon = !showCashbackMode ? store.topCoupon : null
  const ticketMainText = activeCoupon ? activeCoupon.code : "CASHBACK"
  const showSecondaryCashbackPill = Boolean(activeCoupon && store.cashbackPercentage)

  return (
    <Link
      href={`/loja/${encodeURIComponent(store.storeSlug)}`}
      className="group relative block w-full aspect-[467/200] rounded-2xl overflow-hidden border border-brand-border/80 dark:border-dark-border shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 select-none"
      style={{ containerType: "inline-size" }}
      aria-label={
        activeCoupon
          ? `${store.storeName} — Cupom ${activeCoupon.code} (${activeCoupon.label})`
          : `${store.storeName} — ${store.cashbackPercentage}% de cashback`
      }
    >
      {/* Banner background */}
      <img
        src="/images/banners/Cupom.jpeg"
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover pointer-events-none"
      />

      {/* Left Cream Area: Store Logo + Store Name */}
      <div
        className="absolute flex flex-col items-center justify-center text-center"
        style={{
          left: "3.5%",
          top: "6%",
          bottom: "6%",
          width: "39%",
          gap: "2.2cqw",
        }}
      >
        <div
          className="rounded-xl overflow-hidden bg-white border border-black/10 shadow-sm flex items-center justify-center shrink-0"
          style={{ width: "13.8cqw", height: "13.8cqw" }}
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={store.storeName}
              className="w-full h-full object-cover"
              loading="lazy"
              decoding="async"
            />
          ) : (
            <span
              className="font-extrabold text-[#09211b] leading-none"
              style={{ fontSize: "5.4cqw" }}
            >
              {store.storeName.slice(0, 1).toUpperCase()}
            </span>
          )}
        </div>

        <p
          className="font-extrabold text-[#09211b] leading-[1.12] tracking-tight line-clamp-2 break-words w-full px-[1cqw]"
          style={{ fontSize: getStoreNameFontSize(store.storeName) }}
          title={store.storeName}
        >
          {store.storeName}
        </p>

        {showSecondaryCashbackPill && store.cashbackPercentage && (
          <span
            className="inline-flex items-center rounded-full bg-[#09211b]/10 text-[#09211b] font-bold leading-none whitespace-nowrap"
            style={{
              fontSize: "2.15cqw",
              padding: "0.75cqw 2cqw",
            }}
          >
            +{formatPercentPtBr(store.cashbackPercentage)}% cashback
          </span>
        )}
      </div>

      {/* Top-Right Dark Area: Varied Headline */}
      <div
        className="absolute flex flex-col items-center justify-center text-center pointer-events-none"
        style={{
          left: "51%",
          right: "3.5%",
          top: "7%",
          height: "41%",
        }}
      >
        <span
          className="font-extrabold text-white leading-[1.08] tracking-tight drop-shadow-sm whitespace-nowrap"
          style={{ fontSize: "4.15cqw" }}
        >
          {headline.line1}
        </span>
        <span
          className="font-extrabold text-white leading-[1.08] tracking-tight drop-shadow-sm whitespace-nowrap"
          style={{ fontSize: "4.15cqw" }}
        >
          {headline.line2Prefix}
          <span className="text-[#e7da42]">{headline.line2Highlight}</span>
        </span>
      </div>

      {/* Bottom-Right White Ticket: Coupon Code (click to copy) */}
      {activeCoupon ? (
        <button
          type="button"
          onClick={(e) => onCopyCoupon(e, activeCoupon.code)}
          title="Clique para copiar o cupom"
          className="absolute flex flex-col items-start justify-center text-left overflow-hidden cursor-pointer focus:outline-none group/ticket"
          style={{
            left: "46.2%",
            width: "34%",
            top: "56.2%",
            height: "30.2%",
            paddingLeft: "3cqw",
            paddingRight: "2cqw",
            transform: "rotate(-1deg)",
          }}
        >
          <span
            className={`inline-flex items-center gap-[0.8cqw] font-bold uppercase tracking-[0.06em] leading-none transition-colors ${
              isCopied ? "text-emerald-600" : "text-neutral-500 group-hover/ticket:text-[#09211b]"
            }`}
            style={{ fontSize: "2cqw", marginBottom: "0.9cqw" }}
          >
            {isCopied ? (
              <>
                <CheckIcon className="w-[2.4cqw] h-[2.4cqw] shrink-0" />
                <span>Cupom copiado!</span>
              </>
            ) : (
              <span>Use o cupom</span>
            )}
          </span>
          <span
            className="font-black text-[#171717] tracking-tight leading-none w-full truncate"
            style={{ fontSize: getCouponCodeFontSize(ticketMainText) }}
          >
            {ticketMainText}
          </span>
        </button>
      ) : (
        <div
          className="absolute flex flex-col items-start justify-center text-left overflow-hidden pointer-events-none"
          style={{
            left: "46.2%",
            width: "34%",
            top: "56.2%",
            height: "30.2%",
            paddingLeft: "3cqw",
            paddingRight: "2cqw",
            transform: "rotate(-1deg)",
          }}
        >
          <span
            className="font-bold uppercase tracking-[0.06em] leading-none text-neutral-500"
            style={{ fontSize: "2cqw", marginBottom: "0.9cqw" }}
          >
            Na próxima compra
          </span>
          <span
            className="font-black text-[#171717] tracking-tight leading-none w-full truncate"
            style={{ fontSize: "3.9cqw" }}
          >
            CASHBACK
          </span>
        </div>
      )}

      {/* Bottom-Right Orange Stub: Discount Value (% or R$) */}
      <div
        className="absolute flex flex-col items-center justify-center text-center text-white leading-none pointer-events-none overflow-hidden"
        style={{
          left: "82.1%",
          width: "12.4%",
          top: "56.2%",
          height: "30.2%",
          paddingLeft: "0.4cqw",
          paddingRight: "0.4cqw",
          transform: "rotate(0.8deg)",
        }}
      >
        {stub.top && (
          <span
            className="font-extrabold uppercase tracking-tight leading-none opacity-95"
            style={{ fontSize: "2.2cqw", marginBottom: "0.35cqw" }}
          >
            {stub.top}
          </span>
        )}
        <span
          className="font-black tracking-tight leading-none whitespace-nowrap"
          style={{ fontSize: stub.mainFontSize }}
        >
          {stub.main}
        </span>
        <span
          className="font-bold leading-none opacity-95 whitespace-nowrap"
          style={{ fontSize: "1.9cqw", marginTop: "0.45cqw" }}
        >
          {stub.bottom}
        </span>
      </div>
    </Link>
  )
}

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

  const filterChips =
    hasCoupons && hasCashback ? (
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
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              filter === chip.id
                ? "bg-brand-dark text-white dark:bg-white dark:text-brand-dark"
                : "bg-brand-gray dark:bg-dark-border/40 text-brand-dark dark:text-dark-heading hover:bg-brand-border/60 dark:hover:bg-dark-border/70"
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>
    ) : null

  return (
    <HorizontalCarousel
      title={resolvedTitle}
      subtitle={subtitle}
      items={filteredItems}
      headerExtra={filterChips}
      className={
        className
          ? `w-full animate-fade-in ${className}`
          : compact
            ? "mb-2 w-full animate-fade-in"
            : "mb-10 w-full animate-fade-in"
      }
      itemWidthClass={
        compact
          ? "w-[275px] sm:w-[310px]"
          : "w-[295px] sm:w-[340px] lg:w-[375px]"
      }
      renderItem={(store: CityOfferStore) => (
        <CouponBannerCard
          key={store.storeId}
          store={store}
          showCashbackMode={filter === "cashback"}
          isCopied={Boolean(store.topCoupon && copiedCode === store.topCoupon.code)}
          onCopyCoupon={handleCopyCoupon}
        />
      )}
    />
  )
}
