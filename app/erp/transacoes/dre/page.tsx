import { ERPPageHeader } from "@/components/erp/page-header-state"
import { DreView } from "@/components/erp/financial/dre/DreView"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { hasMinimumPlan } from "@/lib/subscription/plan-tier"
import { PlanGatePage } from "@/components/erp/PlanGatePage"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"
import { createAdminClient } from "@/lib/supabase/server"
import { checkPermission } from "@/lib/permissions/access"
import { getDreReport } from "@/lib/services/dre.service"
import { resolveDatePeriodBounds } from "@/lib/utils/filter-date-period"

export const dynamic = "force-dynamic"

export default async function DreRoute() {
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />
  if (context.businessInfo?.mode === "quick") return <AccessDenied />

  const partnerId = context.partnerId
  const admin = createAdminClient()

  const [plan, partnerRes, puRes, allStoresRes] = await Promise.all([
    getPartnerPlan(partnerId),
    admin.from("partners").select("user_id").eq("id", partnerId).maybeSingle(),
    admin.from("partner_users").select("id, role_id").eq("partner_id", partnerId).eq("user_id", context.userId).maybeSingle(),
    admin
      .from("stores")
      .select("id, name")
      .eq("partner_id", partnerId)
      .order("is_headquarters", { ascending: false }),
  ])

  // 1. Verificação do Plano Escalar
  if (!hasMinimumPlan(plan.slug, "escalar")) {
    return (
      <PlanGatePage
        title="DRE Gerencial"
        subtitle="Acompanhe a Demonstração do Resultado do Exercício com margens, EBITDA e lucro líquido em tempo real. Disponível exclusivamente no Plano Escalar."
        requiredPlan="escalar"
        preview="dre"
      />
    )
  }

  const isPartnerOwner = partnerRes.data?.user_id === context.userId

  // 2. Verificação de Permissão + Lojas Acessíveis (em paralelo para não-owners)
  let allowedStoreIds: string[] | null = null
  if (!isPartnerOwner) {
    if (!puRes.data) return <AccessDenied />
    const [{ allowed }, { data: members }] = await Promise.all([
      checkPermission(partnerId, "reports", "export_dre"),
      admin.from("store_members").select("store_id").eq("partner_user_id", puRes.data.id),
    ])
    if (!allowed) return <AccessDenied />

    const memberStoreIds = (members || []).map((m: any) => m.store_id)
    if (memberStoreIds.length === 0) return <AccessDenied />
    allowedStoreIds = memberStoreIds
  }

  const stores = (allStoresRes.data || [])
    .filter((s: { id: string; name: string }) => allowedStoreIds === null || allowedStoreIds.includes(s.id))
    .map((s: { id: string; name: string }) => ({
      id: s.id,
      name: s.name,
    }))

  if (stores.length === 0) {
    return <AccessDenied />
  }

  const activeStoreId = context.activeStoreId && (allowedStoreIds === null || allowedStoreIds.includes(context.activeStoreId))
    ? context.activeStoreId
    : stores[0].id

  const initialBounds = resolveDatePeriodBounds({ presets: ["current_month"], from: "", to: "" })
  const now = new Date()
  const fallbackStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1)).toISOString().slice(0, 10)
  const fallbackEnd = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 1, 0)).toISOString().slice(0, 10)
  const initialStartDate = initialBounds.startYmd || fallbackStart
  const initialEndDate = initialBounds.endYmd || initialBounds.startYmd || fallbackEnd

  const initialReport = await getDreReport({
    partnerId,
    storeId: activeStoreId,
    startDate: initialStartDate,
    endDate: initialEndDate,
    regime: "competencia",
    compareWithPrevious: true,
    allowedStoreIds: null,
  }).catch(() => null)

  return (
    <>
      <ERPPageHeader title="DRE Gerencial" />
      <FadeIn className="p-4">
        <DreView
          partnerId={partnerId}
          stores={stores}
          activeStoreId={activeStoreId}
          initialReport={initialReport}
        />
      </FadeIn>
    </>
  )
}
