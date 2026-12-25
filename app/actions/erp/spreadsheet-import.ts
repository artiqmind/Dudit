"use server"

import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { getAdminClient } from "@/lib/supabase/admin"
import { requireStorePermission, requireUser } from "@/lib/auth/authorization"
import { requirePermission } from "@/lib/permissions/access"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { getCurrentPartnerContext } from "@/lib/auth/partner-context"
import { revalidatePath } from "next/cache"
import { safeRevalidateTag, revalidateProducts, revalidateCustomers } from "@/lib/utils/revalidation"
import { TAGS } from "@/lib/utils/revalidation-tags"
import {
  readSpreadsheet,
  suggestMapping,
  detectEntity,
  detectSpreadsheetSource,
  consolidateProductRows,
  normalizePackagingType,
  normalizeProductType,
  normalizeUnit,
  createImportSession,
  getImportSession,
  generatePreview,
  generateReviewSummary,
  executeImport,
  deleteImportSession,
  getFieldsForEntity,
  generateImportTemplate,
  generateFailedRowsReport,
  validateMappingCompatibility,
} from "@/lib/erp/import"
import { parseNumber } from "@/lib/erp/import/validators"
import type { EntityType, ColumnMapping, ImportOptions, FailedRow, ReviewSummary } from "@/lib/erp/import/types"
import type { TemplateCategoryContext } from "@/lib/erp/import"
import type { DetectedSpreadsheetSource } from "@/lib/erp/import/product-grouper"
import { requireActivePartnerContext, requireAuthorizedPartnerContext } from "@/lib/services/authorized-customer-access"
import {
  MAX_INVENTORY_BATCH_ITEMS,
  syncPartnerInventoryBatch,
} from "@/lib/services/public-api/inventory-sync"
import type { InventoryBatchItemInput } from "@/lib/services/public-api/types"

async function resolveBusinessCategoryContext(): Promise<TemplateCategoryContext | null> {
  try {
    const partnerContext = await getCurrentPartnerContext()
    if (!partnerContext?.partnerId) return null

    const admin = getAdminClient()
    const [storeRes, partnerRes] = await Promise.all([
      partnerContext.activeStoreId
        ? admin
            .from("stores")
            .select("category_id, subcategory_id")
            .eq("id", partnerContext.activeStoreId)
            .maybeSingle()
        : Promise.resolve({ data: null } as any),
      admin
        .from("partners")
        .select("category_id, subcategory_id")
        .eq("id", partnerContext.partnerId)
        .maybeSingle(),
    ])

    const store = (storeRes as any)?.data
    const partner = (partnerRes as any)?.data
    const ids = [
      store?.subcategory_id,
      store?.category_id,
      partner?.subcategory_id,
      partner?.category_id,
    ].filter((id): id is string => typeof id === "string" && id.length > 0)

    if (ids.length === 0) return null

    const { data: categories } = await admin
      .from("marketplace_partner_categories")
      .select("id, slug")
      .in("id", Array.from(new Set(ids)))

    const slugById = new Map<string, string>(
      ((categories || []) as any[]).map((category) => [category.id, category.slug]),
    )

    return {
      subcategorySlug:
        slugById.get(store?.subcategory_id) ||
        slugById.get(partner?.subcategory_id) ||
        null,
      categorySlug:
        slugById.get(store?.category_id) ||
        slugById.get(partner?.category_id) ||
        null,
    }
  } catch (err) {
    console.warn("[downloadImportTemplateAction] Falha ao resolver categoria do negócio:", err)
    return null
  }
}

export async function downloadImportTemplateAction(
  entityType: EntityType,
): Promise<{
  success: boolean
  filename?: string
  mimeType?: string
  base64?: string
  error?: string
}> {
  try {
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)
    const categoryContext = await resolveBusinessCategoryContext()
    const template = await generateImportTemplate(entityType, categoryContext)
    return {
      success: true,
      filename: template.filename,
      mimeType: template.mimeType,
      base64: template.buffer.toString("base64"),
    }
  } catch (err: any) {
    console.error("[downloadImportTemplateAction]", err)
    return { success: false, error: err.message || "Erro ao gerar planilha modelo." }
  }
}

