import { getErpRequestContext } from "@/lib/auth/erp-context"
import { listCampaignsAction, listPromotionsAction } from "@/app/actions/shared/promotions"
import PromotionsPage from "@/components/erp/promotions/PromotionsPage"
import { redirect } from "next/navigation"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { FadeIn } from "@/components/animations/FadeIn"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { hasMinimumPlan } from "@/lib/subscription/plan-tier"

export const dynamic = "force-dynamic"
export const revalidate = 0

export default async function PromotionsRoute() {
  const context = await getErpRequestContext()
  if (!context) {
    redirect("/select-erp")
  }
  const partnerId = context.partnerId
  const activeStoreId = context.activeStoreId || null

  const [campaignsResult, promotionsResult, plan] = await Promise.all([
    listCampaignsAction(partnerId, { page: 1, limit: 100, storeId: activeStoreId }),
    listPromotionsAction(partnerId, undefined, activeStoreId),
    getPartnerPlan(partnerId),
  ])

  if (!campaignsResult.success) {
    throw new Error(campaignsResult.error || "Erro ao carregar campanhas")
  }
  if (!promotionsResult.success) {
    throw new Error(promotionsResult.error || "Erro ao carregar promoções")
  }

  const isPlanBlocked = !hasMinimumPlan(plan.slug, "escalar")
  const planGate = isPlanBlocked ? { 
    requiredPlanSlug: "escalar" as const, 
    message: "O acesso a campanhas e promoções requer o plano Escalar ou superior." 
  } : undefined

  return (
    <>
      <ERPPageHeader title="Campanhas e Promoções" />
      <FadeIn className="p-4">
        <PromotionsPage
          partnerId={partnerId}
          initialCampaigns={isPlanBlocked ? [] : (campaignsResult.data || [])}
          initialPromotions={isPlanBlocked ? [] : (promotionsResult.data || [])}
          initialTotal={isPlanBlocked ? 0 : (campaignsResult.total || 0)}
          storeId={activeStoreId}
          planGate={planGate}
        />
      </FadeIn>
    </>
  )
}
