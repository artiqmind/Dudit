"use client"

import { useEffect, useRef } from "react"

export type UseInfiniteScrollObserverOptions = {
  enabled?: boolean
  hasNextPage?: boolean
  isFetchingNextPage?: boolean
  fetchNextPage: () => void | Promise<unknown>
  /**
   * Preload earlier by increasing rootMargin (e.g. "320px").
   */
  rootMargin?: string
  threshold?: number
}

/**
 * Shared IntersectionObserver for infinite scroll.
 * Guards against double-fire by using an internal "in flight" ref and `isFetchingNextPage`.
 */
export function useInfiniteScrollObserver(
  targetRef: React.RefObject<Element | null>,
  options: UseInfiniteScrollObserverOptions,
) {
  const inFlightRef = useRef(false)
  const lastFetchEndedAtRef = useRef(0)
  const fetchNextPageRef = useRef(options.fetchNextPage)
  fetchNextPageRef.current = options.fetchNextPage

  const {
    enabled = true,
    hasNextPage = false,
    isFetchingNextPage = false,
    rootMargin = "320px",
    threshold = 0,
  } = options

  useEffect(() => {
    if (!enabled) return
    if (!hasNextPage) return
    const el = targetRef.current
    if (!el) return

    // Reset local gate when outer fetching state is idle.
    if (!isFetchingNextPage) inFlightRef.current = false

    const MIN_COOLDOWN_MS = 350

    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0]
        if (!first?.isIntersecting) return
        if (inFlightRef.current) return
        if (isFetchingNextPage) return
        if (Date.now() - lastFetchEndedAtRef.current < MIN_COOLDOWN_MS) return

        inFlightRef.current = true
        void Promise.resolve(fetchNextPageRef.current()).finally(() => {
          inFlightRef.current = false
          lastFetchEndedAtRef.current = Date.now()
        })
      },
      { rootMargin, threshold },
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [enabled, hasNextPage, isFetchingNextPage, rootMargin, threshold, targetRef])
}

