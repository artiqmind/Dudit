import { ERPPageHeader } from "@/components/erp/page-header-state"
import ServicesPage from "@/components/erp/servicos/ServicesPage"
import { FadeIn } from "@/components/animations/FadeIn"
import { AccessDenied } from "@/components/erp/access-denied"
import { getErpRequestContext } from "@/lib/auth/erp-context"

export const dynamic = "force-dynamic"

export default async function ServicesPageServer() {
    const context = await getErpRequestContext()
    if (!context) return <AccessDenied />
    const partnerId = context.partnerId

    return (
        <>
            <ERPPageHeader title="Catálogo de Serviços" />
            <FadeIn className="p-4">
                <ServicesPage partnerId={partnerId} />
            </FadeIn>
        </>
    )
}
