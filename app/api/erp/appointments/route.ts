import { NextRequest, NextResponse } from "next/server"
import { getCurrentPartnerContext } from "@/lib/auth/partner-context"
import { requireUser, requireStorePermission } from "@/lib/auth/authorization"
import { requirePermission } from "@/lib/permissions/access"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { APPOINTMENT_LIST_COLUMNS } from "@/lib/erp/appointment-insights"

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const MAX_RANGE_DAYS = 120
const QUERY_LIMIT = 1000

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const startDate = searchParams.get("startDate") || ""
    const endDate = searchParams.get("endDate") || ""
    const staffId = searchParams.get("staffId") || null
    const storeIdParam = searchParams.get("storeId") || null

    if (!ISO_DATE_RE.test(startDate) || !ISO_DATE_RE.test(endDate) || startDate > endDate) {
      return NextResponse.json(
        { success: false, error: "Período de agendamento inválido", items: [] },
        { status: 400 }
      )
    }

    const startMs = Date.parse(`${startDate}T00:00:00Z`)
    const endMs = Date.parse(`${endDate}T00:00:00Z`)
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || (endMs - startMs) / 86_400_000 > MAX_RANGE_DAYS) {
      return NextResponse.json(
        { success: false, error: "Intervalo de datas excede o limite permitido", items: [] },
        { status: 400 }
      )
    }

    const user = await requireUser()
    const context = await getCurrentPartnerContext()
    if (!context?.partnerId) {
      return NextResponse.json(
        { success: false, error: "Parceiro não encontrado", items: [] },
        { status: 403 }
      )
    }

    const partnerId = context.partnerId
    const activeStoreId = storeIdParam || context.activeStoreId || null
    if (!activeStoreId) {
      return NextResponse.json(
        { success: false, error: "Loja ativa não encontrada", items: [] },
        { status: 400 }
      )
    }

    // Run partner + store permission checks in parallel (GET never triggers mutation write-lock)
    await Promise.all([
      requirePermission(partnerId, "appointments", "view", user),
      requireStorePermission(activeStoreId, partnerId, "appointments", "view"),
    ])

    const supabase = await getSupabaseServerClient()

    let query = supabase
      .from("appointments")
      .select(APPOINTMENT_LIST_COLUMNS)
      .eq("partner_id", partnerId)
      .lte("start_date", endDate)
      .or(`end_date.gte.${startDate},and(end_date.is.null,start_date.gte.${startDate})`)
      .or(`store_id.eq.${activeStoreId},store_id.is.null`)

    if (staffId) {
      query = query.eq("staff_partner_user_id", staffId)
    }

    const { data, error } = await query
      .order("start_date", { ascending: true })
      .order("start_time", { ascending: true })
      .limit(QUERY_LIMIT)

    if (error) throw error

    const items = data || []
    return NextResponse.json(
      {
        success: true,
        items,
        truncated: items.length >= QUERY_LIMIT,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    )
  } catch (error: any) {
    const status = error?.statusCode === 401 ? 401 : error?.statusCode === 403 ? 403 : 500
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Erro ao buscar agendamentos",
        items: [],
      },
      { status }
    )
  }
}
