import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import { createNotification } from "@/lib/services/notification.service"
import { SMTP2GOService } from "@/lib/services/smtp2go.service"
import {
  getShowcaseSlaPausedEmailHtml,
  getShowcaseSlaPausedEmailText,
  getShowcaseRestoredEmailHtml,
  getShowcaseRestoredEmailText,
} from "@/lib/services/email-templates/showcase-sla-paused.template"

export interface SuspendedStoreSlaInfo {
  store_id: string
  partner_id: string
  store_name?: string | null
  overdue_open_count?: number
  has_critical_overdue?: boolean
}

export interface RestoredStoreSlaInfo {
  store_id: string
  partner_id: string
  store_name?: string | null
}

async function resolveStoreNotificationRecipients(partnerId: string, storeId: string): Promise<{
  userIds: string[]
  ownerUserId: string | null
  ownerEmail: string | null
  ownerName: string | null
}> {
  const admin = getAdminClient()

  const [{ data: partner }, { data: partnerUsers }] = await Promise.all([
    admin.from("partners").select("user_id").eq("id", partnerId).maybeSingle(),
    admin
      .from("partner_users")
      .select("id, user_id, role_id")
      .eq("partner_id", partnerId)
      .in("role_id", ["owner", "admin", "manager"]),
  ])

  const recipientIds = new Set<string>()
  const ownerUserId = partner?.user_id ?? null
  if (ownerUserId) recipientIds.add(ownerUserId)

  const nonOwnerPuIds: { id: string; user_id: string }[] = []
  for (const pu of partnerUsers || []) {
    if (!pu.user_id) continue
    if (String(pu.role_id || "").toLowerCase() === "owner") {
      recipientIds.add(pu.user_id)
    } else {
      nonOwnerPuIds.push({ id: pu.id, user_id: pu.user_id })
    }
  }

  if (nonOwnerPuIds.length > 0) {
    const { data: members } = await admin
      .from("store_members")
      .select("partner_user_id")
      .eq("store_id", storeId)
      .in(
        "partner_user_id",
        nonOwnerPuIds.map((p) => p.id)
      )

    const allowedPuIds = new Set(
      (members || []).map((m: { partner_user_id: string }) => m.partner_user_id)
    )
    for (const pu of nonOwnerPuIds) {
      if (allowedPuIds.has(pu.id)) recipientIds.add(pu.user_id)
    }
  }

  let ownerEmail: string | null = null
  let ownerName: string | null = null

  if (ownerUserId) {
    try {
      const { data: authData } = await admin.auth.admin.getUserById(ownerUserId)
      ownerEmail = authData?.user?.email ?? null
      ownerName =
        (authData?.user?.user_metadata?.full_name as string | undefined) ||
        (authData?.user?.user_metadata?.name as string | undefined) ||
        null
    } catch {
      // Fallback handled below
    }
  }

  return {
    userIds: Array.from(recipientIds),
    ownerUserId,
    ownerEmail,
    ownerName,
  }
}

export async function notifyShowcaseSlaChanges(params: {
  suspendedStores?: SuspendedStoreSlaInfo[]
  restoredStores?: RestoredStoreSlaInfo[]
  processedAt?: string
}): Promise<{ notificationsSent: number; emailsSent: number }> {
  const suspendedStores = params.suspendedStores ?? []
  const restoredStores = params.restoredStores ?? []
  const batchKey = (params.processedAt || new Date().toISOString()).slice(0, 16)

  let notificationsSent = 0
  let emailsSent = 0

  for (const store of suspendedStores) {
    try {
      const storeName = store.store_name?.trim() || "sua loja"
      const overdueCount = Math.max(1, Number(store.overdue_open_count || 1))
      const countLabel =
        overdueCount === 1
          ? "1 devolução do marketplace"
          : `${overdueCount} devoluções do marketplace`

      const recipients = await resolveStoreNotificationRecipients(store.partner_id, store.store_id)

      const notifResults = await Promise.allSettled(
        recipients.userIds.map((userId) =>
          createNotification({
            userId,
            type: "admin_announcement",
            title: `Vitrine pausada: ${storeName}`,
            message: `Pausamos sua vitrine na Dudit rapidinho porque há ${countLabel} aguardando resposta. Responda em Devoluções para voltar ao ar automaticamente!`,
            entityType: "announcement",
            entityId: store.store_id,
            idempotencyKey: `showcase-sla-paused:${store.store_id}:${userId}:${batchKey}`,
            origin: "system",
            data: {
              url: "/erp/devolucoes",
              audience: "seller",
              scope: "partner",
              partner_id: store.partner_id,
              store_id: store.store_id,
              store_name: storeName,
              event_type: "showcase_auto_suspended",
              overdue_open_count: overdueCount,
            },
          })
        )
      )

      notificationsSent += notifResults.filter(
        (r) => r.status === "fulfilled" && r.value.created
      ).length

      if (recipients.ownerEmail) {
        const emailResult = await SMTP2GOService.sendEmail({
          to: [{ email: recipients.ownerEmail, name: recipients.ownerName || undefined }],
          subject: `Pausamos a vitrine da ${storeName} rapidinho - vamos resolver juntos?`,
          html: getShowcaseSlaPausedEmailHtml({
            storeName,
            overdueCount,
            recipientName: recipients.ownerName,
          }),
          text: getShowcaseSlaPausedEmailText({
            storeName,
            overdueCount,
            recipientName: recipients.ownerName,
          }),
          userId: recipients.ownerUserId || undefined,
          partnerId: store.partner_id,
        })
        if (emailResult.success) emailsSent += 1
      }
    } catch (err) {
      console.error("[showcase-sla-notifications] Error notifying suspended store:", store.store_id, err)
    }
  }

  for (const store of restoredStores) {
    try {
      const storeName = store.store_name?.trim() || "sua loja"
      const recipients = await resolveStoreNotificationRecipients(store.partner_id, store.store_id)

      const notifResults = await Promise.allSettled(
        recipients.userIds.map((userId) =>
          createNotification({
            userId,
            type: "admin_announcement",
            title: `Vitrine no ar de novo: ${storeName}`,
            message: `Tudo certo! Como você respondeu as devoluções pendentes, a vitrine da ${storeName} voltou a aparecer normalmente na Dudit.`,
            entityType: "announcement",
            entityId: store.store_id,
            idempotencyKey: `showcase-sla-restored:${store.store_id}:${userId}:${batchKey}`,
            origin: "system",
            data: {
              url: "/erp/inicio",
              audience: "seller",
              scope: "partner",
              partner_id: store.partner_id,
              store_id: store.store_id,
              store_name: storeName,
              event_type: "showcase_auto_restored",
            },
          })
        )
      )

      notificationsSent += notifResults.filter(
        (r) => r.status === "fulfilled" && r.value.created
      ).length

      if (recipients.ownerEmail) {
        const emailResult = await SMTP2GOService.sendEmail({
          to: [{ email: recipients.ownerEmail, name: recipients.ownerName || undefined }],
          subject: `Tudo certo! A vitrine da ${storeName} voltou ao ar na Dudit`,
          html: getShowcaseRestoredEmailHtml({
            storeName,
            recipientName: recipients.ownerName,
          }),
          text: getShowcaseRestoredEmailText({
            storeName,
            recipientName: recipients.ownerName,
          }),
          userId: recipients.ownerUserId || undefined,
          partnerId: store.partner_id,
        })
        if (emailResult.success) emailsSent += 1
      }
    } catch (err) {
      console.error("[showcase-sla-notifications] Error notifying restored store:", store.store_id, err)
    }
  }

  return { notificationsSent, emailsSent }
}
