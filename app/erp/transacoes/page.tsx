import { ERPPageHeader } from "@/components/erp/page-header-state"
import { TransactionsPage } from "@/components/erp/transactions"
import { checkPermission } from "@/lib/permissions/access"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { PlanGatePage } from "@/components/erp/PlanGatePage"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"

export const dynamic = "force-dynamic"

export default async function FinancialTransactionsRoute() {
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />
  if (context.businessInfo?.mode === "quick") return <AccessDenied />

  const partnerId = context.partnerId
  const activeStoreId = context.activeStoreId || null
  const [{ allowed }, plan] = await Promise.all([
    checkPermission(partnerId, "financial", "view"),
    getPartnerPlan(partnerId),
  ])

  if (!allowed) return <AccessDenied />
  if (plan.slug.toLowerCase() === "free") {
    return (
      <PlanGatePage
        title="Movimentações Financeiras"
        subtitle="Acompanhe todas as movimentações financeiras do seu negócio. Disponível nos planos Crescer e Escalar."
        requiredPlan="crescer"
        preview="transactions"
      />
    )
  }

  return (
    <>
      <ERPPageHeader title="Movimentações" />
      <FadeIn className="p-4">
        <TransactionsPage
          partnerId={partnerId}
          storeId={activeStoreId}
          deferMetadata
          forcedTab="Transações"
          pageTitle="Movimentações"
          pageSubtitle="Extrato financeiro com todas as movimentações realizadas."
        />
      </FadeIn>
    </>
  )
}
