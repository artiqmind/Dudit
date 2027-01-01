import { ERPPageHeader } from "@/components/erp/page-header-state"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { hasMinimumPlan } from "@/lib/subscription/plan-tier"
import { PlanGatePage } from "@/components/erp/PlanGatePage"
import RecurringSubscriptionsPage from "@/components/erp/recurring/RecurringSubscriptionsPage"
import { canAccessRoute, normalizeToRoutePermissions } from "@/lib/permissions/route-permissions"
import type { PartnerRole } from "@/lib/permissions/types"

export const dynamic = "force-dynamic"
export const revalidate = 0

export default async function RecurringSubscriptionsRoute() {
    const context = await getErpRequestContext()
    if (!context) return <AccessDenied />
    if (context.businessInfo?.mode === "quick" || context.businessInfo?.mode === "desapego") return <AccessDenied />

    const role = (context.role || "DELIVERY") as PartnerRole
    const routePermissions = normalizeToRoutePermissions(role, context.roleId === "owner" ? null : context.permissions)
    if (!canAccessRoute(routePermissions, "recurring_subscriptions")) return <AccessDenied />

    const partnerId = context.partnerId
    const plan = await getPartnerPlan(partnerId)

    if (!hasMinimumPlan(plan.slug, "escalar")) {
        return (
            <PlanGatePage
                title="Assinaturas de Clientes"
                subtitle="Acompanhe as assinaturas ativas, as cobranças recorrentes, o crédito de serviços e as próximas execuções. Disponível exclusivamente no Plano Escalar."
                requiredPlan="escalar"
                preview="recurring-subscriptions"
            />
        )
    }

    return (
        <>
            <ERPPageHeader title="Assinaturas Recorrentes" />
            <FadeIn className="p-4">
                <RecurringSubscriptionsPage partnerId={partnerId} />
            </FadeIn>
        </>
    )
}
