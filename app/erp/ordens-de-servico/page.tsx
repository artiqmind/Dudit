import { ERPPageHeader } from "@/components/erp/page-header-state"
import { checkPermission } from "@/lib/permissions/access"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"
import ServiceOrdersPage from "@/components/erp/service-orders/ServiceOrdersPage"

export const dynamic = "force-dynamic"

export default async function ServiceOrdersPageServer() {
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />

  const partnerId = context.partnerId
  const activeStoreId = context.activeStoreId || null

  const { allowed } = await checkPermission(partnerId, "service_orders", "view")
  if (!allowed) return <AccessDenied />

  return (
    <>
      <ERPPageHeader title="Ordens de Serviço" />
      <FadeIn className="p-4">
        <ServiceOrdersPage
          partnerId={partnerId}
          storeId={activeStoreId}
        />
      </FadeIn>
    </>
  )
}
