"use client"

import { useEffect } from "react"

const ADSENSE_SRC =
    "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8357337871781593"

/**
 * Loads Google AdSense after the first user interaction (or a deferred idle
 * fallback) so ad scripts never block initial hydration, LCP, or TBT.
 */
export function DeferredAdSenseScript() {
    useEffect(() => {
        if (typeof window === "undefined") return
        if (
            document.getElementById("google-adsense") ||
            document.getElementById("google-adsense-script")
        ) {
            return
        }

        let loaded = false
        let fallbackTimer: ReturnType<typeof setTimeout> | null = null
        let idleId: number | null = null

        const cleanup = () => {
            window.removeEventListener("pointerdown", onInteract)
            window.removeEventListener("keydown", onInteract)
            window.removeEventListener("scroll", onInteract)
            window.removeEventListener("touchstart", onInteract)
            if (fallbackTimer !== null) clearTimeout(fallbackTimer)
            if (idleId !== null && "cancelIdleCallback" in window) {
                ;(window as any).cancelIdleCallback(idleId)
            }
        }

        const inject = () => {
            if (loaded) return
            loaded = true
            cleanup()

            if (
                document.getElementById("google-adsense") ||
                document.getElementById("google-adsense-script")
            ) {
                return
            }

            const script = document.createElement("script")
            script.id = "google-adsense"
            script.src = ADSENSE_SRC
            script.async = true
            script.crossOrigin = "anonymous"
            document.head.appendChild(script)
        }

        const onInteract = () => {
            if ("requestIdleCallback" in window) {
                idleId = (window as any).requestIdleCallback(inject, { timeout: 1000 })
            } else {
                inject()
            }
        }

        window.addEventListener("pointerdown", onInteract, { passive: true, once: true })
        window.addEventListener("keydown", onInteract, { passive: true, once: true })
        window.addEventListener("scroll", onInteract, { passive: true, once: true })
        window.addEventListener("touchstart", onInteract, { passive: true, once: true })

        fallbackTimer = setTimeout(() => {
            if ("requestIdleCallback" in window) {
                idleId = (window as any).requestIdleCallback(inject, { timeout: 2000 })
            } else {
                inject()
            }
        }, 6000)

        return cleanup
    }, [])

    return null
}
