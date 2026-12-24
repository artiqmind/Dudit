import "server-only"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { getAdminClient } from "@/lib/supabase/admin"
import type {
  ColumnMapping,
  PreviewSummary,
  ImportSession,
  ReviewSummary,
  ReviewRow,
  ReviewCellIssue,
  ReviewRowStatus,
} from "./types"
import { validateRows } from "./validators"
import { resolveCategories } from "./category-resolver"
import { resolveSuppliers } from "./supplier-resolver"
import { consolidateProductRows } from "./product-grouper"
import { getRequiredFields } from "./field-registry"
import { validateMappingCompatibility } from "./mapper"

function mapRow(
  row: string[],
  mapping: ColumnMapping[],
): Record<string, string> {
  const result: Record<string, string> = {}

  for (const col of mapping) {
    if (col.field && col.headerIndex < row.length) {
      const value = row[col.headerIndex]?.trim() ?? ""
      if (value) {
        if (result[col.field]) {
          result[col.field] += ", " + value
        } else {
          result[col.field] = value
        }
      }
    }
  }

  return result
}

export async function generatePreview(
  session: ImportSession,
  mapping: ColumnMapping[],
): Promise<PreviewSummary> {
  const { rows, entityType, totalRows, partnerId } = session

  const rawMappedRows = rows.map((row) => mapRow(row, mapping))
  const mappedRows =
    entityType === "products"
      ? consolidateProductRows(rawMappedRows).map((item) => item.row)
      : rawMappedRows
  const effectiveTotalRows = mappedRows.length

  let defaultMarginPercent: number | null = null
  if (entityType === "products" || entityType === "services") {
    try {
      const admin = getAdminClient()
      const { data: partnerData } = await admin
        .from("partners")
        .select("business_info")
        .eq("id", partnerId)
        .single()
      const margin = partnerData?.business_info?.salesSettings?.defaultMarginPercent
      if (typeof margin === "number" && margin > 0) {
        defaultMarginPercent = margin
      }
    } catch {
      // ignore
    }
  }

  const { errors, warnings } = validateRows(mappedRows, entityType, { defaultMarginPercent })

  const errorRowIndices = new Set(errors.map((e) => e.row))
  const warningRowIndices = new Set(warnings.map((w) => w.row))

  let unknownCategories: string[] = []
  let unknownSuppliers: { name: string; rows: number[] }[] = []

  if (entityType === "products") {
    const categoryNames = mappedRows
      .map((r) => r["category"] ?? "")
      .filter(Boolean)
    if (categoryNames.length > 0) {
      const catResult = await resolveCategories(partnerId, categoryNames, "products")
      unknownCategories = catResult.unknown
    }

    const supplierNames = mappedRows
      .map((r) => r["supplier"] ?? "")
      .filter(Boolean)
    if (supplierNames.length > 0) {
      const supResult = await resolveSuppliers(partnerId, supplierNames)
      unknownSuppliers = supResult.unknown
    }
  }

  const duplicateRowIndices = await detectDuplicates(session, mappedRows)
  const validRowsCount = Math.max(0, effectiveTotalRows - errorRowIndices.size - duplicateRowIndices.size)

  const sampleRows = mappedRows.slice(0, 10).map((row) => {
    const sample: Record<string, string> = {}
    for (const col of mapping) {
      if (col.field) {
        sample[col.fieldLabel ?? col.field] = row[col.field] ?? ""
      }
    }
    return sample
  })

  return {
    totalRows: effectiveTotalRows,
    validRows: validRowsCount,
    errorRows: errorRowIndices.size,
    warningRows: warningRowIndices.size,
    duplicateRows: duplicateRowIndices.size,
    errors,
    warnings,
    duplicates: [...duplicateRowIndices].map((rowNum) => {
      const mapped = mappedRows[rowNum - 1] || {}
      const field =
        entityType === "customers"
          ? (mapped["email"] ? "E-mail" : "CPF")
          : "SKU"
      const value =
        mapped["email"] ||
        mapped["cpf"] ||
        mapped["sku"] ||
        ""
      return { row: rowNum, field, value }
    }),
    unknownCategories,
    unknownSuppliers,
    sampleRows,
  }
}

