import { redirect } from "next/navigation"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { ImportServicesPage } from "@/components/erp/servicos/ImportServicesPage"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { FadeIn } from "@/components/animations/FadeIn"

export const dynamic = "force-dynamic"

export default async function ImportServicesPageServer() {
  const context = await getErpRequestContext()
  if (!context) redirect("/select-erp")

  return (
    <>
      <ERPPageHeader title="Importar Serviços" />
      <FadeIn className="p-4">
        <ImportServicesPage partnerId={context.partnerId} />
      </FadeIn>
    </>
  )
}