export async function downloadFailedRowsAction(
  entityType: EntityType,
  headers: string[],
  failedRows: FailedRow[],
): Promise<{
  success: boolean
  filename?: string
  mimeType?: string
  base64?: string
  error?: string
}> {
  try {
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)
    if (!failedRows || failedRows.length === 0) {
      return { success: false, error: "Nenhuma linha com falha para exportar." }
    }
    const report = await generateFailedRowsReport(entityType, headers, failedRows)
    return {
      success: true,
      filename: report.filename,
      mimeType: report.mimeType,
      base64: report.buffer.toString("base64"),
    }
  } catch (err: any) {
    console.error("[downloadFailedRowsAction]", err)
    return { success: false, error: err.message || "Erro ao gerar relatório de falhas." }
  }
}

export async function uploadPlanilhaAction(
  formData: FormData,
): Promise<{
  success: boolean
  sessionId?: string
  entityType?: EntityType
  detectedSource?: DetectedSpreadsheetSource
  headers?: string[]
  totalRows?: number
  fileName?: string
  suggestedMapping?: ColumnMapping[]
  availableFields?: { name: string; label: string; required?: boolean; type?: string; example?: string }[]
  previewProducts?: any[]
  reviewSummary?: ReviewSummary
  error?: string
}> {
  try {
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)

    const file = formData.get("file") as File
    if (!file) {
      return { success: false, error: "Nenhum arquivo enviado." }
    }

    const entityTypeParam = formData.get("entityType") as string | null
    let partnerId = formData.get("partnerId") as string
    let storeId = (formData.get("storeId") as string) || null

    if (!partnerId) {
      return { success: false, error: "Parceiro não identificado." }
    }

    // SECURITY: Authenticate and verify active partner membership BEFORE parsing untrusted file bytes
    const activeCtx = await requireActivePartnerContext(partnerId)
    partnerId = activeCtx.partnerId

    const buffer = await file.arrayBuffer()
    const readResult = await readSpreadsheet(buffer, file.name)

    const entityType = entityTypeParam as EntityType | null
    const detectedEntity = entityType || detectEntity(readResult.headers)
    const access = await requireAuthorizedPartnerContext(partnerId, detectedEntity as any, "create")
    partnerId = access.partnerId

    if (storeId) {
      const admin = getAdminClient()
      const { data: ownedStore } = await admin
        .from("stores")
        .select("id")
        .eq("id", storeId)
        .eq("partner_id", partnerId)
        .maybeSingle()
      if (!ownedStore) {
        return { success: false, error: "Loja não encontrada para este parceiro." }
      }
      if (detectedEntity === "products" || detectedEntity === "services") {
        await requireStorePermission(storeId, partnerId, detectedEntity as any, "create")
      }
    } else if (detectedEntity === "products" || detectedEntity === "services") {
      const partnerContext = await getCurrentPartnerContext()
      if (partnerContext?.activeStoreId && partnerContext.partnerId === partnerId) {
        storeId = partnerContext.activeStoreId
      }
      if (!storeId) {
        const admin = getAdminClient()
        const { data: stores } = await admin.from("stores").select("id").eq("partner_id", partnerId).limit(1)
        if (stores && stores.length > 0) {
          storeId = stores[0].id
        }
      }
      if (storeId) {
        await requireStorePermission(storeId, partnerId, detectedEntity as any, "create")
      }
    }

    const mapping = suggestMapping(readResult.headers, detectedEntity, readResult.rows)
    const fields = getFieldsForEntity(detectedEntity)
    const availableFields = fields.map((f) => ({
      name: f.name,
      label: f.label,
      required: f.required,
      type: f.type,
      example: f.example,
    }))

    const sessionId = await createImportSession(partnerId, {
      entityType: detectedEntity,
      headers: readResult.headers,
      rows: readResult.rows,
      totalRows: readResult.totalRows,
      fileName: readResult.fileName,
      partnerId,
      storeId: storeId || "",
    })

    // Verify session was stored
    const verifySession = await getImportSession(partnerId, sessionId)
    if (!verifySession) {
      console.error(`[uploadPlanilhaAction] Session verification FAILED - session was not persisted for ID ${sessionId}`)
      return { success: false, error: "Erro ao persistir sessão de importação. Verifique a conexão com Redis." }
    }

    const detectedSource = detectedEntity === "products" ? detectSpreadsheetSource(readResult.headers) : null
    const previewProducts =
      detectedEntity === "products"
        ? buildConsolidatedProductPreviews(readResult.rows, mapping)
        : readResult.rows.map((row, i) => {
            const entity = rowToPreviewEntity(detectedEntity, row, mapping, i)
            return { ...entity, _rowIndex: i }
          })

    const reviewSummary = await generateReviewSummary(
      verifySession,
      mapping,
      undefined,
      detectedSource,
    )

    return {
      success: true,
      sessionId,
      entityType: detectedEntity,
      detectedSource,
      headers: readResult.headers,
      totalRows: readResult.totalRows,
      fileName: readResult.fileName,
      suggestedMapping: mapping,
      availableFields,
      previewProducts,
      reviewSummary,
    }
  } catch (err: any) {
    console.error("[uploadPlanilhaAction]", err)
    return { success: false, error: err.message || "Erro ao processar arquivo." }
  }
}

