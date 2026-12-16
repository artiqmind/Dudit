import "server-only"

import { getAdminClient } from "@/lib/supabase/admin"
import { createNotification } from "@/lib/services/notification.service"
import { SMTP2GOService } from "@/lib/services/smtp2go.service"
import { TAGS } from "@/lib/utils/revalidation-tags"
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

export async function revalidateShowcaseSlaStores(
  stores: Array<{ store_id?: string | null; partner_id?: string | null }>,
  supabase?: any
): Promise<void> {
  if (!Array.isArray(stores) || stores.length === 0) return

  const uniqueStoreIds = Array.from(
    new Set(stores.map((s) => s?.store_id).filter((id): id is string => Boolean(id)))
  )
  const uniquePartnerIds = Array.from(
    new Set(stores.map((s) => s?.partner_id).filter((id): id is string => Boolean(id)))
  )

  if (uniqueStoreIds.length === 0 && uniquePartnerIds.length === 0) return

  const uniqueUserIds = new Set<string>()
  if (uniquePartnerIds.length > 0) {
    try {
      const admin = supabase ?? getAdminClient()
      const [ownersRes, teamRes] = await Promise.all([
        admin.from("partners").select("user_id").in("id", uniquePartnerIds),
        admin.from("partner_users").select("user_id").in("partner_id", uniquePartnerIds),
      ])
      for (const row of ownersRes?.data || []) {
        if (row?.user_id) uniqueUserIds.add(row.user_id)
      }
      for (const row of teamRes?.data || []) {
        if (row?.user_id) uniqueUserIds.add(row.user_id)
      }
    } catch (err) {
      console.error("[showcase-sla] Failed to resolve users for cache revalidation:", err)
    }
  }

  try {
    const {
      revalidateUserAccess,
      safeRevalidateTag,
      safeRevalidatePath,
      revalidateExploreSearch,
      revalidateMarketplace,
    } = await import("@/lib/utils/revalidation")

    const tasks: Promise<unknown>[] = []
    for (const uid of uniqueUserIds) {
      tasks.push(revalidateUserAccess(uid))
    }
    for (const pid of uniquePartnerIds) {
      tasks.push(safeRevalidateTag(TAGS.partner(pid)))
      tasks.push(safeRevalidateTag(TAGS.partnerProfile(pid)))
    }
    if (uniquePartnerIds.length > 0) {
      tasks.push(safeRevalidatePath("/select-erp"))
      tasks.push(safeRevalidatePath("/erp", "layout"))
    }
    tasks.push(revalidateExploreSearch({ silent: true }))
    tasks.push(revalidateMarketplace())

    if (uniqueStoreIds.length > 0) {
      const { syncToExploreRedis } = await import("@/lib/redis-sync")
      for (const storeId of uniqueStoreIds) {
        tasks.push(syncToExploreRedis({ id: storeId, type: "loja", data: {} }))
      }
    }

    await Promise.allSettled(tasks)
  } catch (err) {
    console.error("[showcase-sla] Cache/Redis revalidation failed:", err)
  }
}

export interface RestoreResolvedSlaShowcasesResult {
  restoredCount: number
  restoredStores: RestoredStoreSlaInfo[]
  notificationsSent: number
  emailsSent: number
}

/**
 * Checks and automatically restores storefronts paused due to `auto_sla_overdue`
 * once all overdue marketplace return requests (`PENDING_REVIEW`) have been answered.
 * Safe to call immediately on return response or from periodic crons (uses DB row locking).
 */
/**
 * Handles notifications and cache/Redis revalidation for the raw JSONB payload
 * returned by `restore_resolved_sla_showcases` (also reused by the consolidated
 * `expire_all_enforcements_sweep` RPC).
 */
export async function handleRestoredSlaShowcasesRpcResult(
  rpcResult: any,
  supabase?: any,
): Promise<RestoreResolvedSlaShowcasesResult> {
  const restoredStores: RestoredStoreSlaInfo[] = Array.isArray(rpcResult?.restored_stores)
    ? rpcResult.restored_stores
    : []

  if (restoredStores.length === 0) {
    return { restoredCount: 0, restoredStores: [], notificationsSent: 0, emailsSent: 0 }
  }

  const admin = supabase ?? getAdminClient()
  const [notifResult] = await Promise.allSettled([
    notifyShowcaseSlaChanges({
      restoredStores,
      processedAt: rpcResult?.processed_at,
    }),
    revalidateShowcaseSlaStores(restoredStores, admin),
  ])

  const stats =
    notifResult.status === "fulfilled"
      ? notifResult.value
      : { notificationsSent: 0, emailsSent: 0 }

  return {
    restoredCount: restoredStores.length,
    restoredStores,
    notificationsSent: stats.notificationsSent,
    emailsSent: stats.emailsSent,
  }
}

export async function tryRestoreResolvedSlaShowcases(options?: {
  storeId?: string | null
  supabase?: any
}): Promise<RestoreResolvedSlaShowcasesResult> {
  try {
    const admin = options?.supabase ?? getAdminClient()
    const { data, error } = await admin.rpc("restore_resolved_sla_showcases", {
      p_store_id: options?.storeId ?? null,
    })

    if (error) {
      console.error("[showcase-sla] Failed to restore resolved SLA showcases:", error.message)
      return { restoredCount: 0, restoredStores: [], notificationsSent: 0, emailsSent: 0 }
    }

    return handleRestoredSlaShowcasesRpcResult((data as any) ?? {}, admin)
  } catch (err) {
    console.error("[showcase-sla] Unexpected error restoring resolved SLA showcases:", err)
    return { restoredCount: 0, restoredStores: [], notificationsSent: 0, emailsSent: 0 }
  }
}
