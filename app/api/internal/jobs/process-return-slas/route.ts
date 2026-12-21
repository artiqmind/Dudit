import { NextResponse } from "next/server"
import { getAdminClient } from "@/lib/supabase/admin"
import {
  validateCronRequest,
  acquireExecutionLock,
  releaseExecutionLock,
  cronLogger,
} from "@/lib/internal-cron"
import {
  notifyShowcaseSlaChanges,
  revalidateShowcaseSlaStores,
} from "@/lib/services/showcase-sla-notifications.service"

const JOB_NAME = "process-return-slas"
export const maxDuration = 120

/**
 * POST /api/internal/jobs/process-return-slas
 *
 * Marca SLAs vencidos (prazo padrão Dudit: 2 dias úteis), congela automaticamente
 * vitrines com >= 2 SLAs vencidos sem resposta (ou >= 1 vencido há mais de 48h extras)
 * mantendo o ERP acessível para resolução, e reabilita vitrines regularizadas.
 */
export async function POST(req: Request) {
  const authResult = validateCronRequest(req, JOB_NAME)
  if (!authResult.ok) {
    return authResult.error
  }

  const lock = await acquireExecutionLock(JOB_NAME, 120)
  if (!lock.acquired) {
    return NextResponse.json({ ok: true, skipped: true, reason: "lock_active" })
  }

  try {
    const admin = getAdminClient()
    const { data, error } = await admin.rpc("process_overdue_return_slas_and_sanctions")

    if (error) {
      cronLogger.error(JOB_NAME, "Failed to process overdue return SLAs", {
        error: error.message,
      })
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    }

    const rpcResult = (data as any) ?? {}
    const suspendedStores = Array.isArray(rpcResult.suspended_stores) ? rpcResult.suspended_stores : []
    const restoredStores = Array.isArray(rpcResult.restored_stores) ? rpcResult.restored_stores : []

    let notificationStats = { notificationsSent: 0, emailsSent: 0 }
    if (suspendedStores.length > 0 || restoredStores.length > 0) {
      const [notifRes] = await Promise.allSettled([
        notifyShowcaseSlaChanges({
          suspendedStores,
          restoredStores,
          processedAt: rpcResult.processed_at,
        }),
        revalidateShowcaseSlaStores([...suspendedStores, ...restoredStores], admin),
      ])
      if (notifRes.status === "fulfilled") {
        notificationStats = notifRes.value
      }
    }

    cronLogger.info(JOB_NAME, "Processed return SLAs and sanctions", {
      expiredCount: rpcResult.expired_count ?? 0,
      suspendedCount: rpcResult.suspended_count ?? 0,
      restoredCount: rpcResult.restored_count ?? 0,
      notificationsSent: notificationStats.notificationsSent,
      emailsSent: notificationStats.emailsSent,
    })

    return NextResponse.json({ ok: true, result: data, notifications: notificationStats })
  } catch (err: any) {
    cronLogger.error(JOB_NAME, "Unexpected error in process-return-slas", {
      error: err?.message || String(err),
    })
    return NextResponse.json(
      { ok: false, error: err?.message || "Erro interno ao processar SLAs" },
      { status: 500 }
    )
  } finally {
    await releaseExecutionLock(lock.lockKey, lock.lockToken)
  }
}
