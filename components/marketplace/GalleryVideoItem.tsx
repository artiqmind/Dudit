"use client"

import { PlayIcon, VideoIcon } from "@/lib/icons"

export interface GalleryVideoData {
    src: string
    poster?: string
    provider?: string
    providerId?: string
}

export function resolveGalleryVideoPoster(item: GalleryVideoData): string | undefined {
    if (item.poster && item.poster.trim()) return item.poster
    if (item.provider === "youtube" && item.providerId) {
        return `https://img.youtube.com/vi/${item.providerId}/hqdefault.jpg`
    }
    return undefined
}

interface GalleryVideoItemProps {
    item: GalleryVideoData
    alt: string
    layout: "inline-desktop" | "inline-mobile" | "lightbox-desktop" | "lightbox-mobile"
    isPlaying?: boolean
    onActivate?: () => void
}

export function GalleryVideoItem({
    item,
    alt,
    layout,
    isPlaying = false,
    onActivate,
}: GalleryVideoItemProps) {
    const posterUrl = resolveGalleryVideoPoster(item)
    const isMobileFacade =
        layout === "inline-mobile" || (layout === "lightbox-mobile" && !isPlaying)

    if (isMobileFacade) {
        const containerClass =
            layout === "lightbox-mobile"
                ? "relative w-full max-w-[min(96vw,1100px)] aspect-video max-h-[65vh] bg-neutral-950 rounded-xl overflow-hidden flex items-center justify-center select-none cursor-pointer"
                : "relative w-full h-full bg-neutral-950 flex items-center justify-center overflow-hidden select-none cursor-pointer"

        return (
            <div
                className={containerClass}
                onClick={onActivate}
                role="button"
                tabIndex={0}
                aria-label={`Reproduzir vídeo: ${alt}`}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        onActivate?.()
                    }
                }}
            >
                {posterUrl ? (
                    <img
                        src={posterUrl}
                        alt={alt}
                        draggable={false}
                        className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />
                ) : item.provider === "upload" ? (
                    <video
                        src={item.src}
                        preload="metadata"
                        muted
                        playsInline
                        className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                    />
                ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-neutral-900 via-neutral-800 to-neutral-950 pointer-events-none" />
                )}

                <div className="absolute inset-0 bg-black/25 pointer-events-none" />

                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 bg-black/60 backdrop-blur-xs text-white text-[11px] font-medium px-2.5 py-1 rounded-full pointer-events-none">
                    <VideoIcon size={13} />
                    <span>Vídeo</span>
                </div>

                <div className="relative z-10 w-16 h-16 rounded-full bg-black/65 backdrop-blur-xs border border-white/25 flex items-center justify-center text-white shadow-lg transition-transform active:scale-95 pointer-events-none">
                    <PlayIcon size={28} className="ml-0.5 fill-white text-white" />
                </div>
            </div>
        )
    }

    const mediaClass =
        layout === "lightbox-mobile"
            ? "w-full max-w-[min(96vw,1100px)] aspect-video max-h-[65vh] border-0 rounded-lg bg-black"
            : layout === "lightbox-desktop"
                ? "w-full h-full min-h-[50vh] max-h-[85vh] aspect-video border-0"
                : "absolute inset-0 w-full h-full border-0"

    const shouldAutoplay = layout === "lightbox-mobile" && isPlaying

    if (item.provider === "youtube" && item.providerId) {
        const params = new URLSearchParams({
            playsinline: "1",
            rel: "0",
            modestbranding: "1",
        })
        if (shouldAutoplay) params.set("autoplay", "1")
        return (
            <iframe
                src={`https://www.youtube.com/embed/${item.providerId}?${params.toString()}`}
                title={alt}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className={mediaClass}
            />
        )
    }

    if (item.provider === "vimeo" && item.providerId) {
        const params = new URLSearchParams({ playsinline: "1" })
        if (shouldAutoplay) params.set("autoplay", "1")
        return (
            <iframe
                src={`https://player.vimeo.com/video/${item.providerId}?${params.toString()}`}
                title={alt}
                loading="lazy"
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
                className={mediaClass}
            />
        )
    }

    return (
        <video
            src={item.src}
            poster={posterUrl}
            controls
            autoPlay={shouldAutoplay}
            preload="metadata"
            playsInline
            className={mediaClass}
        />
    )
}
