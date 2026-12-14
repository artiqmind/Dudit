import { Suspense } from "react"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { normalizeToRoutePermissions } from "@/lib/permissions/route-permissions"
import { canAccessRoute } from "@/lib/permissions/route-permissions"
import type { PartnerRole } from "@/lib/permissions/types"
import { requireMinimumPlan } from "@/lib/auth/authorization"
import CommissionPage from "@/components/erp/produtividade/CommissionPage"
import { getSellersCommissionOverviewAction } from "@/app/actions/erp/produtividade"
import { SkeletonLoader } from "@/components/reusable"

export const dynamic = "force-dynamic"

export default async function ProdutividadeComissoesPage() {
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />
  const partnerId = context.partnerId
  const role = (context.role || "DELIVERY") as PartnerRole
  const routePermissions = normalizeToRoutePermissions(role, context.roleId === "owner" ? null : context.permissions)
  if (!canAccessRoute(routePermissions, "productivity_commissions")) return <AccessDenied />

  try {
    await requireMinimumPlan(partnerId, "crescer")
  } catch {
    return <AccessDenied />
  }

  return (
    <>
      <ERPPageHeader title="Comissões" />
      <FadeIn className="p-4">
        <Suspense
          fallback={
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <SkeletonLoader className="h-28 rounded-2xl" />
                <SkeletonLoader className="h-28 rounded-2xl" />
                <SkeletonLoader className="h-28 rounded-2xl" />
              </div>
              <SkeletonLoader className="h-64 rounded-2xl" />
            </div>
          }
        >
          <CommissionContent partnerId={partnerId} />
        </Suspense>
      </FadeIn>
    </>
  )
}

async function CommissionContent({ partnerId }: { partnerId: string }) {
  const overviewRes = await getSellersCommissionOverviewAction(partnerId)
  const overview = overviewRes.success && overviewRes.overview
    ? overviewRes.overview
    : {
        totalPending: 0,
        totalPaid: 0,
        totalGeneral: 0,
        goalBonuses: 0,
        estimatedCommission: 0,
        sellers: [],
      }

  return <CommissionPage partnerId={partnerId} overview={overview} />
}
