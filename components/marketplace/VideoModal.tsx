"use client"

import React, { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import { recordVideoClick, toggleCommunityVideoLike, type CommunityVideoLinkedItem } from "@/app/actions/marketplace/community-videos"
import { getLinkedItemData, type LinkedItemData } from "@/app/actions/marketplace/video-linked-item"
import Link from "next/link"
import { XIcon, ChevronDownIcon, FlagIcon, HeartIcon, ShareIcon, ThreeDotsIcon } from "@/lib/icons"
import { ActionsDropdown, DropdownItem } from "@/components/reusable"
import { formatCurrency } from "@/lib/utils"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { getStoreUrl } from "@/lib/utils/url-generator"
import { useModalLayer } from "@/lib/modal-stack"
import { ReportModal } from "./ReportModal"
import { recordUserInterest } from "@/lib/marketplace/user-interests"
import { useSupabase } from "@/providers/supabase-provider"
import { useNotification } from "@/hooks/use-notification"

export interface VideoData {
  id: string
  title: string | null
  description: string | null
  video_url: string
  video_thumbnail: string
  video_type?: "upload" | "youtube" | "vimeo" | null
  video_provider_id?: string | null
  duration: number
  linked_item_type: "product" | "service" | "collection" | null
  linked_item_id: string | null
  linked_item?: CommunityVideoLinkedItem | null
  partner_id: string
  views_count: number
  likes_count?: number
  partner?: { name?: string; store_name?: string; store_image_url: string | null; short_id?: string | null; id?: string | null; slug?: string | null; city?: string | null; state?: string | null } | null
}

interface VideoModalProps {
  video: VideoData | null
  videos?: VideoData[]
  isOpen: boolean
  onClose: () => void
  onSelectVideo?: (videoId: string) => void
  initialLiked?: boolean
  likedIds?: Set<string>
  likesCountOverrides?: Map<string, number>
  onLikeChanged?: (videoId: string, liked: boolean, likesCount: number) => void
  hasMore?: boolean
  isLoadingMore?: boolean
  onLoadMore?: () => void
}

const MAX_DESC_LENGTH = 100

type EmbedProvider = "youtube" | "vimeo"

interface EmbedInfo {
  provider: EmbedProvider
  id: string
  src: string
}

function parseEmbedInfo(
  url: string | null | undefined,
  providerHint?: string | null,
  providerIdHint?: string | null,
): EmbedInfo | null {
  const raw = (url || "").trim()
  if (!raw) return null

  let ytId: string | null = null
  let vimeoId: string | null = null

  if (providerHint === "youtube" && providerIdHint && /^[A-Za-z0-9_-]{11}$/.test(providerIdHint)) {
    ytId = providerIdHint
  } else if (providerHint === "vimeo" && providerIdHint && /^\d+$/.test(providerIdHint)) {
    vimeoId = providerIdHint
  } else {
    const ytMatch = raw.match(
      /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/,
    )
    if (ytMatch) ytId = ytMatch[1]
    if (!ytId) {
      const vimeoMatch = raw.match(/(?:vimeo\.com\/(?:video\/)?|player\.vimeo\.com\/video\/)(\d+)/)
      if (vimeoMatch) vimeoId = vimeoMatch[1]
    }
  }

  if (ytId) {
    return {
      provider: "youtube",
      id: ytId,
      src: `https://www.youtube.com/embed/${ytId}?enablejsapi=1&playsinline=1&autoplay=1&rel=0&modestbranding=1`,
    }
  }

  if (vimeoId) {
    return {
      provider: "vimeo",
      id: vimeoId,
      src: `https://player.vimeo.com/video/${vimeoId}?api=1&playsinline=1&autoplay=1`,
    }
  }

  return null
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(Number(sec) || 0))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${m}:${s.toString().padStart(2, "0")}`
}

interface VideoSlideProps {
  video: VideoData
  isActive: boolean
  isNearActive: boolean
  isMuted: boolean
  onToggleMute: () => void
  onClose: () => void
  initialLiked: boolean
  onLikeChanged?: (videoId: string, liked: boolean, likesCount: number) => void
  onOpenReport: (video: VideoData) => void
  registerTogglePlay: (fn: (() => void) | null) => void
}

const VideoSlide = memo(function VideoSlide({
  video,
  isActive,
  isNearActive,
  isMuted,
  onToggleMute,
  onClose,
  initialLiked,
  onLikeChanged,
  onOpenReport,
  registerTogglePlay,
}: VideoSlideProps) {
  const { user } = useSupabase()
  const { success: notifySuccess, error: notifyError } = useNotification()
  const videoRef = useRef<HTMLVideoElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const progressBarRef = useRef<HTMLDivElement>(null)
  const [linkedItem, setLinkedItem] = useState<LinkedItemData | null>(null)
  const [linkedItemLoading, setLinkedItemLoading] = useState(false)
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)
  const [liked, setLiked] = useState(initialLiked)
  const [likesCount, setLikesCount] = useState(Number(video.likes_count ?? 0))
  const [likePending, setLikePending] = useState(false)

  // Custom player state
  const [isPlaying, setIsPlaying] = useState(isActive)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(Number(video.duration || 0))

  const embedInfo = useMemo(
    () => parseEmbedInfo(video.video_url, video.video_type, video.video_provider_id),
    [video.video_url, video.video_type, video.video_provider_id],
  )
  const isEmbed = !!embedInfo

  const sendEmbedCommand = useCallback(
    (func: "play" | "pause" | "mute" | "unmute" | "seek", value?: number) => {
      const iframe = iframeRef.current
      if (!iframe || !embedInfo || !iframe.contentWindow) return

      if (embedInfo.provider === "youtube") {
        const ytFunc =
          func === "play" ? "playVideo" :
          func === "pause" ? "pauseVideo" :
          func === "mute" ? "mute" :
          func === "unmute" ? "unMute" :
          "seekTo"
        const args = func === "seek" ? [Number(value) || 0, true] : []
        iframe.contentWindow.postMessage(
          JSON.stringify({ event: "command", func: ytFunc, args }),
          "https://www.youtube.com",
        )
        return
      }

      const payload =
        func === "play" ? { method: "play" } :
        func === "pause" ? { method: "pause" } :
        func === "mute" ? { method: "setVolume", value: 0 } :
        func === "unmute" ? { method: "setVolume", value: 1 } :
        { method: "setCurrentTime", value: Number(value) || 0 }
      iframe.contentWindow.postMessage(JSON.stringify(payload), "https://player.vimeo.com")
    },
    [embedInfo],
  )

  const handleIframeLoad = useCallback(() => {
    const iframe = iframeRef.current
    if (!iframe || !embedInfo || !iframe.contentWindow) return

    if (embedInfo.provider === "youtube") {
      iframe.contentWindow.postMessage(
        JSON.stringify({ event: "listening", id: `dudit-video-${video.id}`, channel: "widget" }),
        "https://www.youtube.com",
      )
      if (isMuted) sendEmbedCommand("mute")
      return
    }

    iframe.contentWindow.postMessage(
      JSON.stringify({ method: "addEventListener", value: "play" }),
      "https://player.vimeo.com",
    )
    for (const evt of ["pause", "finish", "timeupdate", "loaded", "volumechange"]) {
      iframe.contentWindow.postMessage(
        JSON.stringify({ method: "addEventListener", value: evt }),
        "https://player.vimeo.com",
      )
    }
    if (isMuted) sendEmbedCommand("mute")
  }, [embedInfo, video.id, isMuted, sendEmbedCommand])

  // Sync mute state on active video/embed
  useEffect(() => {
    if (!isActive) return
    if (isEmbed) {
      sendEmbedCommand(isMuted ? "mute" : "unmute")
    } else if (videoRef.current) {
      videoRef.current.muted = isMuted
    }
  }, [isActive, isMuted, isEmbed, sendEmbedCommand])

  useEffect(() => {
    if (!isActive || !embedInfo) return
    const handleMessage = (event: MessageEvent) => {
      let host = ""
      try { host = new URL(event.origin).hostname } catch { return }
      const isYt = embedInfo.provider === "youtube" && /(^|\.)youtube\.com$/.test(host)
      const isVimeo = embedInfo.provider === "vimeo" && /(^|\.)vimeo\.com$/.test(host)
      if (!isYt && !isVimeo) return

      let data: any = event.data
      if (typeof data === "string") {
        try { data = JSON.parse(data) } catch { return }
      }
      if (!data || typeof data !== "object") return

      if (isYt) {
        if (data.event === "infoDelivery" && data.info) {
          const info = data.info
          if (typeof info.playerState === "number") {
            setIsPlaying(info.playerState === 1 || info.playerState === 3)
          }
          if (typeof info.currentTime === "number") setCurrentTime(info.currentTime)
          if (typeof info.duration === "number" && info.duration > 0) setDuration(info.duration)
        }
        return
      }

      switch (data.event) {
        case "play":
          setIsPlaying(true)
          break
        case "pause":
        case "finish":
          setIsPlaying(false)
          break
        case "timeupdate":
          if (data.data) {
            if (typeof data.data.seconds === "number") setCurrentTime(data.data.seconds)
            if (typeof data.data.duration === "number" && data.data.duration > 0) setDuration(data.data.duration)
          }
          break
      }
    }
    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [isActive, embedInfo])

  const togglePlay = useCallback(() => {
    if (!isActive) return
    if (isEmbed) {
      if (isPlaying) {
        sendEmbedCommand("pause")
        setIsPlaying(false)
      } else {
        sendEmbedCommand("play")
        setIsPlaying(true)
      }
      return
    }
    const el = videoRef.current
    if (!el) return
    if (el.paused) {
      el.play().then(() => setIsPlaying(true)).catch(() => {})
    } else {
      el.pause()
      setIsPlaying(false)
    }
  }, [isActive, isEmbed, isPlaying, sendEmbedCommand])

  // Register spacebar togglePlay callback when this slide is active
  useEffect(() => {
    if (!isActive) return
    registerTogglePlay(togglePlay)
    return () => registerTogglePlay(null)
  }, [isActive, togglePlay, registerTogglePlay])

  // Play when active, pause & reset when scrolled away
  useEffect(() => {
    if (!isActive) {
      if (videoRef.current) {
        videoRef.current.pause()
        try { videoRef.current.currentTime = 0 } catch {}
      }
      setIsPlaying(false)
      setCurrentTime(0)
      return
    }

    setDuration(Number(video.duration || 0))

    if (isEmbed) {
      setIsPlaying(true)
      return
    }

    const el = videoRef.current
    if (el) {
      el.muted = isMuted
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false))
    }
  }, [isActive, video.video_url, video.duration, isEmbed])

  useEffect(() => {
    if (!isActive || !video.id) return
    recordUserInterest({
      action: "view",
      entityType: "video",
      entityId: video.id,
      partnerId: video.partner_id || null,
      storeId: (video as any).store_id || video.partner?.id || null,
      query: video.title || null,
    })
  }, [isActive, video.id, video.partner_id, video.title])

  useEffect(() => {
    setLiked(initialLiked)
    setLikesCount(Number(video.likes_count ?? 0))
  }, [video.id, initialLiked, video.likes_count])

  useEffect(() => {
    if (!isNearActive) return
    setDescriptionExpanded(false)
    if (!video.linked_item_type || !video.linked_item_id) {
      setLinkedItem(null)
      setLinkedItemLoading(false)
      return
    }
    if (video.linked_item && video.linked_item.url) {
      setLinkedItem({
        type: video.linked_item.type,
        id: video.linked_item.id,
        name: video.linked_item.name,
        imageUrl: video.linked_item.imageUrl || "/images/Placeholder.png",
        url: video.linked_item.url,
        displayPrice: video.linked_item.displayPrice ?? video.linked_item.price ?? 0,
        referencePrice: video.linked_item.referencePrice ?? null,
        discountPercent: video.linked_item.discountPercent,
        hasDiscount: video.linked_item.hasDiscount,
        showPrice: video.linked_item.showPrice,
        itemsCount: video.linked_item.itemsCount,
      })
      setLinkedItemLoading(false)
      return
    }
    let cancelled = false
    setLinkedItemLoading(true)
    getLinkedItemData(video.linked_item_type, video.linked_item_id)
      .then((res) => {
        if (!cancelled) setLinkedItem(res)
      })
      .catch((err) => {
        console.error("[VideoModal] Failed to fetch linked item:", err)
        if (!cancelled) setLinkedItem(null)
      })
      .finally(() => {
        if (!cancelled) setLinkedItemLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [isNearActive, video.id, video.linked_item_type, video.linked_item_id, video.linked_item])

  const handleToggleLike = useCallback(async () => {
    if (!video.id || likePending) return
    if (!user?.id) {
      notifyError("Faça login", "Entre na sua conta para curtir vídeos.")
      return
    }
    const prevLiked = liked
    const prevCount = likesCount
    const optimisticLiked = !prevLiked
    const optimisticCount = Math.max(0, prevCount + (optimisticLiked ? 1 : -1))

    setLiked(optimisticLiked)
    setLikesCount(optimisticCount)
    setLikePending(true)

    try {
      const res = await toggleCommunityVideoLike(video.id)
      if (res.success && res.data) {
        setLiked(res.data.liked)
        setLikesCount(res.data.likesCount)
        onLikeChanged?.(video.id, res.data.liked, res.data.likesCount)
      } else {
        setLiked(prevLiked)
        setLikesCount(prevCount)
        if (!res.success && res.error) notifyError("Curtida", res.error)
      }
    } catch {
      setLiked(prevLiked)
      setLikesCount(prevCount)
    } finally {
      setLikePending(false)
    }
  }, [video.id, likePending, user?.id, liked, likesCount, onLikeChanged, notifyError])

  const handleShare = useCallback(async () => {
    if (!video.id || typeof window === "undefined") return
    const shareUrl = `${window.location.origin}/explorar?video=${video.id}`
    const shareTitle = video.title || linkedItem?.name || "Vídeo na Dudit"

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: shareTitle, url: shareUrl })
        return
      } catch (err: any) {
        if (err?.name === "AbortError") return
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl)
      notifySuccess("Link copiado!", "Link do vídeo copiado para compartilhar.")
    } catch {
      notifyError("Erro", "Não foi possível copiar o link do vídeo.")
    }
  }, [video.id, video.title, linkedItem?.name, notifySuccess, notifyError])

  const handleLinkedClick = useCallback(() => {
    recordVideoClick(video.id).catch(() => {})
    recordUserInterest({
      action: "video_click",
      entityType: video.linked_item_type === "service" ? "servico" : "produto",
      entityId: video.linked_item_id || video.id,
      partnerId: video.partner_id || null,
      storeId: (video as any).store_id || video.partner?.id || null,
      query: linkedItem?.name || video.title || null,
    })
  }, [video, linkedItem?.name])

  const handleSeek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const bar = progressBarRef.current
    if (!bar) return

    if (isEmbed) {
      const total = duration || Number(video.duration || 0)
      if (!total || !Number.isFinite(total)) return
      const rect = bar.getBoundingClientRect()
      const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1)
      const nextTime = ratio * total
      sendEmbedCommand("seek", nextTime)
      setCurrentTime(nextTime)
      return
    }

    const el = videoRef.current
    if (!el) return
    const total = el.duration || duration
    if (!total || !Number.isFinite(total)) return
    const rect = bar.getBoundingClientRect()
    const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1)
    el.currentTime = ratio * total
    setCurrentTime(el.currentTime)
  }, [duration, isEmbed, sendEmbedCommand, video.duration])

  const handleReportClick = useCallback(() => {
    if (isEmbed) {
      sendEmbedCommand("pause")
    } else {
      videoRef.current?.pause()
    }
    setIsPlaying(false)
    onOpenReport(video)
  }, [isEmbed, sendEmbedCommand, onOpenReport, video])

  const description = video.description || ""
  const shouldTruncate = description.length > MAX_DESC_LENGTH
  const storeName = video.partner?.name || video.partner?.store_name || "Loja Parceira"
  const storeLogo = video.partner?.store_image_url ? getR2ImageUrl(video.partner.store_image_url, "thumb") : null
  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0

  return (
    <div
      className="relative w-full h-full shrink-0 snap-start snap-always overflow-hidden bg-black flex items-center justify-center"
      onClick={(e) => {
        e.stopPropagation()
        togglePlay()
      }}
    >
      {/* Blurred poster backdrop on tablet/desktop to fill the side areas */}
      <div className="hidden sm:block absolute inset-0 pointer-events-none" aria-hidden="true">
        {video.video_thumbnail && (
          <img
            src={video.video_thumbnail}
            alt=""
            className="w-full h-full object-cover scale-110 blur-2xl opacity-50"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/25 to-black/70" />
      </div>

      {/* Video Element (Custom Controls) — only mount heavy iframe when active, video when near active */}
      {embedInfo ? (
        isActive ? (
          <iframe
            ref={iframeRef}
            key={`${embedInfo.provider}-${embedInfo.id}`}
            src={embedInfo.src}
            title={video.title || "Vídeo"}
            onLoad={handleIframeLoad}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            className="relative z-10 w-full h-full border-0 bg-black"
          />
        ) : (
          <img
            src={video.video_thumbnail}
            alt={video.title || "Vídeo"}
            className="relative z-10 w-full h-full object-contain bg-black"
          />
        )
      ) : isNearActive ? (
        <video
          ref={videoRef}
          autoPlay={isActive}
          loop
          playsInline
          muted={isMuted}
          preload={isActive ? "auto" : "metadata"}
          poster={video.video_thumbnail}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
              setDuration(e.currentTarget.duration)
            }
          }}
          className="relative z-10 w-full h-full object-contain cursor-pointer"
        >
          {video.video_url && <source src={video.video_url} />}
        </video>
      ) : (
        <img
          src={video.video_thumbnail}
          alt={video.title || "Vídeo"}
          className="relative z-10 w-full h-full object-contain bg-black"
        />
      )}

      {/* Center Play Indicator when paused */}
      {isActive && !isPlaying && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <div className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-sm flex items-center justify-center text-white shadow-lg">
            <svg className="w-7 h-7 ml-1" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
      )}

      {/* Top Gradient + Close & Mute Buttons */}
      <div
        className="absolute inset-x-0 top-0 z-30 flex items-center justify-between p-3 sm:px-5 sm:py-4 lg:px-7 lg:py-5 bg-gradient-to-b from-black/60 via-black/20 to-transparent"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="w-10 h-10 bg-black/35 hover:bg-black/55 backdrop-blur-sm rounded-full flex items-center justify-center text-white transition-colors cursor-pointer"
          aria-label="Fechar vídeo"
        >
          <XIcon size={20} />
        </button>

        <button
          onClick={onToggleMute}
          className="w-10 h-10 bg-black/35 hover:bg-black/55 backdrop-blur-sm rounded-full flex items-center justify-center text-white transition-colors cursor-pointer"
          aria-label={isMuted ? "Ativar som" : "Silenciar"}
          title={isMuted ? "Ativar som" : "Silenciar"}
        >
          {isMuted ? (
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
        </button>
      </div>

      {/* Bottom Gradient for text legibility */}
      <div className="absolute inset-x-0 bottom-0 h-56 sm:h-64 lg:h-72 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none z-10" />

      {/* Right Action Rail (Like + Share + More/Report via ActionsDropdown) */}
      <div
        className="absolute right-3 bottom-12 sm:right-5 sm:bottom-16 lg:right-8 lg:bottom-20 z-30 flex flex-col items-center gap-3.5 sm:gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col items-center gap-1">
          <button
            onClick={handleToggleLike}
            disabled={likePending}
            className={`w-11 h-11 rounded-full flex items-center justify-center text-white backdrop-blur-sm transition-colors cursor-pointer ${
              liked
                ? "bg-red-500/90 hover:bg-red-500"
                : "bg-black/35 hover:bg-black/55"
            }`}
            aria-label={liked ? "Descurtir vídeo" : "Curtir vídeo"}
            aria-pressed={liked}
            title={liked ? "Descurtir" : "Curtir"}
          >
            <HeartIcon size={20} className={liked ? "fill-white text-white" : "text-white"} />
          </button>
          {likesCount > 0 && (
            <span className="text-[11px] font-semibold text-white drop-shadow tabular-nums">
              {likesCount}
            </span>
          )}
        </div>

        <button
          onClick={handleShare}
          className="w-11 h-11 bg-black/35 hover:bg-black/55 backdrop-blur-sm rounded-full flex items-center justify-center text-white transition-colors cursor-pointer"
          aria-label="Compartilhar vídeo"
          title="Compartilhar vídeo"
        >
          <ShareIcon size={20} />
        </button>

        <ActionsDropdown
          trigger={
            <button
              type="button"
              className="w-11 h-11 bg-black/35 hover:bg-black/55 backdrop-blur-sm rounded-full flex items-center justify-center text-white transition-colors cursor-pointer"
              aria-label="Mais opções"
              title="Mais opções"
            >
              <ThreeDotsIcon size={20} className="text-white" />
            </button>
          }
        >
          <DropdownItem onClick={handleReportClick} className="text-red-500 hover:text-red-600 dark:text-red-400">
            <FlagIcon size={16} /> Denunciar vídeo
          </DropdownItem>
        </ActionsDropdown>
      </div>

      {/* Bottom Left: Store Info + Description + Linked Item */}
      <div
        className="absolute bottom-7 left-3 sm:left-6 lg:left-10 sm:bottom-10 lg:bottom-12 right-16 sm:right-24 lg:right-28 sm:max-w-md lg:max-w-xl z-30 pointer-events-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 lg:gap-3 mb-2">
          {video.partner?.id ? (
            <Link
              href={getStoreUrl(video.partner)}
              className="flex items-center gap-2.5 lg:gap-3 min-w-0"
            >
              {storeLogo ? (
                <img
                  src={storeLogo}
                  alt={storeName}
                  className="w-10 h-10 lg:w-11 lg:h-11 rounded-full object-cover shrink-0 border-2 border-white/30"
                />
              ) : (
                <div className="w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-brand-green/80 flex items-center justify-center text-white font-bold text-sm shrink-0 border-2 border-white/30">
                  {storeName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm lg:text-base font-bold text-white drop-shadow-lg truncate">
                  {storeName}
                </p>
                {video.partner?.city && (
                  <p className="text-[11px] lg:text-xs text-white/80 drop-shadow truncate">
                    {[video.partner.city, video.partner.state].filter(Boolean).join(", ")}
                  </p>
                )}
              </div>
            </Link>
          ) : (
            <>
              {storeLogo ? (
                <img
                  src={storeLogo}
                  alt={storeName}
                  className="w-10 h-10 lg:w-11 lg:h-11 rounded-full object-cover shrink-0 border-2 border-white/30"
                />
              ) : (
                <div className="w-10 h-10 lg:w-11 lg:h-11 rounded-full bg-brand-green/80 flex items-center justify-center text-white font-bold text-sm shrink-0 border-2 border-white/30">
                  {storeName.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm lg:text-base font-bold text-white drop-shadow-lg truncate">
                  {storeName}
                </p>
                {video.partner?.city && (
                  <p className="text-[11px] lg:text-xs text-white/80 drop-shadow truncate">
                    {[video.partner.city, video.partner.state].filter(Boolean).join(", ")}
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Description */}
        {description && (
          <div
            data-video-desc-scroll={descriptionExpanded ? "true" : undefined}
            className="mb-2.5 text-xs sm:text-sm text-white/95 drop-shadow-md max-h-24 overflow-y-auto overscroll-contain"
          >
            <p className={!descriptionExpanded ? "line-clamp-2" : "whitespace-pre-wrap"}>
              {description}
            </p>
            {shouldTruncate && (
              <button
                onClick={() => setDescriptionExpanded(!descriptionExpanded)}
                className="flex items-center gap-0.5 text-white font-bold text-[11px] mt-1 hover:underline cursor-pointer"
              >
                {descriptionExpanded ? "menos" : "mais"}
                <ChevronDownIcon size={12} className={`transition-transform duration-200 ${descriptionExpanded ? "rotate-180" : ""}`} />
              </button>
            )}
          </div>
        )}

        {/* Linked Item */}
        {linkedItemLoading && (
          <div className="flex items-center gap-2.5 animate-pulse">
            <div className="w-10 h-10 lg:w-12 lg:h-12 rounded-lg bg-white/20 shrink-0" />
            <div className="flex-1 space-y-1">
              <div className="h-3 bg-white/20 rounded w-24" />
              <div className="h-3 bg-white/20 rounded w-16" />
            </div>
          </div>
        )}

        {linkedItem && !linkedItemLoading && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="flex items-center gap-2.5 lg:gap-3"
          >
            <Link
              href={linkedItem.url}
              onClick={handleLinkedClick}
              className="shrink-0 block"
            >
              <div className="w-10 h-10 lg:w-12 lg:h-12 rounded-lg overflow-hidden bg-white/10 shrink-0 border border-white/20">
                <img
                  src={linkedItem.imageUrl}
                  alt={linkedItem.name}
                  className="w-full h-full object-cover"
                />
              </div>
            </Link>

            <div className="min-w-0 flex-1">
              <Link
                href={linkedItem.url}
                onClick={handleLinkedClick}
                className="hover:no-underline block"
              >
                <h4 className="font-bold text-xs sm:text-sm lg:text-base text-white drop-shadow-lg line-clamp-1 leading-snug hover:underline">
                  {linkedItem.name}
                </h4>
              </Link>
              {linkedItem.type === "collection" ? (
                <span className="text-[11px] lg:text-xs text-white/80 font-medium">
                  {linkedItem.itemsCount} {linkedItem.itemsCount === 1 ? "item" : "itens"}
                </span>
              ) : linkedItem.showPrice !== false ? (
                <span className="text-xs lg:text-sm font-bold text-white drop-shadow-lg">
                  {formatCurrency(linkedItem.displayPrice || 0)}
                </span>
              ) : (
                <span className="text-[11px] lg:text-xs font-bold text-white/80">
                  Preço sob consulta
                </span>
              )}
            </div>
          </motion.div>
        )}
      </div>

      {/* Bottom Sleek Progress Bar */}
      <div
        ref={progressBarRef}
        onClick={handleSeek}
        role="slider"
        aria-label="Progresso do vídeo"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(currentTime)}
        title={`${formatTime(currentTime)} / ${formatTime(duration)}`}
        className="absolute inset-x-0 bottom-0 z-30 h-4 sm:h-5 flex items-end cursor-pointer group/progress"
      >
        <div className="w-full h-1 sm:h-1.5 group-hover/progress:h-1.5 sm:group-hover/progress:h-2 bg-white/25 transition-all">
          <div
            className="h-full bg-white transition-[width] duration-100 ease-linear"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  )
})

export function VideoModal({
  video,
  videos,
  isOpen,
  onClose,
  onSelectVideo,
  initialLiked = false,
  likedIds,
  likesCountOverrides,
  onLikeChanged,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
}: VideoModalProps) {
  const [mounted, setMounted] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [reportVideo, setReportVideo] = useState<VideoData | null>(null)

  const feedRef = useRef<HTMLDivElement>(null)
  const activeTogglePlayRef = useRef<(() => void) | null>(null)
  const lastWheelNavRef = useRef(0)
  const didInitScrollRef = useRef(false)
  const isInitializingScrollRef = useRef(false)
  const [sessionVideos, setSessionVideos] = useState<VideoData[]>([])
  const sessionVideosRef = useRef<VideoData[]>([])
  sessionVideosRef.current = sessionVideos

  // Snapshot feed order when the modal opens, and only append new infinite-scroll items at the end
  useEffect(() => {
    if (!isOpen) {
      setSessionVideos([])
      return
    }

    const baseList = Array.isArray(videos) && videos.length > 0 ? videos : []
    setSessionVideos((prev) => {
      if (prev.length === 0) {
        const initial: VideoData[] = []
        const seen = new Set<string>()
        if (video && !baseList.some((v) => v.id === video.id)) {
          initial.push(video)
          seen.add(video.id)
        }
        for (const item of baseList) {
          if (!item?.id || seen.has(item.id)) continue
          seen.add(item.id)
          initial.push(item)
        }
        if (initial.length === 0 && video) {
          initial.push(video)
        }
        return initial
      }

      // Already open: only append newly loaded items (never reorder existing slides)
      const existingIds = new Set(prev.map((v) => v.id))
      const appended: VideoData[] = []
      for (const item of baseList) {
        if (item?.id && !existingIds.has(item.id)) {
          existingIds.add(item.id)
          appended.push(item)
        }
      }
      return appended.length > 0 ? [...prev, ...appended] : prev
    })
  }, [isOpen, videos, video])

  // Apply latest likes_count overrides without changing slide order
  const feedVideos = useMemo<VideoData[]>(() => {
    const source = sessionVideos.length > 0
      ? sessionVideos
      : (Array.isArray(videos) && videos.length > 0 ? videos : (video ? [video] : []))

    if (!likesCountOverrides || likesCountOverrides.size === 0) return source
    return source.map((item) => {
      const overrideCount = likesCountOverrides.get(item.id)
      return overrideCount !== undefined ? { ...item, likes_count: overrideCount } : item
    })
  }, [sessionVideos, videos, video, likesCountOverrides])

  const initialIndex = useMemo(() => {
    if (!video?.id) return 0
    const idx = feedVideos.findIndex((v) => v.id === video.id)
    return idx >= 0 ? idx : 0
  }, [feedVideos, video?.id])

  const [activeIndex, setActiveIndex] = useState(initialIndex)
  const activeIndexRef = useRef(activeIndex)
  activeIndexRef.current = activeIndex

  // z-index dinâmico: este modal abre acima de tudo que já estava aberto.
  const zIndex = useModalLayer(isOpen)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!isOpen) {
      setReportVideo(null)
      didInitScrollRef.current = false
      isInitializingScrollRef.current = false
    }
  }, [isOpen])

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden"
    } else {
      document.body.style.overflow = ""
    }
    return () => {
      document.body.style.overflow = ""
    }
  }, [isOpen])

  // Position scroll container immediately on open to the exact clicked video
  useLayoutEffect(() => {
    if (!isOpen || !mounted || feedVideos.length === 0) return
    const el = feedRef.current
    if (!el || didInitScrollRef.current) return

    const targetIdx = video?.id
      ? Math.max(0, feedVideos.findIndex((v) => v.id === video.id))
      : 0

    didInitScrollRef.current = true
    isInitializingScrollRef.current = true
    setActiveIndex(targetIdx)
    activeIndexRef.current = targetIdx

    // Temporarily disable scroll-snap so synchronous scrollTop assignment lands on the exact slide
    el.style.scrollSnapType = "none"
    el.scrollTop = targetIdx * el.clientHeight

    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      if (feedRef.current) {
        feedRef.current.scrollTop = targetIdx * feedRef.current.clientHeight
      }
      raf2 = requestAnimationFrame(() => {
        if (feedRef.current) {
          feedRef.current.style.scrollSnapType = ""
        }
        isInitializingScrollRef.current = false
      })
    })

    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      if (feedRef.current) {
        feedRef.current.style.scrollSnapType = ""
      }
      isInitializingScrollRef.current = false
    }
  }, [isOpen, mounted, feedVideos.length, video?.id])

  // Trigger infinite load when user approaches the end of the vertical feed
  useEffect(() => {
    if (!isOpen || !hasMore || isLoadingMore || !onLoadMore) return
    if (activeIndex >= feedVideos.length - 3) {
      onLoadMore()
    }
  }, [isOpen, activeIndex, feedVideos.length, hasMore, isLoadingMore, onLoadMore])

  const scrollToIndex = useCallback((nextIdx: number) => {
    const el = feedRef.current
    if (!el) return
    const clamped = Math.max(0, Math.min(nextIdx, feedVideos.length - 1))
    if (clamped === activeIndexRef.current) return
    el.scrollTo({
      top: clamped * el.clientHeight,
      behavior: "smooth",
    })
  }, [feedVideos.length])

  // Sync activeIndex as the user scrolls (touch swipe on mobile/tablet or trackpad/wheel on desktop)
  useEffect(() => {
    if (!isOpen) return
    const el = feedRef.current
    if (!el) return

    let rafId = 0
    const handleScroll = () => {
      if (isInitializingScrollRef.current) return
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        if (isInitializingScrollRef.current) return
        const h = el.clientHeight
        if (h <= 0) return
        const idx = Math.max(0, Math.min(Math.round(el.scrollTop / h), feedVideos.length - 1))
        if (idx !== activeIndexRef.current) {
          activeIndexRef.current = idx
          setActiveIndex(idx)
          const nextVideo = feedVideos[idx]
          if (nextVideo?.id) {
            onSelectVideo?.(nextVideo.id)
          }
        }
      })
    }

    el.addEventListener("scroll", handleScroll, { passive: true })
    return () => {
      el.removeEventListener("scroll", handleScroll)
      cancelAnimationFrame(rafId)
    }
  }, [isOpen, feedVideos, onSelectVideo])

  // Crisp desktop wheel navigation (1 gesture = 1 video slide, respecting expanded description scroll)
  useEffect(() => {
    if (!isOpen || feedVideos.length <= 1) return
    const el = feedRef.current
    if (!el) return

    const handleWheel = (e: WheelEvent) => {
      if (reportVideo) return
      const target = e.target as HTMLElement | null
      const descEl = target?.closest("[data-video-desc-scroll='true']") as HTMLElement | null
      if (descEl && descEl.scrollHeight > descEl.clientHeight) {
        return
      }

      if (Math.abs(e.deltaY) < 20) return
      e.preventDefault()

      const now = Date.now()
      if (now - lastWheelNavRef.current < 360) return
      lastWheelNavRef.current = now

      if (e.deltaY > 0) {
        scrollToIndex(activeIndexRef.current + 1)
      } else {
        scrollToIndex(activeIndexRef.current - 1)
      }
    }

    el.addEventListener("wheel", handleWheel, { passive: false })
    return () => el.removeEventListener("wheel", handleWheel)
  }, [isOpen, feedVideos.length, reportVideo, scrollToIndex])

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev)
  }, [])

  const registerTogglePlay = useCallback((fn: (() => void) | null) => {
    activeTogglePlayRef.current = fn
  }, [])

  // Keyboard shortcuts: Escape, Space, M, ArrowUp/ArrowDown, PageUp/PageDown
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (reportVideo) return
      if (e.key === "Escape") {
        onClose()
      } else if (e.key === " " || e.code === "Space") {
        e.preventDefault()
        activeTogglePlayRef.current?.()
      } else if (e.key === "m" || e.key === "M") {
        toggleMute()
      } else if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault()
        scrollToIndex(activeIndexRef.current + 1)
      } else if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault()
        scrollToIndex(activeIndexRef.current - 1)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, onClose, reportVideo, toggleMute, scrollToIndex])

  const canGoPrev = activeIndex > 0
  const canGoNext = activeIndex < feedVideos.length - 1

  if (!mounted) return null

  return createPortal(
    <>
      <AnimatePresence>
        {isOpen && feedVideos.length > 0 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-0 z-[9999] bg-black/95 select-none overflow-hidden flex items-center justify-center sm:p-3 lg:p-4"
            style={{ zIndex }}
            onClick={onClose}
          >
            {/* Stage wrapper: full-bleed on mobile (Reels-style), rounded full-stage on tablet/desktop */}
            <div
              className="relative w-full h-full sm:rounded-[20px] lg:rounded-[24px] overflow-hidden bg-black shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Vertical Scroll-Snap Feed */}
              <div
                ref={feedRef}
                className="w-full h-full overflow-y-auto snap-y snap-mandatory scrollbar-none overscroll-y-contain"
                style={{ scrollbarWidth: "none", msOverflowStyle: "none", WebkitOverflowScrolling: "touch" }}
              >
                {feedVideos.map((item, idx) => {
                  const isSlideLiked = likedIds ? likedIds.has(item.id) : (item.id === video?.id ? initialLiked : false)
                  return (
                    <VideoSlide
                      key={item.id}
                      video={item}
                      isActive={idx === activeIndex}
                      isNearActive={Math.abs(idx - activeIndex) <= 1}
                      isMuted={isMuted}
                      onToggleMute={toggleMute}
                      onClose={onClose}
                      initialLiked={isSlideLiked}
                      onLikeChanged={onLikeChanged}
                      onOpenReport={setReportVideo}
                      registerTogglePlay={registerTogglePlay}
                    />
                  )
                })}

                {isLoadingMore && (
                  <div className="w-full h-24 shrink-0 flex items-center justify-center bg-black text-white/70">
                    <div className="w-6 h-6 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                  </div>
                )}
              </div>

              {/* Desktop / Tablet Vertical Navigation Controls */}
              {feedVideos.length > 1 && (
                <div
                  className="hidden sm:flex flex-col items-center gap-2 absolute right-5 lg:right-8 top-1/2 -translate-y-1/2 z-40"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => scrollToIndex(activeIndex - 1)}
                    disabled={!canGoPrev}
                    aria-label="Vídeo anterior"
                    title="Vídeo anterior"
                    className={`w-11 h-11 rounded-full backdrop-blur-sm flex items-center justify-center text-white transition-all ${
                      canGoPrev
                        ? "bg-black/35 hover:bg-black/60 cursor-pointer"
                        : "bg-black/20 text-white/30 cursor-not-allowed"
                    }`}
                  >
                    <ChevronDownIcon size={20} className="rotate-180" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToIndex(activeIndex + 1)}
                    disabled={!canGoNext}
                    aria-label="Próximo vídeo"
                    title="Próximo vídeo"
                    className={`w-11 h-11 rounded-full backdrop-blur-sm flex items-center justify-center text-white transition-all ${
                      canGoNext
                        ? "bg-black/35 hover:bg-black/60 cursor-pointer"
                        : "bg-black/20 text-white/30 cursor-not-allowed"
                    }`}
                  >
                    <ChevronDownIcon size={20} />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {reportVideo && (
        <ReportModal
          isOpen={!!reportVideo}
          onClose={() => setReportVideo(null)}
          targetType="community_video"
          targetId={reportVideo.id}
          targetName={reportVideo.title || "Vídeo da comunidade"}
        />
      )}
    </>,
    document.body
  )
}
