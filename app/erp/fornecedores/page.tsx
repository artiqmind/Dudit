import SuppliersPage from "@/components/erp/fornecedores/SuppliersPage"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { checkPermission } from "@/lib/permissions/access"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { AccessDenied } from "@/components/erp/access-denied"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { FadeIn } from "@/components/animations/FadeIn"

export default async function SuppliersRoute() {
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />
  const partnerId = context.partnerId
  const activeStoreId = context.activeStoreId || null

  const [plan, { allowed }] = await Promise.all([
    getPartnerPlan(partnerId),
    checkPermission(partnerId, "suppliers", "view"),
  ])

  const isFreePlan = plan.slug.toLowerCase() === "free"
  const planGate = isFreePlan ? { requiredPlanSlug: "crescer" as const } : undefined

  if (!allowed) return <AccessDenied />

  return (
    <>
      <ERPPageHeader title="Fornecedores" />
      <FadeIn className="p-4">
        <SuppliersPage
          partnerId={partnerId}
          storeId={activeStoreId}
          initialSuppliers={isFreePlan ? [] : undefined}
          planGate={planGate}
        />
      </FadeIn>
    </>
  )
}
