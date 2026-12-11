"use client"

import React, { useEffect, useRef, useState, useCallback } from "react"
import { createPortal } from "react-dom"
import { motion, AnimatePresence } from "framer-motion"
import { XIcon, ChevronLeftIcon, ChevronRightIcon, VideoIcon } from "@/lib/icons"
import { useModalLayer, useBodyScrollLock } from "@/lib/modal-stack"

export interface MediaLightboxItem {
    type: "image" | "video"
    src: string
    alt?: string
    poster?: string
}

interface MediaLightboxProps {
    items: MediaLightboxItem[]
    activeIndex: number
    isOpen: boolean
    onClose: () => void
    onChangeIndex: (index: number) => void
}

const slideVariants = {
    enter: (direction: number) => ({
        x: direction > 0 ? 40 : direction < 0 ? -40 : 0,
        opacity: 0,
    }),
    center: {
        x: 0,
        opacity: 1,
    },
    exit: (direction: number) => ({
        x: direction > 0 ? -40 : direction < 0 ? 40 : 0,
        opacity: 0,
    }),
}

export function MediaLightbox({
    items,
    activeIndex,
    isOpen,
    onClose,
    onChangeIndex,
}: MediaLightboxProps) {
    const [isMounted, setIsMounted] = useState(false)
    const [slideDirection, setSlideDirection] = useState(0)
    const touchStartX = useRef(0)
    const zIndex = useModalLayer(isOpen)
    useBodyScrollLock(isOpen)

    useEffect(() => {
        setIsMounted(true)
    }, [])

    const safeIndex = items.length > 0 ? Math.max(0, Math.min(activeIndex, items.length - 1)) : 0

    const navigate = useCallback(
        (dir: 1 | -1) => {
            if (items.length <= 1) return
            setSlideDirection(dir)
            onChangeIndex((safeIndex + dir + items.length) % items.length)
        },
        [items.length, safeIndex, onChangeIndex]
    )

    useEffect(() => {
        if (!isOpen) return
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose()
            else if (e.key === "ArrowLeft") navigate(-1)
            else if (e.key === "ArrowRight") navigate(1)
        }
        window.addEventListener("keydown", handleKeyDown)
        return () => window.removeEventListener("keydown", handleKeyDown)
    }, [isOpen, onClose, navigate])

    if (!isMounted || items.length === 0) return null

    const activeItem = items[safeIndex]

    const renderMedia = (item: MediaLightboxItem, imgClassName: string) => {
        if (item.type === "video") {
            return (
                <motion.div
                    key={`${item.src}-${safeIndex}`}
                    custom={slideDirection}
                    variants={slideVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="flex items-center justify-center w-full max-w-4xl max-h-[85vh]"
                >
                    <video
                        src={item.src}
                        poster={item.poster}
                        controls
                        autoPlay
                        playsInline
                        className="max-w-full max-h-[85vh] rounded-lg bg-black shadow-2xl"
                    />
                </motion.div>
            )
        }

        return (
            <motion.img
                key={`${item.src}-${safeIndex}`}
                src={item.src}
                alt={item.alt || `Mídia ${safeIndex + 1}`}
                custom={slideDirection}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.2, ease: "easeOut" }}
                className={imgClassName}
            />
        )
    }

    return createPortal(
        <AnimatePresence>
            {isOpen && activeItem && (
                <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    className="fixed inset-0 z-[9999] flex flex-col bg-black lg:bg-black/90 lg:backdrop-blur-sm"
                    style={{ zIndex }}
                    onClick={onClose}
                >
                    {/* Mobile / Tablet top bar (hidden on lg) */}
                    <div
                        className="flex lg:hidden items-center justify-between px-6 pt-12 pb-4 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Fechar visualização"
                            className="w-10 h-10 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center text-white transition-colors"
                        >
                            <XIcon size={20} />
                        </button>
                        <span className="text-white text-sm font-semibold">
                            {safeIndex + 1}/{items.length}
                        </span>
                        <div className="w-10 h-10" />
                    </div>

                    {/* Desktop layout */}
                    <div
                        className="hidden lg:flex flex-1 min-h-0 relative"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Close button */}
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Fechar visualização"
                            className="absolute top-6 right-6 z-10 w-11 h-11 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center text-white transition-colors"
                        >
                            <XIcon size={22} />
                        </button>

                        {/* Thumbnails column */}
                        {items.length > 1 && (
                            <div className="flex flex-col gap-2 w-[120px] shrink-0 overflow-y-auto px-5 py-6">
                                {items.map((item, i) => (
                                    <button
                                        key={`${item.src}-${i}`}
                                        type="button"
                                        onClick={() => {
                                            setSlideDirection(i > safeIndex ? 1 : -1)
                                            onChangeIndex(i)
                                        }}
                                        className={`relative w-full aspect-square rounded-md border-2 cursor-pointer overflow-hidden shrink-0 transition-all bg-black/40 ${
                                            safeIndex === i
                                                ? "border-white"
                                                : "border-white/20 hover:border-white/50"
                                        }`}
                                    >
                                        {item.type === "video" ? (
                                            item.poster ? (
                                                <img
                                                    src={item.poster}
                                                    className="w-full h-full object-cover"
                                                    alt={item.alt || `Vídeo ${i + 1}`}
                                                />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center bg-zinc-900 text-white">
                                                    <VideoIcon size={24} />
                                                </div>
                                            )
                                        ) : (
                                            <img
                                                src={item.src}
                                                className="w-full h-full object-cover"
                                                alt={item.alt || `Imagem ${i + 1}`}
                                            />
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Main media */}
                        <div className="relative flex-1 flex items-center justify-center min-w-0 p-8">
                            <AnimatePresence mode="wait" custom={slideDirection}>
                                {renderMedia(activeItem, "max-w-full max-h-full object-contain select-none")}
                            </AnimatePresence>

                            {items.length > 1 && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => navigate(-1)}
                                        aria-label="Anterior"
                                        className="w-11 h-11 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center text-white transition-colors absolute left-6 top-1/2 -translate-y-1/2"
                                    >
                                        <ChevronLeftIcon size={22} />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => navigate(1)}
                                        aria-label="Próxima"
                                        className="w-11 h-11 bg-white/15 hover:bg-white/25 rounded-full flex items-center justify-center text-white transition-colors absolute right-6 top-1/2 -translate-y-1/2"
                                    >
                                        <ChevronRightIcon size={22} />
                                    </button>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Mobile media area */}
                    <div
                        className="flex lg:hidden flex-1 min-h-0 relative items-center justify-center"
                        onClick={(e) => e.stopPropagation()}
                        onTouchStart={(e) => {
                            touchStartX.current = e.touches[0].clientX
                        }}
                        onTouchEnd={(e) => {
                            const diff = e.changedTouches[0].clientX - touchStartX.current
                            if (Math.abs(diff) > 50) {
                                navigate(diff > 0 ? -1 : 1)
                            }
                        }}
                    >
                        <AnimatePresence mode="wait" custom={slideDirection}>
                            {renderMedia(activeItem, "max-w-full max-h-full object-contain px-4 select-none")}
                        </AnimatePresence>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>,
        document.body
    )
}