export async function previewImportAction(
  sessionId: string,
  partnerId: string,
  mapping: ColumnMapping[],
): Promise<{
  success: boolean
  preview?: any
  validation?: { warnings: string[]; errors: string[]; missingRequired: string[] }
  error?: string
}> {
  try {
    const access = await requireActivePartnerContext(partnerId)
    const session = await getImportSession(access.partnerId, sessionId)

    if (!session) {
      return { success: false, error: "Sessão de importação expirada ou inválida." }
    }

    await requirePermission(access.partnerId, session.entityType as any, "create", access.user)

    const validation = validateMappingCompatibility(mapping, session.entityType, session.rows)
    const preview = await generatePreview(session, mapping)

    return { success: true, preview, validation }
  } catch (err: any) {
    console.error("[previewImportAction]", err)
    return { success: false, error: err.message || "Erro ao gerar preview." }
  }
}

export async function confirmImportAction(
  sessionId: string,
  partnerId: string,
  mapping: ColumnMapping[],
  options: ImportOptions = {},
): Promise<{
  success: boolean
  result?: any
  error?: string
}> {
  const startTime = Date.now()

  let user: any
  let canonicalPartnerId = partnerId
  try {
    const access = await requireActivePartnerContext(partnerId)
    user = access.user
    canonicalPartnerId = access.partnerId
    const session = await getImportSession(canonicalPartnerId, sessionId)

    if (!session) {
      console.warn(`[confirmImportAction] Session not found: partnerId=${partnerId}, sessionId=${sessionId}`)
      return { success: false, error: "Sessão de importação expirada ou inválida." }
    }

    await requirePermission(canonicalPartnerId, session.entityType as any, "create", user)
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)

    // Ensure session has resolved storeId if missing for products or services
    if (!session.storeId && (session.entityType === "products" || session.entityType === "services")) {
      const partnerContext = await getCurrentPartnerContext(user)
      if (partnerContext?.activeStoreId && partnerContext.partnerId === canonicalPartnerId) {
        session.storeId = partnerContext.activeStoreId
      }
      if (!session.storeId) {
        const admin = getAdminClient()
        const { data: stores } = await admin.from("stores").select("id").eq("partner_id", canonicalPartnerId).limit(1)
        if (stores && stores.length > 0) {
          session.storeId = stores[0].id
        }
      }
    }

    const result = await executeImport(session, mapping, options)

    const supabase = await getSupabaseServerClient()
    const status = (result.successRows === 0 && result.errorRows > 0) ? "failed" : "completed"

    await supabase.from("erp_imports").insert({
      partner_id: canonicalPartnerId,
      entity_type: session.entityType,
      file_name: session.fileName,
      total_rows: session.totalRows,
      success_rows: result.successRows,
      error_rows: result.errorRows,
      duplicate_rows: result.duplicateRows,
      warnings_count: result.warningRows,
      duration_ms: Date.now() - startTime,
      status: status,
      created_by: user.id,
    })

    await deleteImportSession(canonicalPartnerId, sessionId)

    // Invalidate caches & tags on successful import
    if (result.successRows > 0) {
      if (session.entityType === "services") {
        await safeRevalidateTag(TAGS.services(canonicalPartnerId))
        revalidatePath("/erp/servicos")
      } else if (session.entityType === "products") {
        await revalidateProducts(canonicalPartnerId)
        revalidatePath("/erp/produtos")
      } else if (session.entityType === "customers") {
        await revalidateCustomers(canonicalPartnerId)
        revalidatePath("/erp/clientes")
      }
    }

    if (status === "failed") {
      return { success: false, error: result.errorMessage || "Nenhum dado pôde ser importado. Verifique os erros na planilha.", result }
    }

    return { success: true, result }
  } catch (err: any) {
    console.error("[confirmImportAction]", err)

    try {
      const supabase = await getSupabaseServerClient()
      const session = await getImportSession(canonicalPartnerId, sessionId)
      if (session) {
        await supabase.from("erp_imports").insert({
          partner_id: canonicalPartnerId,
          entity_type: session.entityType,
          file_name: session.fileName,
          total_rows: session.totalRows,
          success_rows: 0,
          error_rows: session.totalRows,
          duplicate_rows: 0,
          warnings_count: 0,
          duration_ms: Date.now() - startTime,
          status: "failed",
          created_by: user?.id || "",
        })
        await deleteImportSession(canonicalPartnerId, sessionId)
      }
    } catch { }

    return { success: false, error: err.message || "Erro ao importar dados." }
  }
}

