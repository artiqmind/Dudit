import { cache } from "react"
import { notFound, permanentRedirect } from "next/navigation"
import type { Metadata } from 'next'
import { ProductDetailsPageClient } from "@/components/marketplace/ProductDetailsPage"
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld"
import {
  getMarketplaceProduct,
  getProductVariants,
  getProductReviews,
  getProductSoldCount,
} from "@/app/actions/marketplace/products"
import { getProductUrl } from "@/lib/utils/url-generator"
import { getCurrentUser } from "@/lib/auth/authorization"
import { getMarketplaceHomeSessionData } from "@/lib/data/user"
import { resolveMarketplaceCapabilities } from "@/lib/marketplace-capabilities"
import { getSponsoredAdsForSlot } from "@/app/actions/marketplace/ads"
import { listActivePromotionsForMarketplaceAction } from "@/app/actions/shared/promotions"
import { getPartnerDeliveryConfigAction } from "@/app/actions/shared/delivery"
import { getCachedAddresses } from "@/app/actions/shared/addresses"
import { checkCanUserBuyFromStoreAction } from "@/app/actions/marketplace/cart-extensions"
import { buildProductSeo } from "@/lib/seo/catalog-seo"

import MarketplaceFooter from "@/components/marketplace/MarketplaceFooter"

export const dynamic = 'force-dynamic'
export const dynamicParams = true

// Deduplica entre generateMetadata() e ProductDetailsPage() na mesma requisição RSC.
const getProductCached = cache((id: string) => getMarketplaceProduct(id))
const getVariantsCached = cache((productId: string) => getProductVariants(productId))

