import { getCurrentUser } from "@/lib/auth/server-user"
import PrintLayout from "@/components/erp/shared/PrintLayout"
import { InvoicePreview } from "@/components/billing/InvoicePreview"
import { buildSubscriptionExecutionReceipt } from "@/lib/billing/subscription-receipt"
import { redirect } from "next/navigation"

export default async function SubscriptionReceiptPrintPage({
    params,
}: {
    params: Promise<{ id: string }>
}) {
    const { id } = await params
    const user = await getCurrentUser()
    if (!user) redirect("/auth/login")

    const receipt = await buildSubscriptionExecutionReceipt(id, user.id)
    if (!receipt) {
        return (
            <div className="p-8 text-center text-red-600">
                Recibo não encontrado ou acesso negado.
            </div>
        )
    }

    return (
        <PrintLayout>
            <InvoicePreview data={receipt} printMode title="Recibo" />
        </PrintLayout>
    )
}