export async function applyMappingAction(
  sessionId: string,
  partnerId: string,
  mapping: ColumnMapping[],
  cellEdits?: Record<number, Record<string, string>>,
): Promise<{
  success: boolean
  previewProducts?: any[]
  reviewSummary?: ReviewSummary
  validation?: { warnings: string[]; errors: string[]; missingRequired: string[] }
  error?: string
}> {
  try {
    const access = await requireActivePartnerContext(partnerId)
    const session = await getImportSession(access.partnerId, sessionId)
    if (!session) {
      console.warn(`[applyMappingAction] Session not found: partnerId=${partnerId}, sessionId=${sessionId}`)
      return { success: false, error: "Sessão de importação expirada ou inválida." }
    }

    await requirePermission(access.partnerId, session.entityType as any, "create", access.user)

    const validation = validateMappingCompatibility(mapping, session.entityType, session.rows)

    const previewProducts =
      session.entityType === "products"
        ? buildConsolidatedProductPreviews(session.rows, mapping)
        : session.rows.slice(0, 50).map((row, i) => {
            const entity = rowToPreviewEntity(session.entityType, row, mapping, i)
            return { ...entity, _rowIndex: i }
          })

    const detectedSource = session.entityType === "products" ? detectSpreadsheetSource(session.headers) : null
    const reviewSummary = await generateReviewSummary(session, mapping, cellEdits, detectedSource)

    return { success: true, previewProducts, reviewSummary, validation }
  } catch (err: any) {
    console.error("[applyMappingAction]", err)
    return { success: false, error: err.message || "Erro ao aplicar mapeamento." }
  }
}

export async function listImportsAction(
  partnerId: string,
  limit = 15,
): Promise<{
  success: boolean
  imports?: any[]
  error?: string
}> {
  try {
    const user = await requireUser()
    await requirePermission(partnerId, "products", "view", user)

    const supabase = await getSupabaseServerClient()
    const { data, error } = await supabase
      .from("erp_imports")
      .select("*")
      .eq("partner_id", partnerId)
      .order("created_at", { ascending: false })
      .limit(limit)

    if (error) throw error

    return { success: true, imports: data || [] }
  } catch (err: any) {
    console.error("[listImportsAction]", err)
    return { success: false, error: err.message }
  }
}

