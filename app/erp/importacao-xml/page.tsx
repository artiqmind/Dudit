import { ERPPageHeader } from "@/components/erp/page-header-state"
import { FadeIn } from "@/components/animations/FadeIn"
import { redirect } from "next/navigation"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { XmlImportPageContent } from "@/components/erp/xml-import/XmlImportPageContent"
import { listImportsAction } from "@/app/actions/erp/xml-import"

export default async function XmlImportPage() {
  const context = await getErpRequestContext()
  if (!context) redirect("/select-erp")

  const [plan, imports] = await Promise.all([
    getPartnerPlan(context.partnerId),
    listImportsAction(context.partnerId, { limit: 10 }),
  ])
  const isFreePlan = plan.slug.toLowerCase() === "free"
  const planGate = isFreePlan ? { requiredPlanSlug: "crescer" as const } : undefined

  return (
    <>
      <ERPPageHeader title="Importar XML" />
      <FadeIn className="p-4">
        <XmlImportPageContent
          partnerId={context.partnerId}
          initialImports={!isFreePlan && imports.success ? imports.imports || [] : []}
          planGate={planGate}
        />
      </FadeIn>
    </>
  )
}
