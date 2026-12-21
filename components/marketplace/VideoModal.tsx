"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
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

interface VideoData {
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
  isOpen: boolean
  onClose: () => void
  initialLiked?: boolean
  onLikeChanged?: (videoId: string, liked: boolean, likesCount: number) => void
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
      src: `https://www.youtube.com/embed/${ytId}?enablejsapi=1&playsinline=1&rel=0&modestbranding=1`,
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

export function VideoModal({ video, isOpen, onClose, initialLiked = false, onLikeChanged }: VideoModalProps) {
  const { user } = useSupabase()
  const { success: notifySuccess, error: notifyError } = useNotification()
  const [mounted, setMounted] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const progressBarRef = useRef<HTMLDivElement>(null)
  const [linkedItem, setLinkedItem] = useState<LinkedItemData | null>(null)
  const [linkedItemLoading, setLinkedItemLoading] = useState(false)
  const [descriptionExpanded, setDescriptionExpanded] = useState(false)
  const [showReportModal, setShowReportModal] = useState(false)
  const [liked, setLiked] = useState(initialLiked)
  const [likesCount, setLikesCount] = useState(Number(video?.likes_count ?? 0))
  const [likePending, setLikePending] = useState(false)

  // Custom player state
  const [isPlaying, setIsPlaying] = useState(true)
  const [isMuted, setIsMuted] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(Number(video?.duration || 0))

  const embedInfo = useMemo(
    () => parseEmbedInfo(video?.video_url, video?.video_type, video?.video_provider_id),
    [video?.video_url, video?.video_type, video?.video_provider_id],
  )
  const isEmbed = !!embedInfo

  // z-index dinâmico: este modal abre acima de tudo que já estava aberto.
  const zIndex = useModalLayer(isOpen)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!isOpen) {
      setShowReportModal(false)
      setCurrentTime(0)
    }
  }, [isOpen, video?.id])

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

      // Vimeo Player API (postMessage)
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
      // Registra o listener para receber infoDelivery (estado, tempo, duração, mudo)
      iframe.contentWindow.postMessage(
        JSON.stringify({ event: "listening", id: "dudit-video-player", channel: "widget" }),
        "https://www.youtube.com",
      )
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
  }, [embedInfo])

  useEffect(() => {
    if (!isOpen || !embedInfo) return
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
            // 1 = playing, 3 = buffering; 0 = ended, 2 = paused, 5 = cued
            setIsPlaying(info.playerState === 1 || info.playerState === 3)
          }
          if (typeof info.currentTime === "number") setCurrentTime(info.currentTime)
          if (typeof info.duration === "number" && info.duration > 0) setDuration(info.duration)
          if (typeof info.muted === "boolean") setIsMuted(info.muted)
        }
        return
      }

      // Vimeo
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
        case "volumechange":
          if (data.data && typeof data.data.volume === "number") setIsMuted(data.data.volume <= 0)
          break
      }
    }
    window.addEventListener("message", handleMessage)
    return () => window.removeEventListener("message", handleMessage)
  }, [isOpen, embedInfo])

  const togglePlay = useCallback(() => {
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
  }, [isEmbed, isPlaying, sendEmbedCommand])

  const toggleMute = useCallback(() => {
    if (isEmbed) {
      const next = !isMuted
      setIsMuted(next)
      sendEmbedCommand(next ? "mute" : "unmute")
      return
    }
    const el = videoRef.current
    if (!el) return
    const next = !el.muted
    el.muted = next
    setIsMuted(next)
  }, [isEmbed, isMuted, sendEmbedCommand])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showReportModal) return
      if (e.key === "Escape") {
        onClose()
      } else if (e.key === " " || e.code === "Space") {
        e.preventDefault()
        togglePlay()
      } else if (e.key === "m" || e.key === "M") {
        toggleMute()
      }
    }
    if (isOpen) {
      window.addEventListener("keydown", handleKeyDown)
    }
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, onClose, showReportModal, togglePlay, toggleMute])

  useEffect(() => {
    if (!isOpen) return
    setCurrentTime(0)
    setDuration(Number(video?.duration || 0))

    if (isEmbed) {
      videoRef.current?.pause()
      setIsPlaying(true)
      return
    }

    if (videoRef.current) {
      videoRef.current.muted = isMuted
      videoRef.current.load()
      videoRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false))
    }
  }, [isOpen, video?.video_url, video?.duration, isEmbed])

  useEffect(() => {
    if (!isOpen || !video?.id) return
    recordUserInterest({
      action: "view",
      entityType: "video",
      entityId: video.id,
      partnerId: video.partner_id || null,
      storeId: (video as any).store_id || video.partner?.id || null,
      query: video.title || null,
    })
  }, [isOpen, video?.id, video?.partner_id, video?.title])

  useEffect(() => {
    setLiked(initialLiked)
    setLikesCount(Number(video?.likes_count ?? 0))
  }, [video?.id, initialLiked, video?.likes_count])

  useEffect(() => {
    setDescriptionExpanded(false)
    if (!video?.linked_item_type || !video?.linked_item_id) {
      setLinkedItem(null)
      setLinkedItemLoading(false)
      return
    }
    // Reuse pre-enriched linked_item from SSR/cache without extra network call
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
    setLinkedItemLoading(true)
    getLinkedItemData(video.linked_item_type, video.linked_item_id)
      .then(setLinkedItem)
      .catch((err) => {
        console.error("[VideoModal] Failed to fetch linked item:", err)
        setLinkedItem(null)
      })
      .finally(() => setLinkedItemLoading(false))
  }, [video?.id, video?.linked_item_type, video?.linked_item_id, video?.linked_item])

  const handleToggleLike = useCallback(async () => {
    if (!video?.id || likePending) return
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
  }, [video?.id, likePending, user?.id, liked, likesCount, onLikeChanged, notifyError])

  const handleShare = useCallback(async () => {
    if (!video?.id || typeof window === "undefined") return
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
  }, [video?.id, video?.title, linkedItem?.name, notifySuccess, notifyError])

  const handleLinkedClick = useCallback(() => {
    if (video) {
      recordVideoClick(video.id).catch(() => {})
      recordUserInterest({
        action: "video_click",
        entityType: video.linked_item_type === "service" ? "servico" : "produto",
        entityId: video.linked_item_id || video.id,
        partnerId: video.partner_id || null,
        storeId: (video as any).store_id || video.partner?.id || null,
        query: linkedItem?.name || video.title || null,
      })
    }
  }, [video, linkedItem?.name])

  const handleSeek = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const bar = progressBarRef.current
    if (!bar) return

    if (isEmbed) {
      const total = duration || Number(video?.duration || 0)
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
  }, [duration, isEmbed, sendEmbedCommand, video?.duration])

  const handleOpenReport = useCallback(() => {
    if (isEmbed) {
      sendEmbedCommand("pause")
    } else {
      videoRef.current?.pause()
    }
    setIsPlaying(false)
    setShowReportModal(true)
  }, [isEmbed, sendEmbedCommand])

  const description = video?.description || ""
  const shouldTruncate = description.length > MAX_DESC_LENGTH
  const storeName = video?.partner?.name || video?.partner?.store_name || "Loja Parceira"
  const storeLogo = video?.partner?.store_image_url ? getR2ImageUrl(video.partner.store_image_url, "thumb") : null
  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0

  if (!mounted) return null

  return createPortal(
    <>
      <AnimatePresence>
        {isOpen && video && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-0 z-[9999] bg-black/95 select-none overflow-hidden flex items-center justify-center sm:p-3 lg:p-4"
            style={{ zIndex }}
            onClick={onClose}
          >
            {/* Stage: full-bleed 9:16 on mobile (Instagram-style), full-width TikTok-style on tablet/desktop */}
            <div
              className="relative w-full h-full sm:rounded-[20px] lg:rounded-[24px] overflow-hidden bg-black shadow-2xl flex items-center justify-center"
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

              {/* Video Element (Custom Controls) */}
              {embedInfo ? (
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
                <video
                  ref={videoRef}
                  autoPlay
                  loop
                  playsInline
                  preload="metadata"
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
              )}

              {/* Center Play Indicator when paused */}
              {!isPlaying && (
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
                  onClick={toggleMute}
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
                  <DropdownItem onClick={handleOpenReport} className="text-red-500 hover:text-red-600 dark:text-red-400">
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
                  {video?.partner?.id ? (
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
                        {video?.partner?.city && (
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
                  <div className="mb-2.5 text-xs sm:text-sm text-white/95 drop-shadow-md max-h-24 overflow-y-auto">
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
          </motion.div>
        )}
      </AnimatePresence>
      {video && (
        <ReportModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          targetType="community_video"
          targetId={video.id}
          targetName={video.title || "Vídeo da comunidade"}
        />
      )}
    </>,
    document.body
  )
}
