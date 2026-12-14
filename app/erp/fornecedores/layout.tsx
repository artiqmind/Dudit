import { hasBusinessCapability } from "@/lib/auth/authorization"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { AccessDenied } from "@/components/erp/access-denied"

export const dynamic = "force-dynamic"

export default async function SuppliersLayout({ children }: { children: React.ReactNode }) {
    const context = await getErpRequestContext()
    
    if (!context) {
        return <AccessDenied />
    }
    if (context.businessInfo?.mode === "quick") return <AccessDenied />
    const hasAccess = await hasBusinessCapability(context.partnerId, "products")

    if (!hasAccess) {
        return <AccessDenied />
    }

    return <>{children}</>
}
