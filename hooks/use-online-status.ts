"use client"

import { useState, useEffect } from "react"

/**
 * Hook para detectar estado de conexão online/offline.
 * SSR-safe: assume online no servidor.
 */
export function useOnlineStatus(): boolean {
  // Always start `true` so SSR (including Node 21+, where `globalThis.navigator`
  // exists with `navigator.onLine === undefined`) matches initial client hydration
  // and never triggers React #418 on `<OfflineBanner />`.
  const [isOnline, setIsOnline] = useState(true)

  useEffect(() => {
    setIsOnline(
      typeof navigator !== "undefined" && typeof navigator.onLine === "boolean"
        ? navigator.onLine
        : true
    )

    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)

    return () => {
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [])

  return isOnline
}