function buildConsolidatedProductPreviews(
  rows: string[][],
  mapping: ColumnMapping[],
): Record<string, any>[] {
  const mappedRows = rows.map((row) => {
    const obj: Record<string, string> = {}
    for (const col of mapping) {
      if (col.field && col.headerIndex < row.length) {
        const val = row[col.headerIndex]?.trim() ?? ""
        if (val) {
          obj[col.field] = obj[col.field] ? `${obj[col.field]}, ${val}` : val
        }
      }
    }
    return obj
  })

  const consolidated = consolidateProductRows(mappedRows)
  const now = Date.now()
  const nowIso = new Date().toISOString()

  return consolidated.map((item, idx) => {
    const row = item.row
    const rawName = row["name"]?.trim()
    let name = rawName || `Item ${idx + 1}`
    if (name.length > 150) {
      name = name.substring(0, 147) + "..."
    }

    const rawStatus = row["status"]?.toLowerCase()
    const status =
      rawStatus && ["inativo", "inactive", "0", "false", "desativado"].includes(rawStatus)
        ? "inativo"
        : "ativo"

    const price = parseNumber(row["price"]) ?? 0
    const cost_price = parseNumber(row["cost_price"])
    const stock = Math.floor(parseNumber(row["stock_quantity"]) ?? 0)
    const min_stock = row["min_stock"] ? Math.floor(parseNumber(row["min_stock"]) ?? 0) : null
    const rawVis = row["show_in_marketplace"]?.toLowerCase()
    const show_in_marketplace = !(
      rawVis &&
      ["oculto", "privado", "unpublished", "inativo", "0", "false", "nao", "não"].includes(rawVis)
    )

    const variants = item.variants
    const hasVariants = variants.length > 0
    const variantPrices = variants.map((v) => v.price_adjustment).filter((p) => p >= 0)
    const variantTotalStock = variants.reduce((sum, v) => sum + v.stock_quantity, 0)

    return {
      id: `import-${now}-${idx}`,
      _rowIndex: item.primaryRowIndex,
      _rowIndexes: item.rowIndexes,
      _isGroupedParent: item.isGroupedParent,
      name,
      sku: row["sku"]?.trim() || null,
      price,
      stock_quantity: hasVariants && variantTotalStock > 0 ? variantTotalStock : stock,
      cost_price,
      gtin: row["gtin"]?.trim() || null,
      category: row["category"]?.trim() || null,
      subcategory: row["subcategory"]?.trim() || null,
      brand: row["brand"]?.trim() || null,
      supplier: row["supplier"]?.trim() || null,
      variant_type: row["variant_type"]?.trim() || (hasVariants ? variants[0].variant_type : null),
      variants: hasVariants ? variants : [],
      variant_min_price: hasVariants && variantPrices.length > 0 ? Math.min(...variantPrices) : undefined,
      variant_max_price: hasVariants && variantPrices.length > 0 ? Math.max(...variantPrices) : undefined,
      variant_total_stock: hasVariants ? variantTotalStock : undefined,
      variant_total_reserved: hasVariants ? 0 : undefined,
      unit: normalizeUnit(row["unit"]),
      description: row["description"]?.trim() || null,
      ncm: row["ncm"]?.trim() || null,
      cest: row["cest"]?.trim() || null,
      packaging_type: normalizePackagingType(row["packaging_type"]),
      status,
      show_in_marketplace,
      is_active: status === "ativo",
      condition: row["condition"]?.trim() || "Novo",
      product_type: normalizeProductType(row["product_type"]),
      min_stock,
      show_price_in_store: true,
      images: [],
      created_at: nowIso,
      partner_id: "",
      rating: 0,
    }
  })
}

