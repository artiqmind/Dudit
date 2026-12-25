"use client"

import { useCallback, useRef, useEffect } from "react"

// ── Types ────────────────────────────────────────────────────────────────────

export interface UsePrefetchOptions {
    /** Function to call when prefetch is triggered */
    prefetchFn: () => void
    /** Whether prefetch is enabled. Default: true */
    enabled?: boolean
    /** Hover debounce delay in ms. Default: 150 */
    hoverDelay?: number
    /** Enable hover prefetch. Default: false (prevents excessive Server Action calls) */
    enableHover?: boolean
    /** Enable pointerdown prefetch. Default: true (0% wasted fetches, ~100ms head start on real clicks) */
    enablePointerDown?: boolean
    /** Enable touch prefetch. Default: true */
    enableTouch?: boolean
}

export interface PrefetchProps {
    onMouseEnter: () => void
    onMouseLeave: () => void
    onPointerDown: (e?: { button?: number }) => void
    onTouchStart: () => void
}

// ── Hook ─────────────────────────────────────────────────────────────────────

/**
 * Returns event handlers for triggering prefetch on hover (debounced) and touch.
 *
 * Usage:
 * ```tsx
 * const prefetch = usePrefetch({
 *   prefetchFn: () => cache.prefetchEntity(product.id),
 * })
 *
 * <div {...prefetch}>...</div>
 * // or
 * <div onMouseEnter={prefetch.onMouseEnter} onMouseLeave={prefetch.onMouseLeave} onTouchStart={prefetch.onTouchStart}>
 * ```
 */
export function usePrefetch(options: UsePrefetchOptions): PrefetchProps {
    const { prefetchFn, enabled = true, hoverDelay = 150, enableHover = false, enablePointerDown = true, enableTouch = true } = options
    const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const hasPrefetchedRef = useRef(false)

    // Reset prefetched flag when prefetchFn changes (entity ID changed)
    useEffect(() => {
        hasPrefetchedRef.current = false
    }, [prefetchFn])

    const doPrefetch = useCallback(() => {
        if (!enabled || hasPrefetchedRef.current) return
        hasPrefetchedRef.current = true
        prefetchFn()
    }, [enabled, prefetchFn])

    const onMouseEnter = useCallback(() => {
        if (!enabled || !enableHover || hasPrefetchedRef.current) return
        if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
        hoverTimerRef.current = setTimeout(doPrefetch, hoverDelay)
    }, [enabled, enableHover, doPrefetch, hoverDelay])

    const onMouseLeave = useCallback(() => {
        if (hoverTimerRef.current) {
            clearTimeout(hoverTimerRef.current)
            hoverTimerRef.current = null
        }
    }, [])

    const onPointerDown = useCallback((e?: { button?: number }) => {
        if (!enablePointerDown) return
        if (e?.button !== undefined && e.button !== 0) return
        doPrefetch()
    }, [enablePointerDown, doPrefetch])

    const onTouchStart = useCallback(() => {
        if (!enableTouch) return
        doPrefetch()
    }, [enableTouch, doPrefetch])

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current)
        }
    }, [])

    return { onMouseEnter, onMouseLeave, onPointerDown, onTouchStart }
}

/**
 * Factory that creates prefetch props for a specific entity ID.
 * Used to avoid creating N hook instances in a list - instead creates lightweight handlers.
 *
 * Usage:
 * ```tsx
 * const getPrefetchProps = createPrefetchPropsFactory(cache.prefetchEntity)
 * // In render:
 * <ProductGridCard {...getPrefetchProps(product.id)} />
 * ```
 */
export function createPrefetchPropsFactory(
    prefetchEntity: (id: string) => void,
    hoverDelay = 150,
    enableHover = false,
    enableTouch = true,
    enablePointerDown = true,
): (id: string) => PrefetchProps {
    const timers = new Map<string, ReturnType<typeof setTimeout>>()

    return (id: string): PrefetchProps => ({
        onMouseEnter: () => {
            if (!enableHover) return
            const existing = timers.get(id)
            if (existing) clearTimeout(existing)
            timers.set(
                id,
                setTimeout(() => {
                    timers.delete(id)
                    prefetchEntity(id)
                }, hoverDelay),
            )
        },
        onMouseLeave: () => {
            const timer = timers.get(id)
            if (timer) {
                clearTimeout(timer)
                timers.delete(id)
            }
        },
        onPointerDown: (e?: { button?: number }) => {
            if (!enablePointerDown) return
            if (e?.button !== undefined && e.button !== 0) return
            prefetchEntity(id)
        },
        onTouchStart: () => {
            if (!enableTouch) return
            prefetchEntity(id)
        },
    })
}
