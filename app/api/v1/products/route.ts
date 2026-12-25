import { NextResponse, type NextRequest } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { authenticatePublicApiRequest } from "@/lib/services/public-api/auth"

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200

/**
 * GET /api/v1/products
 *
 * Lists the authenticated partner's active products and variants.
 * Query params:
 *   - page (default 1)
 *   - limit (default 50, max 200)
 *   - sku (exact match)
 *   - gtin / ean (exact match)
 *   - updated_since (ISO-8601 timestamp)
 */
export async function GET(request: NextRequest) {
  const auth = await authenticatePublicApiRequest(request, "products:read")
  if (!auth.ok) return auth.response

  const { searchParams } = request.nextUrl
  const page = Math.max(1, Math.floor(Number(searchParams.get("page") || 1)) || 1)
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Math.floor(Number(searchParams.get("limit") || DEFAULT_LIMIT)) || DEFAULT_LIMIT)
  )
  const sku = searchParams.get("sku")?.trim() || null
  const gtin = (searchParams.get("gtin") || searchParams.get("ean"))?.trim() || null
  const updatedSince = searchParams.get("updated_since")?.trim() || null

  if (updatedSince && Number.isNaN(Date.parse(updatedSince))) {
    return NextResponse.json(
      { error: "invalid_query", message: "Parâmetro 'updated_since' deve ser uma data ISO-8601 válida." },
      { status: 400 }
    )
  }

  const from = (page - 1) * limit
  const to = from + limit - 1

  const supabase = createAdminClient()
  let query = supabase
    .from("products")
    .select(
      `
      id,
      name,
      sku,
      gtin,
      price,
      promotional_price,
      stock_quantity,
      stock_reserved,
      status,
      show_in_marketplace,
      updated_at,
      product_variants (
        id,
        sku,
        variant_name,
        price_adjustment,
        stock_quantity
      )
    `,
      { count: "exact" }
    )
    .eq("partner_id", auth.context.partnerId)
    .is("deleted_at", null)
    .order("updated_at", { ascending: false })
    .range(from, to)

  if (sku) query = query.eq("sku", sku)
  if (gtin) query = query.eq("gtin", gtin)
  if (updatedSince) query = query.gte("updated_at", updatedSince)

  const { data, count, error } = await query
  if (error) {
    console.error("[api/v1/products] Query error:", error)
    return NextResponse.json(
      { error: "internal_error", message: "Erro ao listar produtos." },
      { status: 500 }
    )
  }

  const items = (data || []).map((p: any) => ({
    id: p.id,
    name: p.name,
    sku: p.sku ?? null,
    gtin: p.gtin ?? null,
    price: Number(p.price ?? 0),
    promotional_price: p.promotional_price === null ? null : Number(p.promotional_price),
    stock_quantity: Number(p.stock_quantity ?? 0),
    stock_reserved: Number(p.stock_reserved ?? 0),
    status: p.status,
    show_in_marketplace: Boolean(p.show_in_marketplace),
    updated_at: p.updated_at,
    variants: Array.isArray(p.product_variants)
      ? p.product_variants.map((v: any) => ({
          id: v.id,
          sku: v.sku ?? null,
          name: v.variant_name ?? null,
          price: v.price_adjustment === null ? null : Number(v.price_adjustment),
          stock_quantity: Number(v.stock_quantity ?? 0),
        }))
      : [],
  }))

  return NextResponse.json(
    {
      ok: true,
      pagination: {
        page,
        limit,
        total: count ?? items.length,
        has_more: count !== null ? to + 1 < count : items.length === limit,
      },
      data: items,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  )
}