function rowToPreviewEntity(
  entityType: EntityType,
  row: string[],
  mapping: ColumnMapping[],
  index: number
): Record<string, any> {
  const get = (field: string) => {
    const col = mapping.find((m) => m.field === field)
    if (!col || col.headerIndex >= row.length) return null
    return row[col.headerIndex]?.trim() || null
  }

  const rawName = get("name")
  let name = rawName || (entityType === "customers" ? `Cliente ${index + 1}` : entityType === "services" ? `Serviço ${index + 1}` : `Item ${index + 1}`)
  if (name.length > 150) {
    name = name.substring(0, 147) + "..."
  }

  const rawStatus = get("status")?.toLowerCase()
  const status = rawStatus && ["inativo", "inactive", "0", "false", "desativado"].includes(rawStatus) ? "inativo" : "ativo"

  if (entityType === "customers") {
    return {
      id: `import-${Date.now()}-${index}`,
      name,
      email: get("email"),
      phone: get("phone"),
      phone_fixed: get("phone_fixed"),
      cpf: get("cpf"),
      cnpj: get("cnpj"),
      birth_date: get("birth_date"),
      notes: get("notes"),
      street: get("street"),
      number: get("number"),
      complement: get("complement"),
      neighborhood: get("neighborhood"),
      city: get("city"),
      state: get("state"),
      zip_code: get("zip_code"),
      inscricao_estadual: get("inscricao_estadual"),
      status,
      is_active: status === "ativo",
      created_at: new Date().toISOString(),
    }
  }

  if (entityType === "services") {
    const priceStr = get("price")
    const price = priceStr ? parseFloat(priceStr.replace(/R\$/gi, "").replace(/\./g, "").replace(",", ".").replace(/[^0-9.\-]/g, "")) || 0 : 0
    const rawVis = get("visibility_scope")?.toLowerCase()
    let visibility_scope = "all"
    if (rawVis && ["privado", "selecionado", "selected"].includes(rawVis)) visibility_scope = "selected"
    else if (rawVis && ["exclusivo", "exclusive"].includes(rawVis)) visibility_scope = "exclusive"

    return {
      id: `import-${Date.now()}-${index}`,
      name,
      sku: get("sku"),
      price,
      cost_price: get("cost_price") ? parseFloat(get("cost_price")!.replace(/R\$/gi, "").replace(/\./g, "").replace(",", ".").replace(/[^0-9.\-]/g, "")) : null,
      description: get("description"),
      category: get("category"),
      duration_minutes: get("duration_minutes") ? parseInt(get("duration_minutes")!.replace(/\D/g, "")) : 60,
      unit: get("unit") || "Serviço",
      service_type: get("service_type") || "Presencial",
      status,
      visibility_scope,
      is_active: status === "ativo",
      created_at: new Date().toISOString(),
    }
  }

  const rawPrice = get("price")
  const price = rawPrice ? parseFloat(rawPrice.replace(/R\$/gi, "").replace(/\./g, "").replace(",", ".").replace(/[^0-9.\-]/g, "")) || 0 : 0
  const rawStock = get("stock_quantity")
  const stock = rawStock ? parseInt(rawStock.replace(/\D/g, "")) || 0 : 0
  const rawVis = get("show_in_marketplace")?.toLowerCase()
  const show_in_marketplace = !(rawVis && ["oculto", "privado", "unpublished", "inativo", "0", "false", "nao", "não"].includes(rawVis))
  const variant_type = get("variant_type")
  const variants = get("variants")

  return {
    id: `import-${Date.now()}-${index}`,
    name,
    sku: get("sku"),
    price,
    stock_quantity: stock,
    cost_price: get("cost_price") ? parseFloat(get("cost_price")!.replace(/R\$/gi, "").replace(/\./g, "").replace(",", ".").replace(/[^0-9.\-]/g, "")) : null,
    gtin: get("gtin"),
    category: get("category"),
    subcategory: get("subcategory"),
    brand: get("brand"),
    supplier: get("supplier"),
    variant_type,
    variants,
    unit: get("unit") || "UN",
    description: get("description"),
    ncm: get("ncm"),
    cest: get("cest"),
    status,
    show_in_marketplace,
    is_active: status === "ativo",
    condition: get("condition") || "Novo",
    product_type: get("product_type") || "Físico",
    min_stock: get("min_stock") ? parseInt(get("min_stock")!.replace(/\D/g, "")) : null,
    show_price_in_store: true,
    images: [],
    created_at: new Date().toISOString(),
    partner_id: "",
    rating: 0,
  }
}

/**
 * Atualização rápida de estoque e preços via planilha (.xlsx, .xls ou .csv).
 * Exige apenas um identificador (SKU ou GTIN/EAN) e ao menos um campo atualizável
 * (Estoque, Preço ou Preço Promocional), sem exigir Nome e sem alterar fotos/descrições.
 */
