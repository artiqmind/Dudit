import { NextResponse, type NextRequest } from "next/server"
import { createAdminClient } from "@/lib/supabase/server"
import { authenticatePublicApiRequest } from "@/lib/services/public-api/auth"

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 100

/**
 * GET /api/v1/orders
 *
 * Lists the authenticated partner's orders with line items (including SKU and GTIN).
 * Query params:
 *   - page (default 1)
 *   - limit (default 50, max 100)
 *   - status / situation (exact match on order situation)
 *   - since (ISO-8601 timestamp on created_at)
 */
export async function GET(request: NextRequest) {
  const auth = await authenticatePublicApiRequest(request, "orders:read")
  if (!auth.ok) return auth.response

  const { searchParams } = request.nextUrl
  const page = Math.max(1, Math.floor(Number(searchParams.get("page") || 1)) || 1)
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Math.floor(Number(searchParams.get("limit") || DEFAULT_LIMIT)) || DEFAULT_LIMIT)
  )
  const statusFilter = (searchParams.get("status") || searchParams.get("situation"))?.trim() || null
  const since = searchParams.get("since")?.trim() || null

  if (since && Number.isNaN(Date.parse(since))) {
    return NextResponse.json(
      { error: "invalid_query", message: "Parâmetro 'since' deve ser uma data ISO-8601 válida." },
      { status: 400 }
    )
  }

  const from = (page - 1) * limit
  const to = from + limit - 1

  const supabase = createAdminClient()
  let query = supabase
    .from("orders")
    .select(
      `
      id,
      order_number,
      situation,
      delivery_status,
      delivery_type,
      payment_method,
      customer_name,
      total_amount,
      paid_amount,
      delivery_fee,
      discount_amount,
      created_at,
      order_items (
        id,
        product_id,
        variant_id,
        product_name,
        product_price,
        quantity,
        subtotal,
        products ( sku, gtin ),
        product_variants ( sku, variant_name )
      )
    `,
      { count: "exact" }
    )
    .eq("partner_id", auth.context.partnerId)
    .order("created_at", { ascending: false })
    .range(from, to)

  if (statusFilter) query = query.eq("situation", statusFilter)
  if (since) query = query.gte("created_at", since)

  const { data, count, error } = await query
  if (error) {
    console.error("[api/v1/orders] Query error:", error)
    return NextResponse.json(
      { error: "internal_error", message: "Erro ao listar pedidos." },
      { status: 500 }
    )
  }

  const orders = (data || []).map((o: any) => ({
    id: o.id,
    order_number: o.order_number,
    situation: o.situation,
    delivery_status: o.delivery_status,
    delivery_type: o.delivery_type,
    payment_method: o.payment_method,
    customer_name: o.customer_name,
    total_amount: Number(o.total_amount ?? 0),
    paid_amount: Number(o.paid_amount ?? 0),
    delivery_fee: Number(o.delivery_fee ?? 0),
    discount_amount: Number(o.discount_amount ?? 0),
    created_at: o.created_at,
    items: Array.isArray(o.order_items)
      ? o.order_items.map((it: any) => {
          const prod = Array.isArray(it.products) ? it.products[0] : it.products
          const variant = Array.isArray(it.product_variants) ? it.product_variants[0] : it.product_variants
          return {
            id: it.id,
            product_id: it.product_id,
            variant_id: it.variant_id,
            name: it.product_name,
            variant_name: variant?.variant_name ?? null,
            sku: variant?.sku ?? prod?.sku ?? null,
            gtin: prod?.gtin ?? null,
            quantity: Number(it.quantity ?? 0),
            unit_price: Number(it.product_price ?? 0),
            subtotal: Number(it.subtotal ?? 0),
          }
        })
      : [],
  }))

  return NextResponse.json(
    {
      ok: true,
      pagination: {
        page,
        limit,
        total: count ?? orders.length,
        has_more: count !== null ? to + 1 < count : orders.length === limit,
      },
      data: orders,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  )
}
