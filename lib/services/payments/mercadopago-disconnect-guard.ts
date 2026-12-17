import type { SupabaseClient } from "@supabase/supabase-js"

export interface BlockingMpDisputeItem {
  id: string
  returnCode: string
  orderNumber: string | null
  status: string
  reportedAt: string | null
  createdAt: string
}

export interface MpDisconnectLockStatus {
  blocked: boolean
  count: number
  disputes: BlockingMpDisputeItem[]
  reason: string | null
}

const CLOSED_RETURN_STATUSES = new Set(["RESOLVED", "EXPIRED"])

export function formatMpDisconnectBlockedReason(
  count: number,
  disputes: Pick<BlockingMpDisputeItem, "returnCode">[],
): string {
  const codes = disputes
    .slice(0, 3)
    .map((d) => d.returnCode)
    .join(", ")
  const extraCount = count > 3 ? ` e mais ${count - 3}` : ""
  const codeSuffix = codes ? ` (${codes}${extraCount})` : ""

  if (count === 1) {
    return `Não é possível desconectar o Mercado Pago no momento porque existe 1 solicitação de troca/devolução denunciada ou em mediação pela Dudit ainda em aberto${codeSuffix}. Assim que a análise for concluída, a desconexão será liberada automaticamente (Cláusula 6.3.3 dos Termos de Uso).`
  }

  return `Não é possível desconectar o Mercado Pago no momento porque existem ${count} solicitações de troca/devolução denunciadas ou em mediação pela Dudit ainda em aberto${codeSuffix}. Assim que as análises forem concluídas, a desconexão será liberada automaticamente (Cláusula 6.3.3 dos Termos de Uso).`
}

/**
 * Checks whether the partner has any open return/exchange disputes that were
 * reported to Dudit or escalated for mediation.
 *
 * Covers BOTH:
 * 1. Requests explicitly in status `ESCALATED`.
 * 2. Requests reported to Dudit (`reported_to_dudit_at IS NOT NULL`) that are
 *    not yet `RESOLVED`/`EXPIRED` — INCLUDING requests the seller marked as
 *    `REJECTED` while the linked `reports` row is still `pending`.
 *
 * Unlocks automatically as soon as the return is `RESOLVED`/`EXPIRED` or the
 * linked Dudit report is no longer `pending` (e.g., dismissed/validated after review).
 */
export async function getMercadoPagoDisconnectLockStatus(
  supabase: SupabaseClient,
  partnerId: string,
): Promise<MpDisconnectLockStatus> {
  if (!partnerId) {
    return { blocked: false, count: 0, disputes: [], reason: null }
  }

  const { data, error } = await supabase
    .from("return_requests")
    .select("id, order_number_snapshot, status, reported_to_dudit_at, dudit_report_id, created_at")
    .eq("partner_id", partnerId)
    .is("deleted_at", null)
    .or("reported_to_dudit_at.not.is.null,status.eq.ESCALATED")
    .order("created_at", { ascending: false })
    .limit(50)

  if (error) {
    console.error("[MP_DISCONNECT_GUARD] Failed to check active disputes:", error.message)
    // Fail-closed: if we cannot verify disputes, do not silently bypass the lock
    return {
      blocked: true,
      count: 0,
      disputes: [],
      reason:
        "Não foi possível verificar se há disputas em mediação abertas no momento. Tente novamente em instantes.",
    }
  }

  const candidates = (Array.isArray(data) ? data : []).filter(
    (row: any) => !CLOSED_RETURN_STATUSES.has(String(row.status || "").toUpperCase()),
  )

  if (candidates.length === 0) {
    return { blocked: false, count: 0, disputes: [], reason: null }
  }

  // Check linked reports status so resolved/dismissed reports unlock automatically,
  // while REJECTED returns with a still-pending Dudit report remain locked.
  const reportIds = Array.from(
    new Set(candidates.map((r: any) => r.dudit_report_id).filter(Boolean)),
  ) as string[]

  const reportStatusById = new Map<string, string>()
  if (reportIds.length > 0) {
    const { data: reportRows, error: reportErr } = await supabase
      .from("reports")
      .select("id, status")
      .in("id", reportIds)

    if (reportErr) {
      console.error("[MP_DISCONNECT_GUARD] Failed to check linked reports:", reportErr.message)
      return {
        blocked: true,
        count: 0,
        disputes: [],
        reason:
          "Não foi possível verificar o status das denúncias em mediação no momento. Tente novamente em instantes.",
      }
    }

    for (const rep of reportRows || []) {
      if (rep?.id) reportStatusById.set(String(rep.id), String(rep.status || "").toLowerCase())
    }
  }

  const blockingRows = candidates.filter((row: any) => {
    const status = String(row.status || "").toUpperCase()
    if (status === "ESCALATED") return true

    const reportId = row.dudit_report_id ? String(row.dudit_report_id) : null
    if (reportId) {
      const reportStatus = reportStatusById.get(reportId)
      // If report exists and is already closed (dismissed/validated/resolved), unlock
      if (reportStatus && reportStatus !== "pending") return false
      return true
    }

    // Fallback when reported_to_dudit_at is set without dudit_report_id
    return Boolean(row.reported_to_dudit_at) && status !== "REJECTED"
  })

  if (blockingRows.length === 0) {
    return { blocked: false, count: 0, disputes: [], reason: null }
  }

  const disputes: BlockingMpDisputeItem[] = blockingRows.map((row: any) => ({
    id: String(row.id),
    returnCode: `DVL-${String(row.id || "").slice(0, 6).toUpperCase()}`,
    orderNumber: row.order_number_snapshot ? String(row.order_number_snapshot) : null,
    status: String(row.status || "ESCALATED"),
    reportedAt: row.reported_to_dudit_at || null,
    createdAt: row.created_at,
  }))

  return {
    blocked: true,
    count: disputes.length,
    disputes,
    reason: formatMpDisconnectBlockedReason(disputes.length, disputes),
  }
}
