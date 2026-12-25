import { NextResponse, type NextRequest } from "next/server"
import { authenticatePublicApiRequest } from "@/lib/services/public-api/auth"
import {
  MAX_INVENTORY_BATCH_ITEMS,
  syncPartnerInventoryBatch,
} from "@/lib/services/public-api/inventory-sync"
import type { InventoryBatchItemInput } from "@/lib/services/public-api/types"

/**
 * POST /api/v1/inventory/batch
 *
 * Updates stock quantities and/or prices in batch for the authenticated partner.
 * Matches variants (variant_id, sku) and products (product_id, sku, gtin/ean).
 *
 * Body: { items: Array<{ sku?, gtin?, ean?, product_id?, variant_id?, stock_quantity?, price?, promotional_price? }> }
 */
export async function POST(request: NextRequest) {
  const auth = await authenticatePublicApiRequest(request, "inventory:write")
  if (!auth.ok) return auth.response

  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: "invalid_json", message: "Corpo da requisição deve ser um JSON válido." },
      { status: 400 }
    )
  }

  const items: unknown = body?.items
  if (!Array.isArray(items) || items.length === 0) {
    return NextResponse.json(
      {
        error: "invalid_payload",
        message: "Envie um array 'items' não vazio com os produtos a atualizar.",
      },
      { status: 400 }
    )
  }

  if (items.length > MAX_INVENTORY_BATCH_ITEMS) {
    return NextResponse.json(
      {
        error: "batch_too_large",
        message: `Máximo de ${MAX_INVENTORY_BATCH_ITEMS} itens por requisição.`,
      },
      { status: 400 }
    )
  }

  try {
    const summary = await syncPartnerInventoryBatch(
      auth.context.partnerId,
      items as InventoryBatchItemInput[]
    )

    return NextResponse.json(
      {
        ok: true,
        ...summary,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    )
  } catch (err) {
    console.error("[api/v1/inventory/batch] Unexpected error:", err)
    return NextResponse.json(
      {
        error: "internal_error",
        message: "Erro interno ao sincronizar estoque.",
      },
      { status: 500 }
    )
  }
}