export async function generateMetadata({ params }: { params: Promise<{ slug: string; cidadeUf: string; id: string }> }): Promise<Metadata> {
  const { id } = await params
  const product = await getProductCached(id)

  if (!product) {
    return {
      title: 'Produto não encontrado',
      robots: { index: false, follow: true },
    }
  }

  const p = Array.isArray(product.partners) ? product.partners[0] : product.partners
  const storeObj = Array.isArray(product.stores) ? product.stores[0] : product.stores
  const address = p?.addresses?.[0] || storeObj?.addresses?.[0] || p?.address || storeObj?.address || p || {}
  const city = address?.city || product.store_city || storeObj?.city || "Brasil"

  const productUrl = `https://dudit.com.br${getProductUrl(product)}`
  const variants = await getVariantsCached(product.id)
  const minPrice = variants && variants.length > 0
    ? Math.min(...variants.map((v: any) => v.price))
    : product.price

  const { metadata } = buildProductSeo({
    product,
    city,
    productUrl,
    minPrice,
    variants: variants || [],
  })

  return metadata
}
export default async function ProductDetailsPage({
  params,
}: {
  params: Promise<{ slug: string; cidadeUf: string; id: string }>
}) {
  const { id, slug: currentSlug, cidadeUf: currentCidadeUf } = await params

  // Start user session chain in parallel with product lookup (no sequential waterfall)
  const userSessionPromise = getCurrentUser()
    .then(async (u) => {
      if (!u) return { user: null, sessionData: null, addresses: undefined as any[] | undefined }
      const [sessionData, addresses] = await Promise.all([
        getMarketplaceHomeSessionData(u.id),
        getCachedAddresses(u.id, "user").catch(() => []),
      ])
      return { user: u, sessionData, addresses }
    })
    .catch(() => ({ user: null, sessionData: null, addresses: undefined as any[] | undefined }))

  const product = await getProductCached(id)

  if (!product) {
    notFound()
  }

  const storeId = product.store_id || null

  // --- MÁGICA DE SEO (Canonical Redirect) ---
  const correctUrl = getProductUrl(product)
  const currentPath = `/${currentCidadeUf}/${currentSlug}/p/${id}`

  // Bugfix: Evita downgrade de slug informativo para 'vitrine' genérico (ou 'brasil')
  // Se a URL atual já tem uma cidade e o sistema quer mandar para o genérico, ignoramos o redirect.
  const isCurrentlyDetailed = currentCidadeUf !== 'vitrine' && currentCidadeUf !== 'brasil'
  const isNewOneGeneric = correctUrl.startsWith('/vitrine/') || correctUrl.startsWith('/brasil/')

  if (currentPath !== correctUrl && !(isCurrentlyDetailed && isNewOneGeneric)) {
    permanentRedirect(correctUrl)
  }
  // ------------------------------------------

  const pRaw = Array.isArray(product.partners) ? product.partners[0] : product.partners
  const partnerOwnerUserId: string | undefined = pRaw?.user_id ?? undefined

  // 2. Fetch variants + reviews + sold count + capabilities + user session + detail ads + promotions + delivery config + canBuy in parallel
  const [userSession, variants, reviews, soldCount, capabilities, detailAds, initialPromotions, initialDeliveryConfig, initialCanBuy] = await Promise.all([
    userSessionPromise,
    getVariantsCached(product.id),
    getProductReviews(product.id, storeId),
    getProductSoldCount(product.id),
    product.partner_id
      ? resolveMarketplaceCapabilities(product.partner_id, { storeId: product.store_id || null })
      : Promise.resolve(null),
    getSponsoredAdsForSlot("detail", {
      lat: null,
      lng: null,
      citySlug: currentCidadeUf,
      city: null,
      state: currentCidadeUf.split("-").pop()?.toUpperCase() ?? null,
    }).catch(() => []),
    product.partner_id
      ? listActivePromotionsForMarketplaceAction(product.partner_id, null, storeId).catch(() => [])
      : Promise.resolve([]),
    product.partner_id
      ? getPartnerDeliveryConfigAction(product.partner_id, storeId).catch(() => null)
      : Promise.resolve(null),
    product.partner_id
      ? checkCanUserBuyFromStoreAction(product.partner_id, storeId, partnerOwnerUserId).catch(() => undefined)
      : Promise.resolve(undefined),
  ])

  const user = userSession.user
  const sessionData = userSession.sessionData
  const userProfile = sessionData?.profile ? {
    full_name: sessionData.profile.full_name,
    address: sessionData.profile.city ? `${sessionData.profile.city} - ${sessionData.profile.state}` : null,
    street: sessionData.profile.street || null,
    number: sessionData.profile.number || null,
    zip_code: sessionData.profile.zip_code || null,
    latitude: sessionData.profile.latitude,
    longitude: sessionData.profile.longitude,
    city: sessionData.profile.city,
    state: sessionData.profile.state,
    avatar_url: sessionData.profile.avatar_url || null,
  } : null
  const cartCount = sessionData?.cartCount || 0

  const detailAd = detailAds[0] ?? null

  // Lógica de Preço Mínimo para Variante
  const minPrice = variants && variants.length > 0
    ? Math.min(...variants.map((v: any) => v.price))
    : product.price;

  const p = Array.isArray(product.partners) ? product.partners[0] : product.partners
  const storeObj = Array.isArray(product.stores) ? product.stores[0] : product.stores
  const address = p?.addresses?.[0] || storeObj?.addresses?.[0] || p?.address || storeObj?.address || p || {}
  const city = address?.city || product.store_city || storeObj?.city || "Brasil"

  const productFullUrl = `https://dudit.com.br${correctUrl}`

  const { schemaJsonLd } = buildProductSeo({
    product,
    city,
    productUrl: productFullUrl,
    minPrice,
    reviews: reviews || [],
    variants: variants || [],
  })

  const exploreLocationSlug = currentCidadeUf && currentCidadeUf !== "vitrine"
    ? currentCidadeUf
    : "brasil"

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://dudit.com.br" },
      { "@type": "ListItem", position: 2, name: city, item: `https://dudit.com.br/explorar/${exploreLocationSlug}` },
      { "@type": "ListItem", position: 3, name: product.name, item: productFullUrl },
    ],
  }

  return (
    <div className="bg-white min-h-screen font-sans text-brand-dark flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(schemaJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(breadcrumbJsonLd) }}
      />

      <ProductDetailsPageClient
        product={product}
        variants={variants || []}
        reviews={reviews || []}
        currentUserId={user?.id || null}
        userProfile={userProfile}
        cartCount={cartCount}
        sponsoredAd={detailAd}
        soldCount={soldCount}
        checkoutOpen={capabilities ? capabilities.checkoutOpen : true}
        ordersLimitReached={capabilities?.ordersLimitReached ?? false}
        whatsappPhone={capabilities?.whatsappPhone ?? null}
        orderFlow={capabilities?.baseOrderFlow ?? "dudit"}
        initialPromotions={initialPromotions}
        initialDeliveryConfig={initialDeliveryConfig}
        initialCanBuy={user ? initialCanBuy : undefined}
        initialUserAddresses={userSession.addresses}
      />

      <MarketplaceFooter />
    </div>
  )
}
