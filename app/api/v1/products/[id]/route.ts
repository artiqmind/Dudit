import { NextResponse, type NextRequest } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { authenticatePublicApiRequest } from "@/lib/services/public-api/auth"
import { invalidateProductCache } from "@/lib/cache/invalidation"

type RouteContext = { params: Promise<{ id: string }> }

/**
 * GET /api/v1/products/:id
 */
export async function GET(request: NextRequest, context: RouteContext) {
  const auth = await authenticatePublicApiRequest(request, "products:read")
  if (!auth.ok) return auth.response

  const { id } = await context.params
  const supabase = createAdminClient()

  const { data: p, error } = await supabase
    .from("products")
    .select(
      `
      id,
      name,
      description,
      sku,
      gtin,
      price,
      promotional_price,
      cost_price,
      stock_quantity,
      stock_reserved,
      status,
      show_in_marketplace,
      images,
      updated_at,
      product_variants (
        id,
        sku,
        variant_name,
        price_adjustment,
        stock_quantity
      )
    `
    )
    .eq("id", id)
    .eq("partner_id", auth.context.partnerId)
    .is("deleted_at", null)
    .maybeSingle()

  if (error) {
    return NextResponse.json({ error: "internal_error", message: "Erro ao consultar produto." }, { status: 500 })
  }
  if (!p) {
    return NextResponse.json({ error: "not_found", message: "Produto não encontrado." }, { status: 404 })
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        id: p.id,
        name: p.name,
        description: p.description ?? null,
        sku: p.sku ?? null,
        gtin: p.gtin ?? null,
        price: Number(p.price ?? 0),
        promotional_price: p.promotional_price === null ? null : Number(p.promotional_price),
        cost_price: p.cost_price === null ? null : Number(p.cost_price),
        stock_quantity: Number(p.stock_quantity ?? 0),
        stock_reserved: Number(p.stock_reserved ?? 0),
        status: p.status,
        show_in_marketplace: Boolean(p.show_in_marketplace),
        images: Array.isArray(p.images) ? p.images : [],
        updated_at: p.updated_at,
        variants: Array.isArray((p as any).product_variants)
          ? (p as any).product_variants.map((v: any) => ({
              id: v.id,
              sku: v.sku ?? null,
              name: v.variant_name ?? null,
              price: v.price_adjustment === null ? null : Number(v.price_adjustment),
              stock_quantity: Number(v.stock_quantity ?? 0),
            }))
          : [],
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  )
}

/**
 * PATCH /api/v1/products/:id
 *
 * Partially updates an existing product owned by the authenticated partner.
 * Requires scope: products:write
 */
export async function PATCH(request: NextRequest, context: RouteContext) {
  const auth = await authenticatePublicApiRequest(request, "products:write")
  if (!auth.ok) return auth.response

  const { id } = await context.params

  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: "invalid_json", message: "Corpo da requisição deve ser um JSON válido." },
      { status: 400 }
    )
  }

  const patch: Record<string, unknown> = {}

  if (body?.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : ""
    if (!name || name.length > 150) {
      return NextResponse.json(
        { error: "invalid_payload", message: "Campo 'name' deve ter entre 1 e 150 caracteres." },
        { status: 400 }
      )
    }
    patch.name = name
  }

  if (body?.description !== undefined) {
    patch.description = typeof body.description === "string" ? body.description.trim() || null : null
  }

  if (body?.sku !== undefined) {
    patch.sku = typeof body.sku === "string" && body.sku.trim() ? body.sku.trim().slice(0, 100) : null
  }

  if (body?.gtin !== undefined || body?.ean !== undefined) {
    const rawGtin = body?.gtin !== undefined ? body.gtin : body.ean
    patch.gtin = typeof rawGtin === "string" && rawGtin.trim() ? rawGtin.trim().slice(0, 64) : null
  }

  if (body?.price !== undefined) {
    const price = Number(body.price)
    if (!Number.isFinite(price) || price < 0) {
      return NextResponse.json({ error: "invalid_payload", message: "Campo 'price' deve ser >= 0." }, { status: 400 })
    }
    patch.price = Math.round(price * 100) / 100
  }

  if (body?.promotional_price !== undefined) {
    if (body.promotional_price === null) {
      patch.promotional_price = null
    } else {
      const promo = Number(body.promotional_price)
      if (!Number.isFinite(promo) || promo < 0) {
        return NextResponse.json(
          { error: "invalid_payload", message: "Campo 'promotional_price' deve ser >= 0 ou null." },
          { status: 400 }
        )
      }
      patch.promotional_price = Math.round(promo * 100) / 100
    }
  }

  if (body?.stock_quantity !== undefined) {
    const stock = Math.floor(Number(body.stock_quantity))
    if (!Number.isFinite(stock) || stock < 0) {
      return NextResponse.json(
        { error: "invalid_payload", message: "Campo 'stock_quantity' deve ser um inteiro >= 0." },
        { status: 400 }
      )
    }
    patch.stock_quantity = stock
  }

  if (body?.status !== undefined) {
    if (!["ativo", "inativo", "rascunho"].includes(body.status)) {
      return NextResponse.json(
        { error: "invalid_payload", message: "Campo 'status' deve ser 'ativo', 'inativo' ou 'rascunho'." },
        { status: 400 }
      )
    }
    patch.status = body.status
  }

  if (body?.show_in_marketplace !== undefined) {
    patch.show_in_marketplace = Boolean(body.show_in_marketplace)
  }

  if (body?.images !== undefined) {
    if (!Array.isArray(body.images)) {
      return NextResponse.json(
        { error: "invalid_payload", message: "Campo 'images' deve ser um array de URLs HTTPS." },
        { status: 400 }
      )
    }
    patch.images = body.images
      .filter((u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u.trim()))
      .map((u: string) => u.trim())
      .slice(0, 10)
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { error: "invalid_payload", message: "Informe ao menos um campo válido para atualizar." },
      { status: 400 }
    )
  }

  const supabase = createAdminClient()
  const { data: updated, error } = await supabase
    .from("products")
    .update(patch)
    .eq("id", id)
    .eq("partner_id", auth.context.partnerId)
    .is("deleted_at", null)
    .select("id, name, sku, gtin, price, promotional_price, stock_quantity, status, show_in_marketplace, updated_at")
    .maybeSingle()

  if (error) {
    console.error("[api/v1/products/:id] Update error:", error)
    return NextResponse.json({ error: "update_failed", message: error.message }, { status: 500 })
  }
  if (!updated) {
    return NextResponse.json({ error: "not_found", message: "Produto não encontrado." }, { status: 404 })
  }

  try {
    await invalidateProductCache(updated.id, auth.context.partnerId, "update", { silent: true })
  } catch {
    // Non-fatal
  }

  return NextResponse.json(
    {
      ok: true,
      data: {
        ...updated,
        price: Number(updated.price ?? 0),
        promotional_price: updated.promotional_price === null ? null : Number(updated.promotional_price),
        stock_quantity: Number(updated.stock_quantity ?? 0),
      },
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  )
}
