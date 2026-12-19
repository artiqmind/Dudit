import { getErpRequestContext } from "@/lib/auth/erp-context"
import { checkPermission } from "@/lib/permissions/access"
import { AccessDenied } from "@/components/erp/access-denied"
import AppointmentsPage from "@/components/erp/appointments/AppointmentsPage"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { FadeIn } from "@/components/animations/FadeIn"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { scopeActiveOnly } from "@/lib/supabase/query-helpers"
import { loadSchedulingTeam } from "@/lib/services/scheduling-team"
import { normalizeOpeningHours } from "@/lib/utils/opening-hours"
import { requireAuthorizedCustomerContext } from "@/lib/services/authorized-customer-access"
import { APPOINTMENT_LIST_COLUMNS } from "@/lib/erp/appointment-insights"

export const dynamic = "force-dynamic"

/**
 * SSR catalog loader - fetches team, customers, services and unavailable types
 * in a single parallel batch with ONE auth context.
 * Replaces 4 separate client-side server actions that each did their own auth.
 */
async function loadCatalogs(partnerId: string, storeId?: string | null) {
  const supabase = await getSupabaseServerClient()
  const customerAccess = await requireAuthorizedCustomerContext(partnerId, "view")

  let servicesQuery = scopeActiveOnly(supabase
    .from("services")
    .select("id, name, price, promotional_price, category_id, duration_minutes, buffer_minutes, billing_unit, resources, service_categories!category_id(name)")
    .eq("partner_id", partnerId)
    .eq("is_active", true))

  if (storeId) {
    servicesQuery = servicesQuery.or(`store_id.eq.${storeId},store_id.is.null`)
  }

  // Use America/Sao_Paulo date so SSR never drifts into tomorrow after 21:00 BRT (00:00 UTC),
  // and fetch the full current month grid window so navigating days/weeks/month in the current
  // month is 100% instant (0 network requests).
  const todayBrStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date())
  const [todayY, todayM] = todayBrStr.split("-").map(Number)
  const firstOfMonth = new Date(Date.UTC(todayY, todayM - 1, 1))
  const lastOfMonth = new Date(Date.UTC(todayY, todayM, 0))
  const gridStart = new Date(firstOfMonth)
  gridStart.setUTCDate(gridStart.getUTCDate() - gridStart.getUTCDay())
  const gridEnd = new Date(lastOfMonth)
  gridEnd.setUTCDate(gridEnd.getUTCDate() + (6 - gridEnd.getUTCDay()))
  const initialRangeStart = gridStart.toISOString().slice(0, 10)
  const initialRangeEnd = gridEnd.toISOString().slice(0, 10)

  let appointmentsQuery = supabase
    .from("appointments")
    .select(APPOINTMENT_LIST_COLUMNS)
    .eq("partner_id", partnerId)
    .lte("start_date", initialRangeEnd)
    .or(`end_date.gte.${initialRangeStart},and(end_date.is.null,start_date.gte.${initialRangeStart})`)

  if (storeId) {
    appointmentsQuery = appointmentsQuery.or(`store_id.eq.${storeId},store_id.is.null`)
  }

  const [team, partnerRes, customersRes, servicesRes, unavailableRes, appointmentsRes] = await Promise.all([
    loadSchedulingTeam(partnerId),
    supabase
      .from("partners")
      .select("user_id, stores(id, opening_hours)")
      .eq("id", partnerId)
      .single(),
    customerAccess.admin
      .from("customers")
      .select("id, name, email, phone, image_url")
      .eq("partner_id", partnerId)
      .eq("status", "ativo")
      .order("name", { ascending: true })
      .limit(500),
    servicesQuery.order("name").limit(500),
    supabase
      .from("unavailable_types")
      .select("*")
      .eq("partner_id", partnerId)
      .eq("is_active", true)
      .order("name"),
    appointmentsQuery
      .order("start_date", { ascending: true })
      .order("start_time", { ascending: true })
      .limit(1000),
  ])

  const partner = partnerRes.data

  return {
    team,
    customers: (customersRes.data || []).map((c: any) => ({
      id: c.id,
      name: c.name,
      email: c.email || undefined,
      phone: c.phone || undefined,
      avatar_url: c.image_url || null,
    })),
    services: (servicesRes.data || []).map((s: any) => ({
      id: String(s.id),
      name: String(s.name || ""),
      price: Number(s.price || 0),
      promotional_price: s.promotional_price ? Number(s.promotional_price) : null,
      category_id: s.category_id || null,
      duration: String(Number(s.duration_minutes || 60)),
      bufferMinutes: Number(s.buffer_minutes || 0),
      category: (s as any).service_categories?.name || "Serviços",
      billingUnit: String(s.billing_unit || "per_service"),
      resources: Array.isArray(s.resources) ? s.resources : [],
    })),
    unavailableTypes: unavailableRes.data || [],
    initialAppointments: appointmentsRes.data || [],
    initialRange: {
      startDate: initialRangeStart,
      endDate: initialRangeEnd,
      truncated: (appointmentsRes.data || []).length >= 1000,
    },
    openingHours: (() => {
      const stores = (partner as any)?.stores || []
      const activeStore = storeId ? stores.find((s: any) => s.id === storeId) : null
      const rawHours = activeStore?.opening_hours || stores[0]?.opening_hours || (partner as any)?.opening_hours || null
      return rawHours ? normalizeOpeningHours(rawHours) : null
    })(),
  }
}

export default async function AgendamentosPage() {
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />

  const partnerId = context.partnerId
  const activeStoreId = context.activeStoreId || null

  const { allowed } = await checkPermission(partnerId, "appointments", "view")
  if (!allowed) return <AccessDenied />

  // SSR: single parallel fetch replaces 4 client-side server actions
  const catalogs = await loadCatalogs(partnerId, activeStoreId)

  return (
    <>
      <ERPPageHeader title="Agendamentos" />
      <FadeIn className="p-4">
        <AppointmentsPage
          partnerId={partnerId}
          storeId={activeStoreId}
          initialTeam={catalogs.team}
          initialCustomers={catalogs.customers}
          initialServices={catalogs.services}
          initialUnavailableTypes={catalogs.unavailableTypes}
          initialAppointments={catalogs.initialAppointments}
          initialRange={catalogs.initialRange}
          openingHours={catalogs.openingHours}
        />
      </FadeIn>
    </>
  )
}
