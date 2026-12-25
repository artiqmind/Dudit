import "server-only"

import { createAdminClient } from "@/lib/supabase/server"
import { invalidateProductsBatchCache } from "@/lib/cache/invalidation"
import type {
  InventoryBatchItemInput,
  InventoryBatchItemResult,
  InventoryBatchSyncResult,
} from "./types"

export const MAX_INVENTORY_BATCH_ITEMS = 500

interface ProductRow {
  id: string
  sku: string | null
  gtin: string | null
  price: number
  promotional_price: number | null
  stock_quantity: number
}

interface VariantRow {
  id: string
  product_id: string
  sku: string | null
  price_adjustment: number | null
  stock_quantity: number
}

function normalizeCode(val: string | null | undefined): string | null {
  if (typeof val !== "string") return null
  const trimmed = val.trim()
  return trimmed.length > 0 ? trimmed : null
}

function normalizeKey(val: string): string {
  return val.trim().toLowerCase()
}

function parseNonNegativeInt(val: unknown): { provided: boolean; valid: boolean; value?: number } {
  if (val === undefined) return { provided: false, valid: true }
  if (val === null) return { provided: false, valid: true }
  const num = Number(val)
  if (!Number.isFinite(num) || num < 0) return { provided: true, valid: false }
  return { provided: true, valid: true, value: Math.floor(num) }
}

function parseNonNegativeMoney(
  val: unknown,
  allowNull = false
): { provided: boolean; valid: boolean; value?: number | null } {
  if (val === undefined) return { provided: false, valid: true }
  if (val === null) {
    return allowNull ? { provided: true, valid: true, value: null } : { provided: false, valid: true }
  }
  const num = Number(val)
  if (!Number.isFinite(num) || num < 0) return { provided: true, valid: false }
  return { provided: true, valid: true, value: Math.round(num * 100) / 100 }
}

/**
 * Updates stock quantities and/or prices in batch for a partner's catalog.
 * Matches variants (by variant_id or sku) and products (by product_id, sku, or gtin/ean).
 * Never overwrites product names, descriptions, or images.
 */
