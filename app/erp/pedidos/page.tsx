import { ERPPageHeader } from "@/components/erp/page-header-state"
import OrdersPage from "@/components/erp/orders/OrdersPage"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"
import { can } from "@/lib/permissions/can"
import type { RbacUserLike } from "@/lib/permissions/rbac-types"

export const dynamic = "force-dynamic"

export default async function OrdersPageServer() {
  // Layout already guarantees auth + valid context
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />

  if (!can(context as RbacUserLike, "orders.list")) {
    return <AccessDenied />
  }

  const partnerId = context.partnerId
  const storeId = context.activeStoreId

  return (
    <>
      <ERPPageHeader title="Pedidos" />
      <FadeIn className="p-4">
        <OrdersPage
          partnerId={partnerId}
          initialStoreId={storeId || undefined}
        />
      </FadeIn>
    </>
  )
}
