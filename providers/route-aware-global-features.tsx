"use client"

import type { ReactNode } from "react"
import dynamic from "next/dynamic"
import { usePathname } from "next/navigation"
import { FavoritesProvider } from "@/providers/favorites-provider"
import { MarketplaceBottomMenu } from "@/components/marketplace/MarketplaceBottomMenu"
import { useSupabase } from "@/providers/supabase-provider"

const PushNotificationManager = dynamic(
  () => import("@/components/notifications/PushNotificationManager").then((m) => m.PushNotificationManager),
  { ssr: false }
)

const NON_MARKETPLACE_PREFIXES = [
  "/account",
  "/api",
  "/assinaturas",
  "/auth",
  "/banned",
  "/checkout",
  "/colecoes",
  "/dashboard",
  "/ddt-admin",
  "/entregadores",
  "/erp",
  "/ferramentas",
  "/institucional",
  "/invite",
  "/payment",
  "/pedidos",
  "/perfil",
  "/print",
  "/quote",
  "/sacola",
  "/segmentos",
  "/select-erp",
  "/ajuda",
  "/~offline",
]

// Routes that are not marketplace surfaces but still render marketplace items
// (ItemCard, FavoriteButton) and therefore need the FavoritesProvider.
const FAVORITES_ENABLED_PREFIXES = ["/colecoes"]

const PUSH_DISABLED_PREFIXES = ["/print", "/~offline"]

function matchesPath(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

function isMarketplaceSurface(pathname: string | null): boolean {
  // Keep the provider mounted while Next is resolving the pathname so
  // marketplace components never render without their required context.
  if (pathname === null) return true
  // /colecoes (a própria listagem) renderiza sua barra inferior com "Nova Coleção",
  // então não recebe o menu inferior do marketplace. Já a página de detalhes da
  // coleção (/colecoes/[id]) usa o menu inferior para exibir as ações do dono
  // (Editar/Excluir) em tablet/mobile.
  if (matchesPath(pathname, "/colecoes")) {
    return pathname !== "/colecoes"
  }
  return !NON_MARKETPLACE_PREFIXES.some((prefix) => matchesPath(pathname, prefix))
}

function isFavoritesSurface(pathname: string | null): boolean {
  if (isMarketplaceSurface(pathname)) return true
  if (!pathname) return false
  return FAVORITES_ENABLED_PREFIXES.some((prefix) => matchesPath(pathname, prefix))
}

function isPushEnabledSurface(pathname: string | null): boolean {
  if (!pathname) return false
  return !PUSH_DISABLED_PREFIXES.some((prefix) => matchesPath(pathname, prefix))
}

/**
 * Keeps marketplace-only and authenticated-only client features out of
 * unrelated route trees. LegalConsentBanner intentionally remains outside
 * this gate because it must detect a newly published legal version anywhere
 * an authenticated user is active.
 */
export function RouteAwareGlobalFeatures({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const { user } = useSupabase()
  const marketplaceSurface = isMarketplaceSurface(pathname)
  const favoritesSurface = isFavoritesSurface(pathname)
  const pushEnabledSurface = isPushEnabledSurface(pathname) && Boolean(user)

  const content = favoritesSurface ? (
    <FavoritesProvider>{children}</FavoritesProvider>
  ) : (
    children
  )

  return (
    <>
      {content}
      {marketplaceSurface && <MarketplaceBottomMenu />}
      {pushEnabledSurface && <PushNotificationManager />}
    </>
  )
}
