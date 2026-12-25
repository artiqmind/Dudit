import { ERPPageHeader } from "@/components/erp/page-header-state"
import ProductsPage from "@/components/erp/product/ProductsPage"
import { DinoNationalTipWidget } from "@/components/erp/DinoNationalTipWidget"
import { FadeIn } from "@/components/animations/FadeIn"
import { AccessDenied } from "@/components/erp/access-denied"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { traceRequestPhase } from "@/lib/observability/request-trace"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { hasSuperFreteAccess } from "@/lib/services/addon.service"

export const dynamic = "force-dynamic"

export default async function ProductsPageServer() {
    const pageStartedAt = performance.now()
    const contextStartedAt = performance.now()
    const context = await getErpRequestContext()
    await traceRequestPhase("erp.products.context", contextStartedAt, { resolved: Boolean(context) })
    if (!context) {
        await traceRequestPhase("erp.products.total", pageStartedAt, { authorized: false })
        return <AccessDenied />
    }
    const partnerId = context.partnerId

    const plan = await getPartnerPlan(partnerId).catch(() => null)
    const planSlug = plan?.slug || "free"
    const superFreteAccess =
        planSlug === "escalar"
            ? true
            : await hasSuperFreteAccess(partnerId, planSlug).catch(() => false)

    await traceRequestPhase("erp.products.total", pageStartedAt, {
        authorized: true,
        success: true,
        mode: "client-cache",
    })

    return (
        <>
            <ERPPageHeader title="Produtos" />
            <FadeIn className="p-4">
                <ProductsPage
                    partnerId={partnerId}
                    suppliers={[]}
                />
            </FadeIn>
            {!superFreteAccess && (planSlug === "free" || planSlug === "crescer") && (
                <DinoNationalTipWidget
                    planSlug={planSlug}
                    hasSuperFreteAccess={superFreteAccess}
                />
            )}
        </>
    )
}