export async function syncPartnerInventoryBatch(
  partnerId: string,
  items: InventoryBatchItemInput[]
): Promise<InventoryBatchSyncResult> {
  if (items.length === 0) {
    return { total: 0, updated: 0, unchanged: 0, not_found: 0, errors: 0, results: [] }
  }

  const supabase = createAdminClient()

  // Load partner's active products and variants once for fast O(1) in-memory matching
  const { data: productRows, error: prodErr } = await supabase
    .from("products")
    .select("id, sku, gtin, price, promotional_price, stock_quantity")
    .eq("partner_id", partnerId)
    .is("deleted_at", null)

  if (prodErr) {
    throw new Error(`Falha ao carregar catálogo do parceiro: ${prodErr.message}`)
  }

  const products = (productRows || []) as ProductRow[]
  const productIds = products.map((p) => p.id)

  const productById = new Map<string, ProductRow>()
  const productBySku = new Map<string, ProductRow>()
  const productByGtin = new Map<string, ProductRow>()

  for (const p of products) {
    productById.set(p.id, p)
    if (p.sku) productBySku.set(normalizeKey(p.sku), p)
    if (p.gtin) productByGtin.set(normalizeKey(p.gtin), p)
  }

  const variantById = new Map<string, VariantRow>()
  const variantBySku = new Map<string, VariantRow>()
  const variantsByProductId = new Map<string, VariantRow[]>()

  if (productIds.length > 0) {
    // Chunk IN queries for very large catalogs
    const CHUNK = 500
    for (let i = 0; i < productIds.length; i += CHUNK) {
      const slice = productIds.slice(i, i + CHUNK)
      const { data: variantRows } = await supabase
        .from("product_variants")
        .select("id, product_id, sku, price_adjustment, stock_quantity")
        .in("product_id", slice)

      for (const v of (variantRows || []) as VariantRow[]) {
        variantById.set(v.id, v)
        if (v.sku) variantBySku.set(normalizeKey(v.sku), v)
        const list = variantsByProductId.get(v.product_id) || []
        list.push(v)
        variantsByProductId.set(v.product_id, list)
      }
    }
  }

  const results: InventoryBatchItemResult[] = []
  const touchedProductIds = new Set<string>()
  const parentsNeedingStockRecalc = new Set<string>()

  let updated = 0
  let unchanged = 0
  let notFound = 0
  let errors = 0

  for (let index = 0; index < items.length; index++) {
    const raw = items[index]
    const variantId = normalizeCode(raw?.variant_id)
    const productId = normalizeCode(raw?.product_id)
    const sku = normalizeCode(raw?.sku)
    const gtin = normalizeCode(raw?.gtin ?? raw?.ean)
    const identifier = variantId || productId || sku || gtin || `item[${index}]`

    if (!variantId && !productId && !sku && !gtin) {
      errors++
      results.push({
        index,
        identifier,
        status: "error",
        error: "Informe ao menos um identificador: sku, gtin/ean, product_id ou variant_id.",
      })
      continue
    }

    const stockParsed = parseNonNegativeInt(raw.stock_quantity)
    const priceParsed = parseNonNegativeMoney(raw.price, false)
    const promoParsed = parseNonNegativeMoney(raw.promotional_price, true)

    if (!stockParsed.valid) {
      errors++
      results.push({
        index,
        identifier,
        status: "error",
        error: "Campo 'stock_quantity' deve ser um número inteiro maior ou igual a 0.",
      })
      continue
    }
    if (!priceParsed.valid) {
      errors++
      results.push({
        index,
        identifier,
        status: "error",
        error: "Campo 'price' deve ser um número maior ou igual a 0.",
      })
      continue
    }
    if (!promoParsed.valid) {
      errors++
      results.push({
        index,
        identifier,
        status: "error",
        error: "Campo 'promotional_price' deve ser um número maior ou igual a 0 ou null.",
      })
      continue
    }
    if (!stockParsed.provided && !priceParsed.provided && !promoParsed.provided) {
      errors++
      results.push({
        index,
        identifier,
        status: "error",
        error: "Informe ao menos um campo para atualizar: stock_quantity, price ou promotional_price.",
      })
      continue
    }

    // 1. Try matching a variant first (explicit variant_id, or sku when no explicit product_id)
    let matchedVariant: VariantRow | undefined
    if (variantId) {
      matchedVariant = variantById.get(variantId)
    } else if (!productId && sku) {
      matchedVariant = variantBySku.get(normalizeKey(sku))
    }

    if (matchedVariant) {
      const patch: Record<string, unknown> = {}
      const changes: InventoryBatchItemResult["changes"] = {}

      if (stockParsed.provided && stockParsed.value !== matchedVariant.stock_quantity) {
        patch.stock_quantity = stockParsed.value
        changes.stock_quantity = stockParsed.value
      }
      if (
        priceParsed.provided &&
        typeof priceParsed.value === "number" &&
        priceParsed.value !== Number(matchedVariant.price_adjustment ?? 0)
      ) {
        patch.price_adjustment = priceParsed.value
        changes.price = priceParsed.value
      }

      if (Object.keys(patch).length === 0) {
        unchanged++
        results.push({
          index,
          identifier,
          status: "unchanged",
          target_type: "variant",
          product_id: matchedVariant.product_id,
          variant_id: matchedVariant.id,
          sku: matchedVariant.sku,
        })
        continue
      }

      const { error: updErr } = await supabase
        .from("product_variants")
        .update(patch)
        .eq("id", matchedVariant.id)
        .eq("product_id", matchedVariant.product_id)

      if (updErr) {
        errors++
        results.push({
          index,
          identifier,
          status: "error",
          target_type: "variant",
          product_id: matchedVariant.product_id,
          variant_id: matchedVariant.id,
          error: updErr.message,
        })
        continue
      }

      // Update in-memory snapshot for accurate parent recalculation & duplicate rows in same batch
      if (typeof patch.stock_quantity === "number") {
        matchedVariant.stock_quantity = patch.stock_quantity
        parentsNeedingStockRecalc.add(matchedVariant.product_id)
      }
      if (typeof patch.price_adjustment === "number") {
        matchedVariant.price_adjustment = patch.price_adjustment
      }

      touchedProductIds.add(matchedVariant.product_id)
      updated++
      results.push({
        index,
        identifier,
        status: "updated",
        target_type: "variant",
        product_id: matchedVariant.product_id,
        variant_id: matchedVariant.id,
        sku: matchedVariant.sku,
        changes,
      })
      continue
    }

    // 2. Match a product (by product_id, sku, or gtin/ean)
    const matchedProduct =
      (productId ? productById.get(productId) : undefined) ||
      (sku ? productBySku.get(normalizeKey(sku)) : undefined) ||
      (gtin ? productByGtin.get(normalizeKey(gtin)) : undefined)

    if (!matchedProduct) {
      notFound++
      results.push({
        index,
        identifier,
        status: "not_found",
      })
      continue
    }

    const patch: Record<string, unknown> = {}
    const changes: InventoryBatchItemResult["changes"] = {}

    if (stockParsed.provided && stockParsed.value !== matchedProduct.stock_quantity) {
      patch.stock_quantity = stockParsed.value
      changes.stock_quantity = stockParsed.value
    }
    if (
      priceParsed.provided &&
      typeof priceParsed.value === "number" &&
      priceParsed.value !== Number(matchedProduct.price)
    ) {
      patch.price = priceParsed.value
      changes.price = priceParsed.value
    }
    if (promoParsed.provided) {
      const currentPromo =
        matchedProduct.promotional_price === null ? null : Number(matchedProduct.promotional_price)
      if (promoParsed.value !== currentPromo) {
        patch.promotional_price = promoParsed.value
        changes.promotional_price = promoParsed.value
      }
    }

    if (Object.keys(patch).length === 0) {
      unchanged++
      results.push({
        index,
        identifier,
        status: "unchanged",
        target_type: "product",
        product_id: matchedProduct.id,
        sku: matchedProduct.sku,
        gtin: matchedProduct.gtin,
      })
      continue
    }

    const { error: updErr } = await supabase
      .from("products")
      .update(patch)
      .eq("id", matchedProduct.id)
      .eq("partner_id", partnerId)

    if (updErr) {
      errors++
      results.push({
        index,
        identifier,
        status: "error",
        target_type: "product",
        product_id: matchedProduct.id,
        error: updErr.message,
      })
      continue
    }

    if (typeof patch.stock_quantity === "number") matchedProduct.stock_quantity = patch.stock_quantity
    if (typeof patch.price === "number") matchedProduct.price = patch.price
    if ("promotional_price" in patch) {
      matchedProduct.promotional_price = patch.promotional_price as number | null
    }

    touchedProductIds.add(matchedProduct.id)
    updated++
    results.push({
      index,
      identifier,
      status: "updated",
      target_type: "product",
      product_id: matchedProduct.id,
      sku: matchedProduct.sku,
      gtin: matchedProduct.gtin,
      changes,
    })
  }

  // Recalculate parent product stock_quantity whenever variants were updated
  for (const parentId of parentsNeedingStockRecalc) {
    const siblings = variantsByProductId.get(parentId) || []
    if (siblings.length > 0) {
      const totalStock = siblings.reduce((sum, v) => sum + Math.max(0, Number(v.stock_quantity || 0)), 0)
      await supabase
        .from("products")
        .update({ stock_quantity: totalStock })
        .eq("id", parentId)
        .eq("partner_id", partnerId)
    }
  }

  if (touchedProductIds.size > 0) {
    try {
      await invalidateProductsBatchCache(Array.from(touchedProductIds), partnerId)
    } catch (cacheErr) {
      console.error("[public-api] Failed to invalidate product cache:", cacheErr)
    }
  }

  return {
    total: items.length,
    updated,
    unchanged,
    not_found: notFound,
    errors,
    results,
  }
}
