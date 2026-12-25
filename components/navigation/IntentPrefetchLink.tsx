"use client"

import Link, { type LinkProps } from "next/link"
import { useRouter } from "next/navigation"
import type { AnchorHTMLAttributes, MouseEvent, PointerEvent, ReactNode, TouchEvent } from "react"
import { useCallback, useEffect, useRef } from "react"

type IntentPrefetchLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps | "href"> &
  Omit<LinkProps, "href"> & {
    href: string
    children: ReactNode
    onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
    onMouseEnter?: (event: MouseEvent<HTMLAnchorElement>) => void
    onMouseLeave?: (event: MouseEvent<HTMLAnchorElement>) => void
    onPointerDown?: (event: PointerEvent<HTMLAnchorElement>) => void
    onTouchStart?: (event: TouchEvent<HTMLAnchorElement>) => void
    onIntentPrefetch?: () => void
  }

/** Prefetches route bundle on hover and data payload on pointerdown/touchstart (0% wasted hover fetches). */
export function IntentPrefetchLink({
  children,
  href,
  onMouseEnter,
  onMouseLeave,
  onPointerDown,
  onTouchStart,
  onIntentPrefetch,
  ...props
}: IntentPrefetchLinkProps) {
  const router = useRouter()
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prefetchedRef = useRef(false)

  const prefetchRoute = useCallback(() => {
    if (!prefetchedRef.current) {
      prefetchedRef.current = true
      void router.prefetch(href)
    }
  }, [href, router])

  const prefetchWithData = useCallback(() => {
    prefetchRoute()
    onIntentPrefetch?.()
  }, [prefetchRoute, onIntentPrefetch])

  useEffect(() => {
    prefetchedRef.current = false
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [href])

  const handleMouseEnter = (event: MouseEvent<HTMLAnchorElement>) => {
    onMouseEnter?.(event)
    if (event.defaultPrevented) return
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(prefetchRoute, 180)
  }

  const handleMouseLeave = (event: MouseEvent<HTMLAnchorElement>) => {
    onMouseLeave?.(event)
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const handlePointerDown = (event: PointerEvent<HTMLAnchorElement>) => {
    onPointerDown?.(event)
    if (!event.defaultPrevented && event.button === 0) {
      prefetchWithData()
    }
  }

  const handleTouchStart = (event: TouchEvent<HTMLAnchorElement>) => {
    onTouchStart?.(event)
    if (!event.defaultPrevented) prefetchWithData()
  }

  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onPointerDown={handlePointerDown}
      onTouchStart={handleTouchStart}
    >
      {children}
    </Link>
  )
}