async function detectDuplicates(
  session: ImportSession,
  mappedRows: Record<string, string>[],
): Promise<Set<number>> {
  const duplicates = new Set<number>()
  const supabase = await getSupabaseServerClient()

  if (session.entityType === "products") {
    const skus = mappedRows
      .map((r, i) => ({ sku: r["sku"]?.trim(), index: i }))
      .filter((s): s is { sku: string; index: number } => !!s.sku)

    if (skus.length > 0) {
      const uniqueSkus = [...new Set(skus.map((s) => s.sku))]
      const chunkSize = 200

      for (let i = 0; i < uniqueSkus.length; i += chunkSize) {
        const chunk = uniqueSkus.slice(i, i + chunkSize)
        const { data: existing } = await supabase
          .from("products")
          .select("sku")
          .eq("partner_id", session.partnerId)
          .in("sku", chunk)
          .is("deleted_at", null)
          .neq("status", "deleted")

        if (existing && existing.length > 0) {
          const existingSet = new Set(existing.map((p: any) => String(p.sku || "").trim().toLowerCase()))
          for (const s of skus) {
            if (existingSet.has(s.sku.toLowerCase())) {
              duplicates.add(s.index + 1)
            }
          }
        }
      }
    }
  }

  if (session.entityType === "customers") {
    const customerDb = getAdminClient()
    const emails = mappedRows
      .map((r, i) => ({ email: r["email"]?.trim().toLowerCase(), index: i }))
      .filter((e): e is { email: string; index: number } => !!e.email)

    if (emails.length > 0) {
      const uniqueEmails = [...new Set(emails.map((e) => e.email))]
      const chunkSize = 200

      for (let i = 0; i < uniqueEmails.length; i += chunkSize) {
        const chunk = uniqueEmails.slice(i, i + chunkSize)
        const { data: existing } = await customerDb
          .from("customers")
          .select("email")
          .eq("partner_id", session.partnerId)
          .in("email", chunk)
          .is("deleted_at", null)

        if (existing && existing.length > 0) {
          const existingSet = new Set(existing.map((c: any) => c.email?.toLowerCase()))
          for (const e of emails) {
            if (e.email && existingSet.has(e.email)) {
              duplicates.add(e.index + 1)
            }
          }
        }
      }
    }
  }

  if (session.entityType === "services") {
    const skus = mappedRows
      .map((r, i) => ({ sku: r["sku"]?.trim(), index: i }))
      .filter((s): s is { sku: string; index: number } => !!s.sku)

    if (skus.length > 0) {
      const uniqueSkus = [...new Set(skus.map((s) => s.sku))]
      const chunkSize = 200

      for (let i = 0; i < uniqueSkus.length; i += chunkSize) {
        const chunk = uniqueSkus.slice(i, i + chunkSize)
        const { data: existing } = await supabase
          .from("services")
          .select("sku")
          .eq("partner_id", session.partnerId)
          .in("sku", chunk)
          .is("deleted_at", null)
          .neq("status", "deleted")

        if (existing && existing.length > 0) {
          const existingSet = new Set(existing.map((s: any) => String(s.sku || "").trim().toLowerCase()))
          for (const s of skus) {
            if (existingSet.has(s.sku.toLowerCase())) {
              duplicates.add(s.index + 1)
            }
          }
        }
      }
    }
  }

  return duplicates
}

