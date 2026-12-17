import { NextResponse, type NextRequest } from "next/server"
import { REFERRAL_COOKIE_NAME, normalizeReferralCode } from "@/lib/services/referral.service"

export const dynamic = "force-dynamic"

/**
 * Rota dedicada e nunca cacheada pela CDN para capturar indicações (/r/DUDIT-XXXXXX).
 * Grava o cookie HttpOnly `dudit_ref` (first-touch, 30 dias) e redireciona para a página
 * institucional de vendas preservando `?ref=CODIGO` como fallback client-side.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params
  const validRef = normalizeReferralCode(code)

  const origin = (
    process.env.NEXT_PUBLIC_APP_URL ||
    request.nextUrl.origin ||
    "https://dudit.com.br"
  ).replace(/\/+$/, "")
  const targetUrl = new URL("/institucional/vender", origin)
  if (validRef) {
    targetUrl.searchParams.set("ref", validRef)
  }

  const response = NextResponse.redirect(targetUrl, 307)
  response.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate")
  response.headers.set("CDN-Cache-Control", "no-store")
  response.headers.set("Cloudflare-CDN-Cache-Control", "no-store")

  const existingRef = request.cookies.get(REFERRAL_COOKIE_NAME)?.value
  if (validRef && !existingRef) {
    response.cookies.set(REFERRAL_COOKIE_NAME, validRef, {
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 dias
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
    })
  }

  return response
}
