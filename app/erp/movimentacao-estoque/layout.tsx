import { hasBusinessCapability, requireMinimumPlan } from "@/lib/auth/authorization"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { AccessDenied } from "@/components/erp/access-denied"

export const dynamic = "force-dynamic"

export default async function StockMovementsLayout({ children }: { children: React.ReactNode }) {
    const context = await getErpRequestContext()
    
    if (!context) {
        return <AccessDenied />
    }
    if (context.businessInfo?.mode === "quick") return <AccessDenied />

    try {
        const [hasAccess] = await Promise.all([
            hasBusinessCapability(context.partnerId, "products"),
            requireMinimumPlan(context.partnerId, "crescer"),
        ])
        if (!hasAccess) {
            return <AccessDenied />
        }
    } catch {
        return <AccessDenied />
    }

    return <>{children}</>
}
