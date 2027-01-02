import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { getCurrentUser } from "@/lib/auth/authorization"
import { getMarketplaceHomeSessionData } from "@/lib/data/user"
import { getCityCouponAndCashbackStoresAction } from "@/app/actions/marketplace/city-offers"
import { resolveCityAndStateFromSlug } from "@/app/actions/marketplace/products"
import { ESTADO_MAP } from "@/components/marketplace/explorar-constants"
import { isValidCitySlug } from "@/lib/validation/city"
import MarketplaceHeader from "@/components/marketplace/MarketplaceHeader"
import MarketplaceFooter from "@/components/marketplace/MarketplaceFooter"
import { CouponsPageClient } from "@/components/marketplace/CouponsPageClient"

function isValidLocationSlug(slug: string): boolean {
  if (!slug) return false
  if (slug === "brasil") return true
  if (slug.startsWith("estado-")) {
    const uf = slug.replace("estado-", "").toLowerCase()
    return Boolean(ESTADO_MAP[uf])
  }
  return isValidCitySlug(slug)
}

function formatFallbackCityLabel(slug: string): string {
  if (slug === "brasil") return "Brasil"
  if (slug.startsWith("estado-")) {
    const uf = slug.replace("estado-", "").toLowerCase()
    return ESTADO_MAP[uf] || uf.toUpperCase()
  }
  const match = slug.match(/^(.+)-([a-z]{2})$/i)
  if (match) {
    const city = match[1]
      .split("-")
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
      .join(" ")
    return `${city} - ${match[2].toUpperCase()}`
  }
  return slug
}

async function resolveLocationLabel(citySlug?: string): Promise<string | null> {
  if (!citySlug || citySlug === "brasil") return null
  if (citySlug.startsWith("estado-")) {
    const uf = citySlug.replace("estado-", "").toLowerCase()
    return ESTADO_MAP[uf] || uf.toUpperCase()
  }
  try {
    const resolved = await resolveCityAndStateFromSlug(citySlug)
    if (resolved?.city && resolved?.state) {
      return `${resolved.city} - ${resolved.state}`
    }
    if (resolved?.city) return resolved.city
  } catch {
    // Fallback to slug formatting
  }
  return formatFallbackCityLabel(citySlug)
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug?: string[] }>
}): Promise<Metadata> {
  const { slug } = await params
  if (slug && slug.length > 1) {
    return { title: "Página não encontrada", robots: { index: false, follow: false } }
  }

  const citySlug = slug?.[0]
  if (citySlug && !isValidLocationSlug(citySlug)) {
    return { title: "Página não encontrada", robots: { index: false, follow: false } }
  }

  const cityLabel = await resolveLocationLabel(citySlug)
  const title = cityLabel
    ? `Cupons e Cashback em ${cityLabel} | Dudit`
    : "Cupons e Cashback | Dudit"
  const description = cityLabel
    ? `Encontre cupons de desconto e cashback ativos nas lojas de ${cityLabel} na Dudit.`
    : "Encontre cupons de desconto e cashback ativos nas lojas perto de você na Dudit."

  return {
    title,
    description,
    alternates: {
      canonical: citySlug
        ? `https://dudit.com.br/cupons/${citySlug}`
        : "https://dudit.com.br/cupons",
    },
  }
}

export default async function CuponsPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>
}) {
  const { slug } = await params
  if (slug && slug.length > 1) {
    notFound()
  }

  const citySlug = slug?.[0]
  if (citySlug && !isValidLocationSlug(citySlug)) {
    notFound()
  }

  const user = await getCurrentUser()
  const [sessionData, offersResult, cityLabel] = await Promise.all([
    user ? getMarketplaceHomeSessionData(user.id) : Promise.resolve(null),
    getCityCouponAndCashbackStoresAction({
      citySlug: citySlug || null,
      limit: 60,
    }),
    resolveLocationLabel(citySlug),
  ])

  const userProfile = sessionData?.profile
    ? {
        full_name: sessionData.profile.full_name,
        street: sessionData.profile.street || null,
        number: sessionData.profile.number || null,
        zip_code: sessionData.profile.zip_code || null,
        city: sessionData.profile.city || null,
        state: sessionData.profile.state || null,
        latitude: sessionData.profile.latitude ?? null,
        longitude: sessionData.profile.longitude ?? null,
        address: sessionData.profile.city
          ? `${sessionData.profile.city} - ${sessionData.profile.state}`
          : null,
      }
    : null

  const cartCount = sessionData?.cartCount || 0

  return (
    <div className="flex flex-col min-h-screen bg-white dark:bg-dark-surface transition-colors duration-300">
      <MarketplaceHeader
        simpleTitle={cityLabel ? `Cupons em ${cityLabel}` : "Cupons e Cashback"}
        userProfile={userProfile}
        cartCount={cartCount}
      />

      <main className="flex-1 w-full flex flex-col">
        <CouponsPageClient
          items={offersResult.items || []}
          cityLabel={cityLabel}
          citySlug={citySlug || null}
        />
      </main>

      <MarketplaceFooter />
    </div>
  )
}
