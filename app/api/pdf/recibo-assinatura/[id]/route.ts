import { NextRequest } from "next/server"
import { cookies } from "next/headers"
import { requireActiveApiUser } from "@/lib/auth/api-auth"
import { buildSubscriptionExecutionReceipt } from "@/lib/billing/subscription-receipt"
import { generatePdf } from "@/lib/pdf/generator"

interface RouteParams {
    params: Promise<{ id: string }>
}

/**
 * PDF do recibo de uma cobrança de assinatura recorrente do marketplace.
 * A autenticação/escopo é feita pelo próprio builder (o recibo só existe se a
 * execução pertencer ao usuário logado).
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
    const { id } = await params

    const { user, errorResponse } = await requireActiveApiUser()
    if (errorResponse) {
        return errorResponse
    }

    const receipt = await buildSubscriptionExecutionReceipt(id, user.id)
    if (!receipt) {
        return new Response(JSON.stringify({ error: "Recibo não encontrado" }), {
            status: 404,
            headers: { "Content-Type": "application/json" },
        })
    }

    const requestUrl = new URL(request.url)
    const port = process.env.PORT || requestUrl.port || "3000"
    const printUrl = `http://127.0.0.1:${port}/print/recibo-assinatura/${id}`

    const cookieStore = await cookies()
    const allCookies = cookieStore.getAll()

    try {
        const pdfBuffer = await generatePdf(printUrl, allCookies)
        return new Response(new Uint8Array(pdfBuffer), {
            headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": `attachment; filename="recibo-${receipt.invoice_number}.pdf"`,
                "Cache-Control": "no-store, must-revalidate",
            },
        })
    } catch (error: any) {
        console.error(`[PDF Route Error] type=recibo-assinatura id=${id}:`, error)
        return new Response(
            JSON.stringify({
                error: "Falha ao gerar o PDF.",
            }),
            {
                status: 500,
                headers: { "Content-Type": "application/json" },
            },
        )
    }
}
