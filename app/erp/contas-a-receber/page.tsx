import { ERPPageHeader } from "@/components/erp/page-header-state"
import { TransactionsPage } from "@/components/erp/transactions"
import { checkPermission } from "@/lib/permissions/access"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { PlanGatePage } from "@/components/erp/PlanGatePage"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"

export const dynamic = "force-dynamic"

export default async function FinancialRecebimentosRoute() {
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
        title="Contas a Receber"
        subtitle="Gerencie suas contas a receber e receitas do negócio. Disponível nos planos Crescer e Escalar."
        requiredPlan="crescer"
        preview="receivables"
      />
    )
  }

  return (
    <>
      <ERPPageHeader title="Contas a receber" />
      <FadeIn className="p-4">
        <TransactionsPage
          partnerId={partnerId}
          storeId={activeStoreId}
          deferMetadata
          forcedTab="A receber"
          pageTitle="Contas a receber"
          pageSubtitle="Receitas, valores a receber e cobranças pendentes."
        />
      </FadeIn>
    </>
  )
}
