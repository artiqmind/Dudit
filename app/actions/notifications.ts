"use server"

import { requireUser } from "@/lib/auth/authorization"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { traceServerAction } from "@/lib/observability/request-trace"
import {
  getAllUserStoreAccess,
  setActivePartner,
  setActiveStore,
} from "@/lib/auth/partner-context"
import type { NotificationPageCursor } from "@/lib/notifications/types"
import {
  fetchNotificationsPage,
  getNotificationUnreadStateForUser,
  markAllNotificationsReadForUser,
  registerPushSubscription,
  unregisterPushSubscription,
  deleteAllNotificationsForUser,
} from "@/lib/services/notification.service"
import { buildNotificationDetail } from "@/lib/services/notification-detail.service"

export async function getNotificationsAction(params?: {
  cursor?: NotificationPageCursor | null
}) {
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const }

  const page = await fetchNotificationsPage({
    userId: user.id,
    cursor: params?.cursor ?? null,
  })

  return { success: true as const, data: page }
}

export async function getUnreadNotificationCountAction() {
  await traceServerAction("notifications.getUnreadCount")
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const, count: 0, allRead: true, lastReadAt: null }

  const state = await getNotificationUnreadStateForUser(user.id)
  return {
    success: true as const,
    count: state.count,
    allRead: state.allRead,
    lastReadAt: state.lastReadAt,
  }
}

export async function markAllNotificationsReadAction() {
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const }

  const updated = await markAllNotificationsReadForUser(user.id)
  return { success: true as const, updated }
}

export async function getNotificationDetailAction(notificationId: string) {
  await traceServerAction("notifications.getDetail")
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const }

  if (typeof notificationId !== "string" || notificationId.length === 0) {
    return { error: "Notificação inválida" as const }
  }

  await requireRateLimit(RateLimitCategory.API_GENERAL)

  const detail = await buildNotificationDetail({ userId: user.id, notificationId })
  if (!detail) return { error: "Detalhes indisponíveis" as const }

  return { success: true as const, detail }
}

export async function registerPushSubscriptionAction(params: {
  fcmToken: string
  deviceName?: string | null
  deviceFingerprint?: string | null
}) {
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const }

  await requireRateLimit(RateLimitCategory.API_GENERAL)

  if (!params.fcmToken || params.fcmToken.length < 20) {
    return { error: "Token FCM inválido" as const }
  }

  const result = await registerPushSubscription({
    userId: user.id,
    fcmToken: params.fcmToken,
    deviceName: params.deviceName,
    deviceFingerprint: params.deviceFingerprint,
  })

  if (!result.success) return { error: result.error || "Falha ao registrar push" }
  return { success: true as const }
}

export async function unregisterPushSubscriptionAction(fcmToken: string) {
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const }

  await unregisterPushSubscription({ userId: user.id, fcmToken })
  return { success: true as const }
}

export async function deleteAllNotificationsAction() {
  await requireRateLimit(RateLimitCategory.API_GENERAL)
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const }

  const deleted = await deleteAllNotificationsForUser(user.id)
  return { success: true as const, deleted }
}

export async function getUserStoreAccessAction() {
  await traceServerAction("notifications.getUserStoreAccess")
  const user = await requireUser()
  if (!user) return { error: "Não autenticado" as const, stores: [] }

  const allAccess = await getAllUserStoreAccess(user)
  return {
    success: true as const,
    stores: allAccess.map((a) => ({
      partnerId: a.partnerId,
      partnerName: a.partnerName,
      storeId: a.storeId,
      storeName: a.storeName,
    })),
  }
}

export async function switchNotificationContextAction(params: {
  partnerId: string
  storeId?: string | null
  targetHref: string
}): Promise<{ success: boolean; url: string; error?: string }> {
  await requireRateLimit(RateLimitCategory.API_GENERAL)
  const user = await requireUser()
  if (!user) return { success: false, url: "/erp", error: "Não autenticado" }

  try {
    const allAccess = await getAllUserStoreAccess(user)
    const hasPartner = allAccess.some((a) => a.partnerId === params.partnerId)
    if (!hasPartner) {
      return { success: false, url: "/erp", error: "Sem acesso a este negócio" }
    }

    await setActivePartner(params.partnerId)
    if (params.storeId) {
      const storeAccess = allAccess.find(
        (a) => a.storeId === params.storeId && a.partnerId === params.partnerId,
      )
      if (storeAccess) {
        await setActiveStore(params.storeId)
      }
    }

    return { success: true, url: params.targetHref }
  } catch (err) {
    console.error("[notifications] switchNotificationContext error", err)
    return { success: false, url: "/erp", error: "Erro ao trocar de contexto" }
  }
}

export async function trackCartAbandonmentClickAction(params: {
  partnerId?: string | null
  notificationId?: string | null
}): Promise<{ success: boolean }> {
  try {
    const user = await requireUser()
    if (!user) return { success: false }

    const { recordCartAbandonmentClick } = await import("@/lib/services/cart-abandonment.service")
    await recordCartAbandonmentClick({
      userId: user.id,
      partnerId: params.partnerId || null,
      notificationId: params.notificationId || null,
    })
    return { success: true }
  } catch {
    return { success: false }
  }
}
