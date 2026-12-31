"use server"

import { requireUser } from "@/lib/auth/authorization"
import {
  isValidNotificationPreferenceKey,
  type NotificationPreferenceInput,
} from "@/lib/notifications/preferences-types"
import {
  getNotificationPreferences,
  upsertNotificationPreferences,
  seedDefaultPreferences,
} from "@/lib/services/notification-preferences.service"

export async function getNotificationPreferencesAction() {
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const }

  await seedDefaultPreferences(user.id)
  const preferences = await getNotificationPreferences(user.id)
  return { success: true as const, data: preferences }
}

export async function updateNotificationPreferencesAction(
  inputs: NotificationPreferenceInput[],
) {
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const }

  if (!Array.isArray(inputs) || inputs.length === 0) {
    return { success: true as const }
  }

  const sanitized = inputs.filter(
    (i): i is NotificationPreferenceInput =>
      typeof i.type === "string" &&
      isValidNotificationPreferenceKey(i.type) &&
      typeof i.enabled === "boolean" &&
      typeof i.push_enabled === "boolean" &&
      typeof i.whatsapp_enabled === "boolean",
  )

  const result = await upsertNotificationPreferences(user.id, sanitized)
  if (!result.success) return { error: result.error || "Falha ao salvar preferências" }
  return { success: true as const }
}

export async function checkUserSellerStatusAction() {
  const user = await requireUser()
  if (!user) return { isSeller: false, isDriver: false }

  const admin = (await import("@/lib/supabase/admin")).getAdminClient()
  const [partnerRes, partnerUserRes, driverRes] = await Promise.all([
    admin.from("partners").select("id").eq("user_id", user.id).limit(1),
    admin.from("partner_users").select("id").eq("user_id", user.id).limit(1),
    admin.from("delivery_drivers").select("user_id").eq("user_id", user.id).eq("is_active", true).limit(1),
  ])

  const isSeller = !!(partnerRes.data?.length || partnerUserRes.data?.length)
  const isDriver = !!(driverRes.data?.length)
  return { isSeller, isDriver }
}
