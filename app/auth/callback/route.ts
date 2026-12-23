import { NextResponse, type NextRequest } from "next/server"
import { createHash } from "crypto"
import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { getAdminClient } from "@/lib/supabase/admin"
import { ensureLegalConsents } from "@/lib/legal/ensure-legal-consents"
import { getSafeRedirectPath } from "@/lib/security/safe-redirect"
import type { EmailOtpType, User } from "@supabase/supabase-js"

// Short-lived (30s) in-memory dedup for one-time auth tokens/codes that JUST
// succeeded, preventing duplicate browser requests / email-client redirects /
// multi-tab races from showing a false "link expired" error while the session
// was actually created moments earlier for the exact same token.
const RECENT_AUTH_TOKEN_TTL_MS = 30_000
const recentAuthTokens = new Map<string, { userId: string; expiresAt: number }>()

function hashCallbackToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex").slice(0, 32)
}

function recordRecentAuthToken(tokenKey: string, userId: string) {
  const now = Date.now()
  for (const [k, v] of recentAuthTokens.entries()) {
    if (v.expiresAt <= now) recentAuthTokens.delete(k)
  }
  recentAuthTokens.set(tokenKey, { userId, expiresAt: now + RECENT_AUTH_TOKEN_TTL_MS })
}

function getRecentAuthTokenUserId(tokenKey: string): string | null {
  const entry = recentAuthTokens.get(tokenKey)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    recentAuthTokens.delete(tokenKey)
    return null
  }
  return entry.userId
}

/**
 * Supabase Auth PKCE and Email Confirmation Callback Route.
 * This route is called by Supabase after a user clicks on an email confirmation
 * link or completes an OAuth login. It exchanges the "code" or "token_hash" parameter for a session
 * and sets auth and context cookies directly on the redirect response.
 */

// Garante que a rota de callback nunca seja cacheada nem pré-carregada pelo browser.
// O Supabase PKCE code é de uso único -- um prefetch duplicado (browser, extensão, etc.)
// chegará com um code já consumido e sem cookies de sessão, causando erro falso.
// `force-dynamic` desativa o cache automático do Next.js nível edge.
export const dynamic = "force-dynamic"
export const revalidate = 0

