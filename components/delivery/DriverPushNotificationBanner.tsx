"use client"

import { useEffect, useState } from "react"
import { BellIcon, XIcon } from "@/lib/icons"
import { Button } from "@/components/reusable"
import { usePushNotificationStatus } from "@/components/notifications/PushNotificationManager"
import { isFirebaseClientConfigured } from "@/lib/notifications/firebase-config"
import { toast } from "@/hooks/use-notification"
import { DRIVER_AVAILABILITY_EVENT } from "./DriverLocationBeacon"

const DISMISS_KEY = "dudit_driver_push_banner_dismissed"

export function DriverPushNotificationBanner() {
  const { isSupported, permission, isEnabling, requestEnable } = usePushNotificationStatus()
  const [mounted, setMounted] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    setMounted(true)
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1") {
        setDismissed(true)
      }
    } catch { }

    const handleAvailabilityChange = (event: Event) => {
      const detail = (event as CustomEvent<{ status?: string }>).detail
      if (detail?.status === "available") {
        try {
          sessionStorage.removeItem(DISMISS_KEY)
        } catch { }
        setDismissed(false)
      }
    }

    window.addEventListener(DRIVER_AVAILABILITY_EVENT, handleAvailabilityChange)
    return () => window.removeEventListener(DRIVER_AVAILABILITY_EVENT, handleAvailabilityChange)
  }, [])

  if (!mounted || !isSupported || !isFirebaseClientConfigured()) return null
  if (permission !== "default" || dismissed) return null

  const handleEnable = async () => {
    const enabled = await requestEnable()
    if (enabled) {
      toast.success("Alertas de novas entregas ativados neste aparelho!")
    } else if (typeof Notification !== "undefined" && Notification.permission === "denied") {
      toast.info("Notificações bloqueadas no navegador. Você pode liberar nas configurações do site.")
    }
  }

  const handleDismiss = () => {
    setDismissed(true)
    try {
      sessionStorage.setItem(DISMISS_KEY, "1")
    } catch { }
  }

  return (
    <div className="bg-brand-green/10 dark:bg-brand-green/15 border-b border-brand-green/25 px-4 sm:px-6 lg:px-8 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-green/20 text-brand-green">
            <BellIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-brand-dark dark:text-dark-heading leading-tight">
              Ative alertas de novas entregas
            </p>
            <p className="text-xs text-brand-inactive-text dark:text-dark-body truncate">
              Receba notificações no aparelho assim que novas entregas ficarem disponíveis.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="default"
            onClick={handleEnable}
            disabled={isEnabling}
          >
            {isEnabling ? "Ativando..." : "Ativar"}
          </Button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dispensar aviso de notificações"
            className="p-1 rounded-md text-brand-inactive-text hover:text-brand-dark dark:text-dark-body dark:hover:text-dark-heading transition-colors"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
