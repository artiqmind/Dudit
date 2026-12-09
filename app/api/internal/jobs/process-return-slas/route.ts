import { NextResponse } from "next/server"
import { getAdminClient } from "@/lib/supabase/admin"
import {
  validateCronRequest,
  acquireExecutionLock,
  releaseExecutionLock,
  cronLogger,
} from "@/lib/internal-cron"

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

  const locked = await acquireExecutionLock(JOB_NAME, 120)
  if (!locked) {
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

    cronLogger.info(JOB_NAME, "Processed return SLAs and sanctions", {
      expiredCount: (data as any)?.expired_count ?? 0,
      suspendedCount: (data as any)?.suspended_count ?? 0,
      restoredCount: (data as any)?.restored_count ?? 0,
    })

    return NextResponse.json({ ok: true, result: data })
  } catch (err: any) {
    cronLogger.error(JOB_NAME, "Unexpected error in process-return-slas", {
      error: err?.message || String(err),
    })
    return NextResponse.json(
      { ok: false, error: err?.message || "Erro interno ao processar SLAs" },
      { status: 500 }
    )
  } finally {
    await releaseExecutionLock(JOB_NAME)
  }
}