export async function GET(request: NextRequest) {
  // Never consume one-time OTP/PKCE tokens on browser prefetch/prerender probes.
  const secPurpose = (request.headers.get("sec-purpose") || request.headers.get("purpose") || "").toLowerCase()
  if (secPurpose.includes("prefetch") || secPurpose.includes("prerender")) {
    return new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "private, no-store" },
    })
  }

  const { searchParams } = new URL(request.url)
  const code = searchParams.get("code")
  const token_hash = searchParams.get("token_hash") || searchParams.get("token")
  const type = (searchParams.get("type") as EmailOtpType) || "signup"
  const errorParam = searchParams.get("error")
  const errorDescription = searchParams.get("error_description")

  // NEXT_PUBLIC_APP_URL é a fonte de verdade configurada (hardcoded no .env).
  // Priorizamos ela pra evitar que proxies internos (localhost:8080, containers, etc.)
  // sobreponham o origin com um host interno.
  // request.nextUrl.origin é usado só quando NEXT_PUBLIC_APP_URL estiver vazio.
  const envOrigin = process.env.NEXT_PUBLIC_APP_URL
  const requestOrigin = request.nextUrl.origin
  const origin = envOrigin || requestOrigin || "https://dudit.com.br"

  // Suporta `redirect_to={{ .RedirectTo }}` vindo do template de e-mail com token_hash:
  // extrai `mode` e `next` de uma URL same-origin quando não vierem no topo da query.
  let redirectToMode: string | null = null
  let redirectToNext: string | null = null
  const rawRedirectTo = searchParams.get("redirect_to")
  if (rawRedirectTo) {
    try {
      const parsedRedirectTo = new URL(rawRedirectTo, origin)
      const allowedOrigins = new Set([origin, requestOrigin])
      if (allowedOrigins.has(parsedRedirectTo.origin)) {
        redirectToMode = parsedRedirectTo.searchParams.get("mode")
        redirectToNext = parsedRedirectTo.searchParams.get("next")
        if (!redirectToNext && parsedRedirectTo.pathname !== "/auth/callback" && parsedRedirectTo.pathname !== "/") {
          redirectToNext = `${parsedRedirectTo.pathname}${parsedRedirectTo.search}`
        }
      }
    } catch {
      // Ignora redirect_to malformado e usa fallback seguro abaixo
    }
  }

  const next = getSafeRedirectPath(searchParams.get("next") || redirectToNext)
  const requestedAuthMode = searchParams.get("mode") || redirectToMode
  const authMode = requestedAuthMode === "partner" || requestedAuthMode === "signup" || requestedAuthMode === "login"
    ? requestedAuthMode
    : "login"

  if (process.env.NODE_ENV === "development") {
    console.log("[AUTH CALLBACK] origin resolution:", { envOrigin, requestOrigin, final: origin })
  }

  if (errorParam) {
    console.error("[AUTH CALLBACK] Error param received from provider:", errorParam, errorDescription)
    const loginUrl = new URL(`${origin}/auth/login`)
    loginUrl.searchParams.set("mode", authMode)
    loginUrl.searchParams.set("next", next)
    loginUrl.searchParams.set("error", errorDescription || errorParam)
    return NextResponse.redirect(
      loginUrl
    )
  }

  const cookieStore = await cookies()
  const redirectResponse = NextResponse.redirect(`${origin}${next}`)

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error("[AUTH CALLBACK] Missing Supabase environment variables")
    return NextResponse.redirect(`${origin}/auth/login?mode=${authMode}&error=${encodeURIComponent("Erro de configuração do servidor.")}`)
  }

  // Cria o cliente Supabase vinculando os cookies diretamente à resposta do redirecionamento
  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options)
          redirectResponse.cookies.set(name, value, options)
        })
      },
    },
  })

  let authSuccess = false
  let authUser: User | null = null
  const rawOneTimeToken = token_hash || code || ""
  const tokenKey = rawOneTimeToken ? hashCallbackToken(rawOneTimeToken) : ""

  if (token_hash) {
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    })
    if (error) {
      console.error("[AUTH CALLBACK] verifyOtp error:", error.message)
      if (type !== "email") {
        const { data: retryData, error: retryError } = await supabase.auth.verifyOtp({
          type: "email",
          token_hash,
        })
        if (!retryError) {
          authSuccess = true
          authUser = retryData.user
        } else {
          console.error("[AUTH CALLBACK] verifyOtp fallback error:", retryError.message)
        }
      }
    } else {
      authSuccess = true
      authUser = data.user
    }
  } else if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) {
      // A session already in the browser does not prove that this one-time code
      // was valid. In particular, never turn an expired signup link into a
      // successful login as whichever account happened to be signed in before.
      console.warn("[AUTH CALLBACK] exchangeCodeForSession failed:", error.message)
    } else {
      authSuccess = true
      authUser = data.user
    }
  }

  if (authSuccess) {
    if (tokenKey && authUser?.id) {
      recordRecentAuthToken(tokenKey, authUser.id)
      redirectResponse.cookies.set("dudit_cb_dedup", `${tokenKey}:${authUser.id}`, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/auth/callback",
        maxAge: 60,
      })
    }

    // Sempre limpa cookies de contexto ERP/loja da sessão anterior antes de
    // definir os da nova conta, evitando herança entre contas diferentes.
    redirectResponse.cookies.delete("active_partner_id")
    redirectResponse.cookies.delete("active_store_id")

    try {
      if (authUser?.id) {
        const metadata = (authUser.user_metadata ?? {}) as Record<string, unknown>
        const fullName =
          (typeof metadata.full_name === "string" && metadata.full_name.trim()) ||
          (typeof metadata.name === "string" && metadata.name.trim()) ||
          authUser.email?.split("@")[0] ||
          ""
        const admin = getAdminClient()

        // Safety net: ensure user_profiles exists even when DB trigger doesn't run
        const profilePayload: Record<string, unknown> = {
          user_id: authUser.id,
          full_name: fullName,
          pending_partner_registration: false,
        }

        const provider = (authUser.app_metadata?.provider as string) || undefined
        const [profileResult, , partnerResult] = await Promise.all([
          admin.from("user_profiles").upsert(profilePayload, { onConflict: "user_id" }),
          ensureLegalConsents(authUser.id, provider === "google" ? "oauth" : "signup"),
          admin
            .from("partners")
            .select("id, is_active, erp_disabled, suspended_at, stores(id, is_headquarters, is_active, suspended_at)")
            .eq("user_id", authUser.id)
            .maybeSingle(),
        ])

        if (profileResult.error) {
          console.error("[AUTH CALLBACK] Failed to ensure user_profiles:", {
            userId: authUser.id,
            code: profileResult.error.code,
            message: profileResult.error.message,
          })
        }

        // Se o usuário for parceiro, ativa os cookies de contexto para entrar no ERP de imediato
        const partner = partnerResult.data

        if (partner && partner.is_active && !partner.erp_disabled && !partner.suspended_at) {
          redirectResponse.cookies.set("active_partner_id", partner.id, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: 60 * 60 * 24 * 30, // 30 dias
          })

          const activeStores = (partner.stores || []).filter((s: any) => s.is_active && !s.suspended_at)
          const hqStore = activeStores.find((s: any) => s.is_headquarters) || activeStores[0]
          if (hqStore?.id) {
            redirectResponse.cookies.set("active_store_id", hqStore.id, {
              httpOnly: true,
              secure: process.env.NODE_ENV === "production",
              sameSite: "lax",
              path: "/",
              maxAge: 60 * 60 * 24 * 30,
            })
          }
        }
      }
    } catch (postAuthErr) {
      console.error("[AUTH CALLBACK] Post-auth setup warning:", postAuthErr)
    }

    // Limpa cookies antigos de geolocalização da sessão anterior
    redirectResponse.cookies.set("dudit_city", "", { maxAge: 0, path: "/" })
    redirectResponse.cookies.set("dudit_state", "", { maxAge: 0, path: "/" })
    redirectResponse.headers.set("Cache-Control", "private, no-store")
    redirectResponse.headers.set("CDN-Cache-Control", "no-store")

    return redirectResponse
  }

  // Se este EXATO token_hash/code acabou de ser consumido com sucesso nos últimos
  // segundos (ex.: segunda requisição do navegador, scanner do cliente de e-mail ou
  // outra aba sincronizando sessão) e a sessão ativa pertence ao MESMO usuário,
  // redireciona normalmente em vez de mostrar falso erro de "link expirado".
  if (tokenKey) {
    const recentUserId = getRecentAuthTokenUserId(tokenKey)
    const dedupCookie = cookieStore.get("dudit_cb_dedup")?.value || ""
    const cookieMatchesToken = dedupCookie.startsWith(`${tokenKey}:`)
    const expectedUserId = recentUserId || (cookieMatchesToken ? dedupCookie.slice(tokenKey.length + 1) : null)

    if (expectedUserId) {
      const { data: currentSessionUser } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }))
      if (currentSessionUser?.user?.id && currentSessionUser.user.id === expectedUserId) {
        redirectResponse.headers.set("Cache-Control", "private, no-store")
        redirectResponse.headers.set("CDN-Cache-Control", "no-store")
        return redirectResponse
      }
    }
  }

  // Falha na autenticação ou código/token ausente/expirado
  const failureResponse = NextResponse.redirect(
    `${origin}/auth/login?mode=${authMode}&next=${encodeURIComponent(next)}&error=${encodeURIComponent("Este link de e-mail é inválido ou expirou. Solicite um novo link e tente novamente.")}`
  )
  failureResponse.headers.set("Cache-Control", "private, no-store")
  failureResponse.headers.set("CDN-Cache-Control", "no-store")
  return failureResponse
}
