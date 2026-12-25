import { ERPPageHeader } from "@/components/erp/page-header-state"
import QuotesPage from "@/components/erp/quotes/QuotesPage"
import { checkPermission } from "@/lib/permissions/access"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"

export const dynamic = "force-dynamic"

export default async function QuotesPageServer() {
    // Layout already guarantees auth + valid context
    const context = await getErpRequestContext()
    if (!context) return <AccessDenied />

    const partnerId = context.partnerId
    const activeStoreId = context.activeStoreId || null

    const { allowed } = await checkPermission(partnerId, "quotes", "view")
    if (!allowed) return <AccessDenied />

    return (
        <>
            <ERPPageHeader title="Orçamentos" />
            <FadeIn className="p-4">
                <QuotesPage
                    partnerId={partnerId}
                    storeId={activeStoreId}
                />
            </FadeIn>
        </>
    )
}
