import { NextResponse, type NextRequest } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { authenticatePublicApiRequest } from "@/lib/services/public-api/auth"
import { invalidateProductCache } from "@/lib/cache/invalidation"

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

/**
 * POST /api/v1/products
 *
 * Creates a new product (and optional variants) for the authenticated partner.
 * Requires scope: products:write
 */
export async function POST(request: NextRequest) {
  const auth = await authenticatePublicApiRequest(request, "products:write")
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

  const name = typeof body?.name === "string" ? body.name.trim() : ""
  if (!name || name.length > 150) {
    return NextResponse.json(
      { error: "invalid_payload", message: "Campo 'name' é obrigatório (máx. 150 caracteres)." },
      { status: 400 }
    )
  }

  const price = Number(body?.price)
  if (!Number.isFinite(price) || price < 0) {
    return NextResponse.json(
      { error: "invalid_payload", message: "Campo 'price' é obrigatório e deve ser >= 0." },
      { status: 400 }
    )
  }

  const stockQuantity =
    body?.stock_quantity === undefined || body?.stock_quantity === null
      ? 0
      : Math.floor(Number(body.stock_quantity))
  if (!Number.isFinite(stockQuantity) || stockQuantity < 0) {
    return NextResponse.json(
      { error: "invalid_payload", message: "Campo 'stock_quantity' deve ser um inteiro >= 0." },
      { status: 400 }
    )
  }

  const promotionalPrice =
    body?.promotional_price === undefined || body?.promotional_price === null
      ? null
      : Number(body.promotional_price)
  if (promotionalPrice !== null && (!Number.isFinite(promotionalPrice) || promotionalPrice < 0)) {
    return NextResponse.json(
      { error: "invalid_payload", message: "Campo 'promotional_price' deve ser >= 0 ou null." },
      { status: 400 }
    )
  }

  const costPrice =
    body?.cost_price === undefined || body?.cost_price === null ? null : Number(body.cost_price)
  if (costPrice !== null && (!Number.isFinite(costPrice) || costPrice < 0)) {
    return NextResponse.json(
      { error: "invalid_payload", message: "Campo 'cost_price' deve ser >= 0 ou null." },
      { status: 400 }
    )
  }

  const sku = typeof body?.sku === "string" && body.sku.trim() ? body.sku.trim().slice(0, 100) : null
  const gtin =
    typeof (body?.gtin ?? body?.ean) === "string" && String(body.gtin ?? body.ean).trim()
      ? String(body.gtin ?? body.ean).trim().slice(0, 64)
      : null
  const description = typeof body?.description === "string" ? body.description.trim() || null : null
  const status = ["ativo", "inativo", "rascunho"].includes(body?.status) ? body.status : "ativo"
  const showInMarketplace = body?.show_in_marketplace !== false

  const images = Array.isArray(body?.images)
    ? body.images
        .filter((u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
        .map((u: string) => u.trim())
        .slice(0, 10)
    : []

  const supabase = createAdminClient()

  // Resolve store_id (use provided store_id if owned by partner, else partner's first store)
  let storeId: string | null = null
  if (typeof body?.store_id === "string" && body.store_id.trim()) {
    const { data: ownedStore } = await supabase
      .from("stores")
      .select("id")
      .eq("id", body.store_id.trim())
      .eq("partner_id", auth.context.partnerId)
      .maybeSingle()
    if (!ownedStore) {
      return NextResponse.json(
        { error: "invalid_store", message: "store_id não pertence a este parceiro." },
        { status: 400 }
      )
    }
    storeId = ownedStore.id
  } else {
    const { data: firstStore } = await supabase
      .from("stores")
      .select("id")
      .eq("partner_id", auth.context.partnerId)
      .limit(1)
      .maybeSingle()
    storeId = firstStore?.id ?? null
  }

  const rawVariants = Array.isArray(body?.variants) ? body.variants : []
  const computedStock =
    rawVariants.length > 0 && stockQuantity === 0
      ? rawVariants.reduce((sum: number, v: any) => sum + Math.max(0, Math.floor(Number(v?.stock_quantity) || 0)), 0)
      : stockQuantity

  const { data: created, error: insertErr } = await supabase
    .from("products")
    .insert({
      partner_id: auth.context.partnerId,
      store_id: storeId,
      name,
      sku,
      gtin,
      description,
      price: Math.round(price * 100) / 100,
      promotional_price: promotionalPrice === null ? null : Math.round(promotionalPrice * 100) / 100,
      cost_price: costPrice === null ? null : Math.round(costPrice * 100) / 100,
      stock_quantity: computedStock,
      status,
      show_in_marketplace: showInMarketplace,
      condition: typeof body?.condition === "string" && body.condition.trim() ? body.condition.trim() : "Novo",
      unit: typeof body?.unit === "string" && body.unit.trim() ? body.unit.trim() : "UN",
      product_type: "Físico",
      images,
    })
    .select("id, name, sku, gtin, price, promotional_price, stock_quantity, status, show_in_marketplace, created_at")
    .single()

  if (insertErr || !created) {
    console.error("[api/v1/products] Insert error:", insertErr)
    return NextResponse.json(
      { error: "create_failed", message: insertErr?.message || "Erro ao criar produto." },
      { status: 500 }
    )
  }

  let createdVariants: any[] = []
  if (rawVariants.length > 0) {
    const variantRows = rawVariants
      .slice(0, 100)
      .map((v: any) => ({
        product_id: created.id,
        variant_name: typeof v?.name === "string" && v.name.trim() ? v.name.trim().slice(0, 120) : "Padrão",
        sku: typeof v?.sku === "string" && v.sku.trim() ? v.sku.trim().slice(0, 100) : null,
        price_adjustment:
          v?.price !== undefined && v?.price !== null && Number.isFinite(Number(v.price))
            ? Math.round(Number(v.price) * 100) / 100
            : Math.round(price * 100) / 100,
        stock_quantity: Math.max(0, Math.floor(Number(v?.stock_quantity) || 0)),
        is_active: true,
      }))

    const { data: vData } = await supabase
      .from("product_variants")
      .insert(variantRows)
      .select("id, sku, variant_name, price_adjustment, stock_quantity")

    createdVariants = (vData || []).map((v: any) => ({
      id: v.id,
      sku: v.sku ?? null,
      name: v.variant_name ?? null,
      price: v.price_adjustment === null ? null : Number(v.price_adjustment),
      stock_quantity: Number(v.stock_quantity ?? 0),
    }))
  }

  try {
    await invalidateProductCache(created.id, auth.context.partnerId, "create", { silent: true })
  } catch {
    // Non-fatal
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        ...created,
        price: Number(created.price ?? 0),
        promotional_price: created.promotional_price === null ? null : Number(created.promotional_price),
        stock_quantity: Number(created.stock_quantity ?? 0),
        variants: createdVariants,
      },
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  )
}