export async function quickSyncStockPriceSpreadsheetAction(
  formData: FormData
): Promise<{
  success: boolean
  result?: {
    totalRows: number
    updatedRows: number
    unchangedRows: number
    notFoundRows: number
    errorRows: number
    durationMs: number
    headers: string[]
    failedRows: FailedRow[]
  }
  error?: string
}> {
  const startedAt = Date.now()
  try {
    await requireRateLimit(RateLimitCategory.ERP_GENERAL)

    const file = formData.get("file") as File | null
    let partnerId = (formData.get("partnerId") as string | null) || ""

    if (!file) {
      return { success: false, error: "Nenhum arquivo enviado." }
    }
    if (!partnerId) {
      return { success: false, error: "Parceiro não identificado." }
    }

    const activeCtx = await requireActivePartnerContext(partnerId)
    partnerId = activeCtx.partnerId

    const access = await requireAuthorizedPartnerContext(partnerId, "products", "edit")
    partnerId = access.partnerId

    const buffer = await file.arrayBuffer()
    const readResult = await readSpreadsheet(buffer, file.name)

    if (readResult.rows.length === 0) {
      return { success: false, error: "A planilha não possui linhas de dados." }
    }

    const suggested = suggestMapping(readResult.headers, "products", readResult.rows.slice(0, 10))
    const colIndexByField = new Map<string, number>()
    for (const m of suggested) {
      if (m.field && !colIndexByField.has(m.field)) {
        colIndexByField.set(m.field, m.headerIndex)
      }
    }

    const skuIdx = colIndexByField.get("sku")
    const gtinIdx = colIndexByField.get("gtin")
    const stockIdx = colIndexByField.get("stock_quantity")
    const priceIdx = colIndexByField.get("price")
    const promoIdx = colIndexByField.get("promotional_price")

    if (skuIdx === undefined && gtinIdx === undefined) {
      return {
        success: false,
        error:
          "Não encontramos nenhuma coluna de SKU ou Código de Barras (EAN/GTIN). Verifique os cabeçalhos da planilha.",
      }
    }

    if (stockIdx === undefined && priceIdx === undefined && promoIdx === undefined) {
      return {
        success: false,
        error:
          "Não encontramos nenhuma coluna de Estoque ou Preço para atualizar. Verifique os cabeçalhos da planilha.",
      }
    }

    const batchItems: InventoryBatchItemInput[] = []
    const rowMetadata: { rowNumber: number; rawData: Record<string, string> }[] = []

    for (let i = 0; i < readResult.rows.length; i++) {
      const row = readResult.rows[i]
      const rawData: Record<string, string> = {}
      readResult.headers.forEach((h, idx) => {
        rawData[h] = row[idx] ?? ""
      })

      const sku = skuIdx !== undefined ? (row[skuIdx] ?? "").trim() || null : null
      const gtin = gtinIdx !== undefined ? (row[gtinIdx] ?? "").trim() || null : null

      const stockRaw = stockIdx !== undefined ? (row[stockIdx] ?? "").trim() : ""
      const priceRaw = priceIdx !== undefined ? (row[priceIdx] ?? "").trim() : ""
      const promoRaw = promoIdx !== undefined ? (row[promoIdx] ?? "").trim() : ""

      const item: InventoryBatchItemInput = {
        sku,
        gtin,
      }

      if (stockRaw !== "") {
        const parsedStock = parseNumber(stockRaw)
        item.stock_quantity = parsedStock !== null ? Math.floor(parsedStock) : Number.NaN
      }
      if (priceRaw !== "") {
        const parsedPrice = parseNumber(priceRaw)
        item.price = parsedPrice !== null ? parsedPrice : Number.NaN
      }
      if (promoRaw !== "") {
        const parsedPromo = parseNumber(promoRaw)
        item.promotional_price = parsedPromo !== null ? parsedPromo : Number.NaN
      }

      batchItems.push(item)
      rowMetadata.push({ rowNumber: i + 2, rawData })
    }

    let updatedRows = 0
    let unchangedRows = 0
    let notFoundRows = 0
    let errorRows = 0
    const failedRows: FailedRow[] = []

    for (let offset = 0; offset < batchItems.length; offset += MAX_INVENTORY_BATCH_ITEMS) {
      const chunk = batchItems.slice(offset, offset + MAX_INVENTORY_BATCH_ITEMS)
      const syncRes = await syncPartnerInventoryBatch(partnerId, chunk)

      updatedRows += syncRes.updated
      unchangedRows += syncRes.unchanged
      notFoundRows += syncRes.not_found
      errorRows += syncRes.errors

      for (const r of syncRes.results) {
        if (r.status === "error" || r.status === "not_found") {
          const meta = rowMetadata[offset + r.index]
          failedRows.push({
            rowIndex: meta.rowNumber,
            data: meta.rawData,
            errorMessage:
              r.status === "not_found"
                ? `Produto/variação não encontrado para "${r.identifier}".`
                : r.error || "Erro ao atualizar item.",
          })
        }
      }
    }

    revalidateProducts(partnerId)
    revalidatePath("/erp/produtos")

    return {
      success: true,
      result: {
        totalRows: readResult.rows.length,
        updatedRows,
        unchangedRows,
        notFoundRows,
        errorRows,
        durationMs: Date.now() - startedAt,
        headers: readResult.headers,
        failedRows,
      },
    }
  } catch (err: any) {
    console.error("[quickSyncStockPriceSpreadsheetAction]", err)
    return {
      success: false,
      error: err?.message || "Erro ao processar atualização rápida de estoque e preço.",
    }
  }
}
