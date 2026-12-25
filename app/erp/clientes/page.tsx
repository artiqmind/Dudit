import CustomersPage from "@/components/erp/clientes/CustomersPage"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { checkPermission } from "@/lib/permissions/access"
import { AccessDenied } from "@/components/erp/access-denied"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { FadeIn } from "@/components/animations/FadeIn"
import { can } from "@/lib/permissions/can"
import type { RbacUserLike } from "@/lib/permissions/rbac-types"

export default async function CustomersRoute() {
  const context = await getErpRequestContext()
  if (!context) return <AccessDenied />

  if (!can(context as RbacUserLike, "customers.list")) {
    return <AccessDenied />
  }

  const partnerId = context.partnerId
  const { allowed } = await checkPermission(partnerId, "customers", "view")

  if (!allowed) return <AccessDenied />

  return (
    <>
      <ERPPageHeader title="Clientes" />
      <FadeIn className="p-4">
        <CustomersPage partnerId={partnerId} />
      </FadeIn>
    </>
  )
}
