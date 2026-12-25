import { ERPPageHeader } from "@/components/erp/page-header-state"
import StockMovementPageContent from "@/components/erp/stock-movements/StockMovementPage"
import { FadeIn } from "@/components/animations/FadeIn"
import { redirect } from "next/navigation"
import { getErpRequestContext } from "@/lib/auth/erp-context"

export default async function StockMovementsPage() {
  // Layout already guarantees auth + valid context - just read cached data
  const context = await getErpRequestContext()
  if (!context) redirect("/select-erp")

  const { partnerId, activeStoreId } = context
  const storeId = activeStoreId || undefined

  return (
    <>
      <ERPPageHeader title="Movimentação de Estoque" />
      <FadeIn className="p-4">
        <StockMovementPageContent
          partnerId={partnerId}
          storeId={storeId}
        />
      </FadeIn>
    </>
  )
}
