import { NextResponse, type NextRequest } from "next/server"

export const dynamic = "force-dynamic"

/**
 * Compatibilidade para links antigos de /api/dossie/[orderId].
 * Redireciona para o documento A4 oficial em /print/resumo-pedido/[orderId].
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const { orderId } = await context.params
  const mode = request.nextUrl.searchParams.get("mode")
  const target = new URL(`/print/resumo-pedido/${encodeURIComponent(orderId)}`, request.url)
  if (mode === "buyer" || mode === "seller") {
    target.searchParams.set("mode", mode)
  }
  return NextResponse.redirect(target)
}
