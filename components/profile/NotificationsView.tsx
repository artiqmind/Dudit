"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { motion } from "framer-motion"
import { ChevronLeftIcon } from "@/lib/icons"
import { Button, InfoCard, SkeletonLoader, FormSection, Checkbox } from "@/components/reusable"
import { getNotificationPreferencesAction, updateNotificationPreferencesAction, checkUserSellerStatusAction } from "@/app/actions/notification-preferences"
import { fade, View } from "./profile-shared"
import {
  NOTIFICATION_CATEGORIES,
  SELLER_ONLY_NOTIFICATION_TYPES,
  getPreferenceStorageKey,
  type NotificationCategory,
  type NotificationCategoryAudience,
  type NotificationPreference,
  type NotificationPreferenceInput,
} from "@/lib/notifications/preferences-types"
import type { NotificationType } from "@/lib/notifications/types"
import { useNotification } from "@/hooks/use-notification"

interface NotificationsViewProps {
  navigate: (view: View) => void
}

function getEffectivePref(
  preferences: NotificationPreference[],
  type: NotificationType,
  audience: NotificationCategoryAudience,
): { push_enabled: boolean; whatsapp_enabled: boolean } {
  const primaryKey = getPreferenceStorageKey(type, audience)
  const record =
    preferences.find((p) => p.type === primaryKey) ??
    (audience === "seller" && SELLER_ONLY_NOTIFICATION_TYPES.has(type)
      ? preferences.find((p) => p.type === type)
      : undefined)

  if (!record) {
    return { push_enabled: true, whatsapp_enabled: true }
  }

  // Registros legados com `enabled: false` bloqueavam todos os canais externos.
  if (record.enabled === false) {
    return { push_enabled: false, whatsapp_enabled: false }
  }

  return {
    push_enabled: record.push_enabled !== false,
    whatsapp_enabled: record.whatsapp_enabled !== false,
  }
}

