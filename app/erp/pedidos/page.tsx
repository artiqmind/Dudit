import { ERPPageHeader } from "@/components/erp/page-header-state"
import OrdersPage from "@/components/erp/orders/OrdersPage"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { AccessDenied } from "@/components/erp/access-denied"
import { FadeIn } from "@/components/animations/FadeIn"
import { getERPOrdersPageAction } from "@/app/actions/erp/orders"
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

  const page = await getERPOrdersPageAction(partnerId, { cursor: null, limit: 40, storeId: storeId || undefined })
  if (!page.success) {
    throw new Error(page.error || "Erro ao carregar pedidos.")
  }

  return (
    <>
      <ERPPageHeader title="Pedidos" />
      <FadeIn className="p-4">
        <OrdersPage
          orders={page.items || []}
          initialNextCursor={page.nextCursor}
          initialHasMore={page.hasMore}
          partnerId={partnerId}
          initialStoreId={storeId || undefined}
        />
      </FadeIn>
    </>
  )
}
