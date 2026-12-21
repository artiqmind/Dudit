"use server"

import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { requireErpExportPermission } from "@/lib/erp/export/auth"
import { generateErpExport } from "@/lib/erp/export"
import type { ErpExportFormat, ErpExportModule } from "@/lib/erp/export/types"

export type ExportERPInput = {
  partnerId: string
  module: ErpExportModule
  format?: ErpExportFormat
  filters?: Record<string, unknown>
}

export type ExportERPResult =
  | {
      success: true
      filename: string
      mimeType: string
      base64: string
      rowCount: number
    }
  | { success: false; error: string }

export async function exportERPAction(input: ExportERPInput): Promise<ExportERPResult> {
  try {
    const rl = await requireRateLimit(RateLimitCategory.ERP_GENERAL)
    if (!rl.success) {
      return { success: false, error: rl.error || "Muitas tentativas. Aguarde e tente novamente." }
    }

    const partnerId = String(input.partnerId || "").trim()
    if (!partnerId) return { success: false, error: "Parceiro inválido." }

    await requireErpExportPermission(partnerId, input.module)

    // SECURITY: Enforce store-level scope and strict UUID validation on filters.storeId
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const safeFilters = { ...(input.filters || {}) }
    if (safeFilters.storeId) {
      const cleanStoreId = String(safeFilters.storeId).trim()
      if (!UUID_RE.test(cleanStoreId)) {
        return { success: false, error: "Identificador de loja inválido." }
      }
      const { requireStoreAccess } = await import("@/lib/auth/authorization")
      await requireStoreAccess(cleanStoreId, partnerId)
      safeFilters.storeId = cleanStoreId
    } else {
      const { getCurrentPartnerContext } = await import("@/lib/auth/partner-context")
      const ctx = await getCurrentPartnerContext()
      if (ctx?.partnerId === partnerId && ctx.activeStoreId && UUID_RE.test(ctx.activeStoreId)) {
        const { requireStoreAccess } = await import("@/lib/auth/authorization")
        await requireStoreAccess(ctx.activeStoreId, partnerId)
        safeFilters.storeId = ctx.activeStoreId
      }
    }

    const format: ErpExportFormat = input.format === "csv" ? "csv" : "xlsx"
    const result = await generateErpExport({
      partnerId,
      module: input.module,
      format,
      filters: safeFilters,
    })

    if (result.rowCount === 0) {
      return { success: false, error: "Nenhum registro encontrado com os filtros atuais." }
    }

    return {
      success: true,
      filename: result.filename,
      mimeType: result.mimeType,
      base64: result.base64,
      rowCount: result.rowCount,
    }
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "Erro ao gerar exportação."
    console.error(`[Export] Erro ao exportar módulo "${input.module}":`, e)
    return { success: false, error: message }
  }
}
