import SuppliersPage from "@/components/erp/fornecedores/SuppliersPage"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { checkPermission } from "@/lib/permissions/access"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { AccessDenied } from "@/components/erp/access-denied"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { FadeIn } from "@/components/animations/FadeIn"
import { getERPSuppliersPageAction } from "@/app/actions/erp/suppliers"

export default async function SuppliersRoute() {
    const context = await getErpRequestContext()
  if (!context) return <AccessDenied />
  const partnerId = context.partnerId
  const activeStoreId = context.activeStoreId || null

  const [plan, { allowed }, page] = await Promise.all([
    getPartnerPlan(partnerId),
    checkPermission(partnerId, "suppliers", "view"),
    getERPSuppliersPageAction(partnerId, { cursor: null, limit: 40, storeId: activeStoreId || undefined }),
  ])

  const isFreePlan = plan.slug.toLowerCase() === "free"
  const planGate = isFreePlan ? { requiredPlanSlug: "crescer" as const } : undefined

  if (!allowed) return <AccessDenied />
  if (!isFreePlan && !page.success) {
    throw new Error(page.error || "Erro ao carregar fornecedores.")
  }

  return (
    <>
      <ERPPageHeader title="Fornecedores" />
      <FadeIn className="p-4">
        <SuppliersPage
          partnerId={partnerId}
          storeId={activeStoreId}
          initialSuppliers={!isFreePlan ? (page as any).items || [] : []}
          initialNextCursor={!isFreePlan ? (page as any).nextCursor : null}
          initialHasMore={!isFreePlan ? (page as any).hasMore : false}
          planGate={planGate}
        />
      </FadeIn>
    </>
  )
}
