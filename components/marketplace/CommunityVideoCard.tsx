"use client"

import React, { useCallback, memo } from "react"
import Link from "next/link"
import { recordVideoClick, recordVideoView, type CommunityVideoItem } from "@/app/actions/marketplace/community-videos"
import { getStoreUrl } from "@/lib/utils/url-generator"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { formatCurrency } from "@/lib/utils"

interface CommunityVideoCardProps {
  video: CommunityVideoItem & {
    partner?: {
      name?: string
      store_name?: string
      store_image_url?: string | null
      short_id?: string | null
      id?: string | null
      slug?: string | null
      city?: string | null
      state?: string | null
    } | null
  }
  onOpen: (videoId: string) => void
  className?: string
  priority?: boolean
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
}

export const CommunityVideoCard = memo(function CommunityVideoCard({
  video,
  onOpen,
  className = "w-full",
  priority = false,
}: CommunityVideoCardProps) {
  const handleOpen = useCallback(() => {
    recordVideoView(video.id).catch(() => {})
    onOpen(video.id)
  }, [video.id, onOpen])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault()
        handleOpen()
      }
    },
    [handleOpen],
  )

  const handleLinkedItemClick = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      recordVideoClick(video.id).catch(() => {})
    },
    [video.id],
  )

  const storeName = video.partner?.name || video.partner?.store_name || "Loja parceira"
  const storeLogo = video.partner?.store_image_url
    ? getR2ImageUrl(video.partner.store_image_url, "thumb")
    : null
  const showLocation =
    Boolean(video.is_fallback || video.geo_scope !== "city") &&
    Boolean(video.partner?.city)
  const locationText = showLocation
    ? [video.partner?.city, video.partner?.state].filter(Boolean).join(", ")
    : null

  const linked = video.linked_item || null
  const displayPrice = linked?.displayPrice ?? linked?.price ?? null
  const hasDiscount = Boolean(linked?.hasDiscount && (linked?.discountPercent ?? 0) > 0)

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleOpen}
      onKeyDown={handleKeyDown}
      className={`flex flex-col group cursor-pointer text-left select-none ${className}`}
    >
      {/* 9:16 Video Thumbnail */}
      <div className="relative w-full aspect-[9/16] rounded-[16px] overflow-hidden bg-brand-gray mb-2.5 shrink-0 dark:bg-dark-border/30">
        <img
          src={video.video_thumbnail}
          alt={video.title || linked?.name || "Vídeo da comunidade"}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
        />

        {/* Top-left duration pill */}
        <div className="absolute top-2 left-2 bg-black/60 backdrop-blur-[2px] text-white text-[11px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1 leading-tight">
          <svg className="w-2.5 h-2.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
          <span>{formatDuration(video.duration)}</span>
        </div>

        {/* Bottom gradient + Store info inside video */}
        <div className="absolute inset-x-0 bottom-0 pt-10 pb-2.5 px-2.5 bg-gradient-to-t from-black/75 via-black/30 to-transparent">
          {video.partner?.id ? (
            <Link
              href={getStoreUrl(video.partner)}
              prefetch={false}
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1.5 min-w-0 group/store"
            >
              {storeLogo ? (
                <img
                  src={storeLogo}
                  alt={storeName}
                  className="w-5 h-5 rounded-full object-cover shrink-0 border border-white/30"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <span className="w-5 h-5 rounded-full bg-brand-green/85 flex items-center justify-center text-[10px] font-bold text-white shrink-0 border border-white/30">
                  {storeName.charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate leading-tight drop-shadow-sm group-hover/store:underline">
                  {storeName}
                </p>
                {locationText && (
                  <p className="text-[10px] text-white/80 truncate leading-tight mt-0.5">
                    {locationText}
                  </p>
                )}
              </div>
            </Link>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-5 h-5 rounded-full bg-brand-green/85 flex items-center justify-center text-[10px] font-bold text-white shrink-0 border border-white/30">
                {storeName.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate leading-tight drop-shadow-sm">
                  {storeName}
                </p>
                {locationText && (
                  <p className="text-[10px] text-white/80 truncate leading-tight mt-0.5">
                    {locationText}
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Below thumbnail: Linked item (title + square thumb + price) or video title */}
      {linked ? (
        <div className="px-0.5 flex flex-col gap-1.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-[13px] font-normal text-brand-dark line-clamp-2 leading-snug flex-1 min-w-0 dark:text-dark-heading">
              {linked.name}
            </h3>
            {linked.imageUrl && (
              linked.url ? (
                <Link
                  href={linked.url}
                  prefetch={false}
                  onClick={handleLinkedItemClick}
                  className="w-10 h-10 rounded-[8px] overflow-hidden bg-brand-gray shrink-0 border border-black/5 dark:bg-dark-border/30 dark:border-white/10"
                  aria-label={`Ver ${linked.name}`}
                >
                  <img
                    src={linked.imageUrl}
                    alt={linked.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                </Link>
              ) : (
                <div className="w-10 h-10 rounded-[8px] overflow-hidden bg-brand-gray shrink-0 border border-black/5 dark:bg-dark-border/30 dark:border-white/10">
                  <img
                    src={linked.imageUrl}
                    alt={linked.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
              )
            )}
          </div>

          {linked.type === "collection" ? (
            <span className="text-xs text-brand-inactive-text dark:text-dark-body">
              {linked.itemsCount || 0} {(linked.itemsCount || 0) === 1 ? "item" : "itens"}
            </span>
          ) : linked.showPrice === false ? (
            <span className="text-xs font-semibold text-brand-dark dark:text-dark-heading">
              Preço sob consulta
            </span>
          ) : displayPrice != null ? (
            <div className="flex flex-col">
              {hasDiscount && (
                <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                  {linked.referencePrice != null && linked.referencePrice > displayPrice && (
                    <span className="text-[11px] text-brand-inactive-text line-through leading-tight dark:text-dark-body">
                      {formatCurrency(linked.referencePrice)}
                    </span>
                  )}
                  <span className="inline-flex items-center rounded-[5px] px-1.5 py-0.5 text-[10px] font-bold leading-tight whitespace-nowrap bg-brand-green-secondary text-brand-green dark:bg-emerald-900/30 dark:text-emerald-400">
                    {linked.discountPercent}% OFF
                  </span>
                </div>
              )}
              <span className="text-sm font-bold text-brand-dark leading-tight dark:text-dark-heading">
                {formatCurrency(displayPrice)}
              </span>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="px-0.5">
          <h3 className="text-[13px] font-normal text-brand-dark line-clamp-2 leading-snug dark:text-dark-heading">
            {video.title || "Vídeo da comunidade"}
          </h3>
        </div>
      )}
    </div>
  )
})
