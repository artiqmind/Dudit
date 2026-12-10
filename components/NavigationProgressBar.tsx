"use client"

import { Suspense, useEffect, useRef, useState } from "react"
import { usePathname, useSearchParams } from "next/navigation"

function NavigationProgressInner() {
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const [progress, setProgress] = useState(0)
    const [visible, setVisible] = useState(false)

    const trickleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const isNavigatingRef = useRef(false)

    const clearTimers = () => {
        if (trickleTimerRef.current) {
            clearInterval(trickleTimerRef.current)
            trickleTimerRef.current = null
        }
        if (hideTimerRef.current) {
            clearTimeout(hideTimerRef.current)
            hideTimerRef.current = null
        }
        if (safetyTimerRef.current) {
            clearTimeout(safetyTimerRef.current)
            safetyTimerRef.current = null
        }
    }

    const startProgress = () => {
        clearTimers()
        isNavigatingRef.current = true
        setVisible(true)
        setProgress(18)

        trickleTimerRef.current = setInterval(() => {
            setProgress((prev) => {
                if (prev >= 88) return prev
                const step = prev < 50 ? 10 : prev < 75 ? 4 : 1.5
                return Math.min(88, prev + step)
            })
        }, 180)

        // Safety fallback in case navigation is aborted or stays on the same route
        safetyTimerRef.current = setTimeout(() => {
            finishProgress()
        }, 15_000)
    }

    const finishProgress = () => {
        if (!isNavigatingRef.current) return
        clearTimers()
        isNavigatingRef.current = false
        setProgress(100)
        hideTimerRef.current = setTimeout(() => {
            setVisible(false)
            setProgress(0)
        }, 220)
    }

    // Complete bar whenever route or search params change
    const routeSignature = `${pathname}?${searchParams?.toString() || ""}`
    const prevRouteRef = useRef(routeSignature)
    useEffect(() => {
        if (prevRouteRef.current !== routeSignature) {
            prevRouteRef.current = routeSignature
            finishProgress()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [routeSignature])

    // Detect clicks on internal <a> links and programmatic explore search starts
    useEffect(() => {
        const handleClick = (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0) return
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

            const target = event.target as HTMLElement | null
            const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null
            if (!anchor) return
            if (anchor.target && anchor.target !== "_self") return
            if (anchor.hasAttribute("download")) return

            const rawHref = anchor.getAttribute("href") || ""
            if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("javascript:")) {
                return
            }

            try {
                const nextUrl = new URL(anchor.href, window.location.href)
                if (nextUrl.origin !== window.location.origin) return
                const currentSig = `${window.location.pathname}${window.location.search}`
                const nextSig = `${nextUrl.pathname}${nextUrl.search}`
                if (currentSig === nextSig) return
                startProgress()
            } catch {
                // Ignore invalid URLs
            }
        }

        const handleSearchStart = () => startProgress()

        document.addEventListener("click", handleClick, true)
        window.addEventListener("dudit:explore-search-start", handleSearchStart)
        return () => {
            document.removeEventListener("click", handleClick, true)
            window.removeEventListener("dudit:explore-search-start", handleSearchStart)
            clearTimers()
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    if (!visible) return null

    return (
        <div
            aria-hidden="true"
            className="fixed top-0 left-0 right-0 z-[9999] h-[3px] pointer-events-none"
        >
            <div
                className="h-full bg-brand-green shadow-[0_0_8px_rgba(0,196,140,0.6)] transition-[width,opacity] duration-200 ease-out"
                style={{
                    width: `${progress}%`,
                    opacity: progress === 100 ? 0 : 1,
                }}
            />
        </div>
    )
}

export function NavigationProgressBar() {
    return (
        <Suspense fallback={null}>
            <NavigationProgressInner />
        </Suspense>
    )
}