export function NotificationsView({ navigate }: NotificationsViewProps) {
  const [preferences, setPreferences] = useState<NotificationPreference[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [isSeller, setIsSeller] = useState(false)
  const [isDriver, setIsDriver] = useState(false)
  const { success: notifySuccess, error: notifyError } = useNotification()

  const fetchPreferences = useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [prefRes, rolesRes] = await Promise.all([
        getNotificationPreferencesAction(),
        checkUserSellerStatusAction(),
      ])
      if (prefRes.success && prefRes.data) {
        setPreferences(prefRes.data)
      } else {
        setError("error" in prefRes ? prefRes.error || "Erro ao carregar preferências" : "Erro ao carregar preferências")
      }
      setIsSeller(Boolean(rolesRes.isSeller))
      setIsDriver(Boolean(rolesRes.isDriver))
    } catch {
      setError("Erro interno ao buscar preferências.")
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPreferences()
  }, [fetchPreferences])

  const visibleCategories = useMemo(
    () =>
      Object.values(NOTIFICATION_CATEGORIES).filter((category) => {
        if (category.audience === "seller") return isSeller
        if (category.audience === "driver") return isDriver
        return true
      }),
    [isSeller, isDriver],
  )

  const toggleCategoryChannel = useCallback(
    (category: NotificationCategory, field: "push_enabled" | "whatsapp_enabled") => {
      setPreferences((prev) => {
        const allOn = category.types.every(
          (type) => getEffectivePref(prev, type, category.audience)[field],
        )
        const newValue = !allOn
        const next = [...prev]

        for (const type of category.types) {
          const storageKey = getPreferenceStorageKey(type, category.audience)
          const current = getEffectivePref(prev, type, category.audience)
          const updated = {
            enabled: true,
            push_enabled: field === "push_enabled" ? newValue : current.push_enabled,
            whatsapp_enabled: field === "whatsapp_enabled" ? newValue : current.whatsapp_enabled,
          }

          const idx = next.findIndex((p) => p.type === storageKey)
          if (idx >= 0) {
            next[idx] = { ...next[idx], ...updated }
          } else {
            next.push({
              id: "",
              user_id: "",
              type: storageKey,
              created_at: "",
              updated_at: "",
              ...updated,
            })
          }
        }

        return next
      })
    },
    [],
  )

  const handleSave = useCallback(async () => {
    setSaving(true)
    try {
      const inputs: NotificationPreferenceInput[] = visibleCategories.flatMap((category) =>
        category.types.map((type) => {
          const effective = getEffectivePref(preferences, type, category.audience)
          return {
            type: getPreferenceStorageKey(type, category.audience),
            enabled: true,
            push_enabled: effective.push_enabled,
            whatsapp_enabled: effective.whatsapp_enabled,
          }
        }),
      )

      const res = await updateNotificationPreferencesAction(inputs)
      if (res.success) {
        notifySuccess("Preferências salvas", "Suas preferências de notificação foram atualizadas.")
      } else {
        notifyError("Erro ao salvar", "error" in res ? res.error || "Ocorreu um erro." : "Ocorreu um erro.")
      }
    } catch {
      notifyError("Erro inesperado", "Não foi possível salvar as preferências.")
    } finally {
      setSaving(false)
    }
  }, [preferences, visibleCategories, notifySuccess, notifyError])

  return (
    <motion.div key="notifications-view" {...fade} className="w-full pb-24 lg:pb-0">
      {/* Header (desktop) */}
      <div className="hidden lg:flex mb-8 items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button
            variant="filled"
            onClick={() => navigate("main")}
            className="w-10 h-10 p-0 flex items-center justify-center shrink-0"
          >
            <ChevronLeftIcon className="w-5 h-5 text-brand-inactive-text dark:text-dark-body" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-brand-dark dark:text-dark-heading flex items-center gap-2">
              Notificações
            </h1>
            <p className="text-md text-brand-inactive-text dark:text-dark-body mt-1">
              As notificações no aplicativo ficam sempre salvas como histórico. Escolha o que deseja receber por Push ou WhatsApp.
            </p>
          </div>
        </div>

        {!isLoading && !error && (
          <Button
            onClick={handleSave}
            isLoading={saving}
            variant="default"
          >
            {saving ? "Salvando..." : "Salvar preferências"}
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="p-6 bg-white dark:bg-dark-surface border border-brand-border dark:border-dark-border rounded-xl space-y-4">
              <SkeletonLoader height={20} width="40%" className="rounded" />
              <SkeletonLoader height={16} width="60%" className="rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <InfoCard message={error} color="red" />
      ) : (
        <div className="space-y-8">
          <p className="lg:hidden text-sm text-brand-inactive-text dark:text-dark-body">
            As notificações no aplicativo ficam sempre salvas como histórico. Escolha o que deseja receber por Push ou WhatsApp.
          </p>

          {visibleCategories.map((category, idx) => {
            const pushOn = category.types.every(
              (type) => getEffectivePref(preferences, type, category.audience).push_enabled,
            )
            const whatsappOn = category.types.every(
              (type) => getEffectivePref(preferences, type, category.audience).whatsapp_enabled,
            )

            return (
              <FormSection
                key={category.key}
                title={category.label}
                description={category.description}
                hasSeparator={idx > 0}
              >
                <div className="flex items-center mt-6 gap-4">
                  {category.channels.includes("push") && (
                    <Checkbox
                      checked={pushOn}
                      onChange={() => toggleCategoryChannel(category, "push_enabled")}
                      label="Push"
                    />
                  )}
                  {category.channels.includes("whatsapp") && (
                    <Checkbox
                      checked={whatsappOn}
                      onChange={() => toggleCategoryChannel(category, "whatsapp_enabled")}
                      label="WhatsApp"
                    />
                  )}
                </div>
              </FormSection>
            )
          })}
        </div>
      )}

      {/* Tablet/Mobile Bottom Menu */}
      {!isLoading && !error && (
        <div className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white dark:bg-dark-surface border-t border-brand-border dark:border-dark-border px-4 py-3 pb-[calc(env(safe-area-inset-bottom,0px)+12px)] flex items-center justify-center shadow-lg">
          <Button
            onClick={handleSave}
            isLoading={saving}
            variant="default"
            className="w-full sm:max-w-md flex items-center justify-center font-semibold text-sm h-11"
          >
            {saving ? "Salvando..." : "Salvar preferências"}
          </Button>
        </div>
      )}
    </motion.div>
  )
}
