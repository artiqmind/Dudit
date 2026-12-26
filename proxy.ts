import { NextResponse, type NextRequest } from "next/server"
import { middleware as supabaseMiddleware } from "@/lib/supabase/middleware"

/** Request proxy for security checks and session handling. */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  const rawRef = request.nextUrl.searchParams.get("ref")
  const validRef = rawRef && /^[A-Za-z0-9_-]{4,24}$/.test(rawRef.trim()) ? rawRef.trim().toUpperCase() : null

  const attachRefCookie = (res: NextResponse) => {
    if (validRef) {
      // Impede CDN (Cloudflare) de cachear respostas com ?ref= e remover o Set-Cookie
      res.headers.set("Cache-Control", "private, no-store, no-cache, must-revalidate")
      res.headers.set("CDN-Cache-Control", "no-store")
      res.headers.set("Cloudflare-CDN-Cache-Control", "no-store")
    }
    const existingRef = request.cookies.get("dudit_ref")?.value
    if (validRef && !existingRef) {
      res.cookies.set("dudit_ref", validRef, {
        path: "/",
        maxAge: 60 * 60 * 24 * 30, // 30 dias
        sameSite: "lax",
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
      })
    }
    return res
  }

  const applyBaselineSecurityHeaders = (res: NextResponse) => {
    res.headers.set("X-Content-Type-Options", "nosniff")
    res.headers.set("X-Frame-Options", "DENY")
    res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin")
    res.headers.set("Permissions-Policy", "geolocation=(self), microphone=(), camera=(self), payment=()")
    res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
    res.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups")
    res.headers.set("X-Permitted-Cross-Domain-Policies", "none")
    res.headers.set(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; style-src 'self' 'unsafe-inline' https:; img-src 'self' blob: data: https:; font-src 'self' data: https:; connect-src 'self' https:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none';"
    )
    return res
  }

  // Fast-path health probe: skip CSP string building, UUID generation, and Supabase middleware
  if (path === "/api/health") {
    const res = NextResponse.next()
    res.headers.set("X-Content-Type-Options", "nosniff")
    res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate")
    return res
  }

  // Rota dedicada de captura de indicação (/r/CODIGO) e lookups públicos leves (/api/cep, /api/cnpj):
  // não precisam passar pelo middleware do Supabase (sem sessão/manutenção/roundtrip extra)
  if (path.startsWith("/r/") || path === "/api/cep" || path === "/api/cnpj") {
    return applyBaselineSecurityHeaders(NextResponse.next())
  }

  const isStaticLegalOrHelpPage =
    path.startsWith("/institucional/") ||
    path.startsWith("/ajuda/") ||
    path === "/blog" ||
    path.startsWith("/blog/") ||
    path === "/lancamento" ||
    path.startsWith("/lancamento/")

  if (isStaticLegalOrHelpPage) {
    return applyBaselineSecurityHeaders(attachRefCookie(NextResponse.next()))
  }

  const response = await supabaseMiddleware(request)
  return attachRefCookie(response)
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|monitoring|~offline|manifest\\.webmanifest|sitemap\\.xml|robots\\.txt|llms\\.txt|llms-full\\.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff|woff2|wasm)$).*)",
  ],
}
