// Server component for Returns & Exchanges ERP page
import { ERPPageHeader } from "@/components/erp/page-header-state"
import ReturnsPage from "@/components/erp/returns/ReturnsPage"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { getReturnRequestsPageAction } from "@/app/actions/erp/returns"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"
import { can } from "@/lib/permissions/can"
import type { RbacUserLike } from "@/lib/permissions/rbac-types"

export const dynamic = "force-dynamic"

export default async function ReturnsPageServer() {
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />

  const { partnerId, roleId, activeStoreId } = context

  if (!can(context as RbacUserLike, "orders.view") && !can(context as RbacUserLike, "orders.can_refund")) {
    return <AccessDenied />
  }

  const [plan, returnsRes] = await Promise.all([
    getPartnerPlan(partnerId),
    getReturnRequestsPageAction(partnerId, { cursor: null, limit: 100 }),
  ])
  const isFreePlan = plan.slug.toLowerCase() === "free"
  const planGate = isFreePlan ? { requiredPlanSlug: "crescer" as const } : undefined
  const initialReturns = !isFreePlan && returnsRes.success ? returnsRes.items : undefined
  const initialNextCursor = !isFreePlan && returnsRes.success ? returnsRes.nextCursor : null
  const initialHasMore = !isFreePlan && returnsRes.success ? returnsRes.hasMore : false

  return (
    <>
      <ERPPageHeader title="Trocas e Devoluções" />
      <FadeIn className="p-4">
        <ReturnsPage
          partnerId={partnerId}
          roleId={roleId}
          storeId={activeStoreId || undefined}
          planGate={planGate}
          initialReturns={initialReturns}
          initialNextCursor={initialNextCursor}
          initialHasMore={initialHasMore}
        />
      </FadeIn>
    </>
  )
}