export async function generateReviewSummary(
  session: ImportSession,
  mapping: ColumnMapping[],
  cellEdits?: Record<number, Record<string, string>>,
  detectedSource?: string | null,
): Promise<ReviewSummary> {
  const { rows, entityType, partnerId } = session

  const rawMappedRows = rows.map((row, rowIndex) => {
    const mapped = mapRow(row, mapping)
    const edits = cellEdits?.[rowIndex]
    if (edits) {
      for (const [k, v] of Object.entries(edits)) {
        const trimmed = v.trim()
        if (trimmed) mapped[k] = trimmed
        else delete mapped[k]
      }
    }
    return mapped
  })

  const consolidatedItems =
    entityType === "products"
      ? consolidateProductRows(rawMappedRows)
      : rawMappedRows.map((row, idx) => ({
          row,
          primaryRowIndex: idx,
          rowIndexes: [idx],
          variants: [],
          isGroupedParent: false,
        }))

  const mappedRows = consolidatedItems.map((item) => item.row)

  let defaultMarginPercent: number | null = null
  if (entityType === "products" || entityType === "services") {
    try {
      const admin = getAdminClient()
      const { data: partnerData } = await admin
        .from("partners")
        .select("business_info")
        .eq("id", partnerId)
        .single()
      const margin = partnerData?.business_info?.salesSettings?.defaultMarginPercent
      if (typeof margin === "number" && margin > 0) {
        defaultMarginPercent = margin
      }
    } catch {
      // ignore
    }
  }

  const { errors, warnings } = validateRows(mappedRows, entityType, { defaultMarginPercent })
  const duplicateRowNumbers = await detectDuplicates(session, mappedRows)

  const issuesByRow = new Map<number, ReviewCellIssue[]>()
  for (const err of errors) {
    const list = issuesByRow.get(err.row) || []
    list.push({
      fieldKey: err.fieldKey || err.field,
      fieldLabel: err.field,
      severity: "error",
      message: err.message,
    })
    issuesByRow.set(err.row, list)
  }
  for (const warn of warnings) {
    const list = issuesByRow.get(warn.row) || []
    list.push({
      fieldKey: warn.fieldKey || warn.field,
      fieldLabel: warn.field,
      severity: "warning",
      message: warn.message,
    })
    issuesByRow.set(warn.row, list)
  }

  // Detect duplicate SKUs / emails within the uploaded file itself
  if (entityType === "products" || entityType === "services") {
    const seenSkus = new Map<string, number>()
    for (let i = 0; i < mappedRows.length; i++) {
      const sku = mappedRows[i]["sku"]?.trim().toLowerCase()
      if (!sku) continue
      const prevRow = seenSkus.get(sku)
      if (prevRow !== undefined) {
        const rowNum = i + 1
        const list = issuesByRow.get(rowNum) || []
        list.push({
          fieldKey: "sku",
          fieldLabel: "SKU",
          severity: "warning",
          message: `SKU repetido na planilha (mesmo código da linha ${prevRow})`,
        })
        issuesByRow.set(rowNum, list)
      } else {
        seenSkus.set(sku, i + 1)
      }
    }
  }

  let validRows = 0
  let updateRows = 0
  let warningRows = 0
  let errorRows = 0

  const reviewRows: ReviewRow[] = consolidatedItems.map((item, idx) => {
    const rowNumber = idx + 1
    const issues = issuesByRow.get(rowNumber) || []
    const hasError = issues.some((i) => i.severity === "error")
    const hasWarning = issues.some((i) => i.severity === "warning")
    const isDuplicate = duplicateRowNumbers.has(rowNumber)

    let status: ReviewRowStatus = "valid"
    if (hasError) {
      status = "error"
      errorRows++
    } else if (hasWarning) {
      status = "warning"
      warningRows++
    } else if (isDuplicate) {
      status = "update"
      updateRows++
    } else {
      validRows++
    }

    const duplicateField = isDuplicate
      ? entityType === "customers"
        ? item.row["email"]
          ? "E-mail"
          : "CPF"
        : "SKU"
      : undefined
    const duplicateValue = isDuplicate
      ? item.row["email"] || item.row["cpf"] || item.row["sku"] || ""
      : undefined

    return {
      id: `review-${item.primaryRowIndex}`,
      rowNumber,
      rowIndex: item.primaryRowIndex,
      rowIndexes: item.rowIndexes,
      status,
      isDuplicate,
      duplicateField,
      duplicateValue,
      values: { ...item.row },
      issues,
      variantCount: item.variants.length > 0 ? item.variants.length : undefined,
    }
  })

  // Decide if column mapping review needs to be shown automatically
  const compatibility = validateMappingCompatibility(mapping, entityType, rows)
  const requiredFields = getRequiredFields(entityType)
  const fieldCounts = new Map<string, number>()
  for (const col of mapping) {
    if (col.field) fieldCounts.set(col.field, (fieldCounts.get(col.field) || 0) + 1)
  }
  const hasDuplicateMapping = Array.from(fieldCounts.values()).some((c) => c > 1)
  const hasLowConfidenceRequired = requiredFields.some((req) => {
    const col = mapping.find((m) => m.field === req)
    return !col || (!detectedSource && col.confidence < 0.65)
  })

  const needsColumnReview =
    compatibility.missingRequired.length > 0 ||
    hasDuplicateMapping ||
    hasLowConfidenceRequired

  return {
    totalRows: reviewRows.length,
    validRows,
    updateRows,
    warningRows,
    errorRows,
    missingRequiredFields: compatibility.missingRequired,
    needsColumnReview,
    defaultMarginPercent,
    rows: reviewRows,
  }
}
