import { Suspense } from "react"
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld"
import { ExplorarPageClient } from "@/components/marketplace/ExplorarPageClient"
import { ExploreDiscoveryClient } from "@/components/marketplace/ExploreDiscoveryClient"
import { getHomeSections } from "@/app/actions/marketplace/discover"
import { getCachedExploreCategories, getCachedExploreProducts, resolveCityAndStateFromSlug } from "@/app/actions/marketplace/products"
import { resolveCityCoordsFromSlug } from "@/app/actions/marketplace/search"
import { getCommunityVideos, getCommunityVideoById } from "@/app/actions/marketplace/community-videos"
import type { Metadata } from "next"
import { getCurrentUser } from "@/lib/auth/authorization"
import { parseMarketplaceType } from "@/lib/types/marketplace"
import { getMarketplaceHomeSessionData } from "@/lib/data/user"
import { traceRequestPhase } from "@/lib/observability/request-trace"
import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader"
import MarketplaceFooter from "@/components/marketplace/MarketplaceFooter"
import { enrichMarketplaceDistance } from "@/lib/services/location.service"
import { getSponsoredAdsForSlot } from "@/app/actions/marketplace/ads"
import type { SponsoredAd } from "@/lib/ads/types"
import ThreeDotsLoader from "@/components/reusable/ThreeDotsLoader"
import { cookies } from "next/headers"
import {
    FALLBACK_CATEGORIES,
    FALLBACK_SERVICE_CATEGORIES,
    FALLBACK_PARTNER_CATEGORIES,
    ESTADO_MAP,
    CATEGORY_SLUG_MAP,
    LEGACY_CATEGORY_SLUG_REDIRECTS,
    buildExploreCategoryHref,
    getCategoryImpliedTypeBySlug,
    getCategoryImpliedTypeByName,
} from "@/components/marketplace/explorar-constants"
import { matchesShippingFilter } from "@/components/marketplace/explorar-filters"
import { FormSection } from "@/components/reusable/FormSection"
import { ListItem } from "@/components/reusable/ListItem"
import { notFound, permanentRedirect, redirect } from "next/navigation"
import { isValidCitySlug } from "@/lib/validation/city"
import { IntentPrefetchLink } from "@/components/navigation/IntentPrefetchLink"
import { Button } from "@/components/reusable/Button"
import { getProductUrl, getServiceUrl, getStoreUrl, getPlanUrl } from "@/lib/utils/url-generator"
import Link from "next/link"

function isValidLocationSlug(slug: string): boolean {
    if (!slug) return false
    if (slug === "brasil") return true
    if (slug.startsWith("estado-")) {
        const uf = slug.replace("estado-", "").toLowerCase()
        return !!ESTADO_MAP[uf]
    }
    return isValidCitySlug(slug)
}

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}): Promise<Metadata> {
    const resolvedParams = await params
    const resolvedSearchParams = await searchParams
    const hasSearchQuery = typeof resolvedSearchParams?.q === "string" && resolvedSearchParams.q.trim().length > 0
    const sharedVideoId = typeof resolvedSearchParams?.video === "string" ? resolvedSearchParams.video.trim() : null

    // Rich OpenGraph / Twitter preview when a community video link (?video=<id>) is shared
    if (sharedVideoId) {
        const sharedVideo = await getCommunityVideoById(sharedVideoId).catch(() => null)
        if (sharedVideo) {
            const storeName = sharedVideo.partner?.name || "Loja parceira"
            const locationLabel = [sharedVideo.partner?.city, sharedVideo.partner?.state].filter(Boolean).join(", ")
            const videoTitle = sharedVideo.title || `Vídeo de ${storeName}`
            const videoDesc =
                sharedVideo.description?.slice(0, 155) ||
                `Assista ao vídeo de ${storeName}${locationLabel ? ` (${locationLabel})` : ""} na Dudit.`
            const shareUrl = `https://dudit.com.br/explorar?video=${sharedVideo.id}`
            return {
                title: `${videoTitle} — ${storeName} | Dudit`,
                description: videoDesc,
                alternates: { canonical: shareUrl },
                openGraph: {
                    type: "video.other",
                    locale: "pt_BR",
                    siteName: "Dudit",
                    title: `${videoTitle} — ${storeName}`,
                    description: videoDesc,
                    url: shareUrl,
                    images: sharedVideo.video_thumbnail
                        ? [{ url: sharedVideo.video_thumbnail, alt: videoTitle }]
                        : undefined,
                },
                twitter: {
                    card: "summary_large_image",
                    title: `${videoTitle} — ${storeName}`,
                    description: videoDesc,
                    images: sharedVideo.video_thumbnail ? [sharedVideo.video_thumbnail] : undefined,
                },
            }
        }
    }
    const slug = resolvedParams.slug || []
    if (slug.length > 2) {
        return {
            title: "Página não encontrada",
            robots: { index: false, follow: false },
        }
    }

    const [location, rawCategory] = slug
    const category = rawCategory ? (LEGACY_CATEGORY_SLUG_REDIRECTS[rawCategory] || rawCategory) : undefined

    if (location && !isValidLocationSlug(location)) {
        return {
            title: "Página não encontrada",
            robots: { index: false, follow: false },
        }
    }

    if (category && !CATEGORY_SLUG_MAP[category]) {
        return {
            title: "Página não encontrada",
            robots: { index: false, follow: false },
        }
    }

    const categoryName = category ? (CATEGORY_SLUG_MAP[category] || category.replace(/-/g, " ")) : null

    // Build canonical URL without query params (always using canonical category slug)
    const canonicalParts = location
        ? (category ? ["/explorar", location, category] : ["/explorar", location])
        : ["/explorar"]
    const canonical = `https://dudit.com.br${canonicalParts.join("/")}`

    // Base site name and OG image
    const ogSiteName = "Dudit"
    const defaultOgImage = "https://dudit.com.br/og-image.png"

    const buildExploreMetadata = (title: string, description: string, ogTitle?: string, keywords?: string[]): Metadata => {
        const resolvedOgTitle = ogTitle || `${title} | ${ogSiteName}`
        return {
            title,
            description,
            ...(keywords?.length ? { keywords } : {}),
            robots: hasSearchQuery
                ? { index: false, follow: true }
                : {
                    index: true,
                    follow: true,
                    googleBot: {
                        index: true,
                        follow: true,
                        "max-image-preview": "large",
                        "max-snippet": -1,
                        "max-video-preview": -1,
                    },
                },
            alternates: { canonical },
            openGraph: {
                title: resolvedOgTitle,
                description,
                url: canonical,
                siteName: ogSiteName,
                locale: "pt_BR",
                type: "website",
                images: [
                    {
                        url: defaultOgImage,
                        width: 1200,
                        height: 630,
                        alt: resolvedOgTitle,
                    },
                ],
            },
            twitter: {
                card: "summary_large_image",
                title: resolvedOgTitle,
                description,
                images: [defaultOgImage],
            },
        }
    }

    // --- CASE 1: /explorar (no slug) ---
    if (!location) {
        return buildExploreMetadata(
            "Comprar na Dudit - Produtos, Serviços, Lojas e Assinaturas no Brasil",
            "Compre produtos, agende serviços, descubra lojas e assinaturas perto de você ou com envio para todo o Brasil. Compra direta pelo catálogo ou WhatsApp.",
            `Comprar na Dudit | ${ogSiteName}`,
            ["produtos locais", "serviços locais", "lojas perto de mim", "assinaturas", "marketplace local", "dudit"]
        )
    }

    // --- CASE 2: /explorar/brasil or /explorar/brasil/[categoria] ---
    if (location === "brasil") {
        if (categoryName) {
            return buildExploreMetadata(
                `${categoryName} no Brasil inteiro`,
                `Encontre produtos, serviços, lojas e ofertas de ${categoryName.toLowerCase()} em todo o Brasil. Compre direto de quem vende na Dudit.`,
                undefined,
                [categoryName, `${categoryName} no Brasil`, `lojas de ${categoryName}`, `produtos de ${categoryName}`, "dudit"]
            )
        }

        return buildExploreMetadata(
            "Comprar no Brasil inteiro - Produtos, serviços, lojas e assinaturas",
            "Encontre produtos, serviços, lojas e assinaturas em todo o Brasil. Compre direto de quem vende na Dudit.",
            undefined,
            ["comprar no Brasil", "produtos", "serviços", "lojas", "assinaturas", "dudit"]
        )
    }

    // --- CASE 3: /explorar/estado-[uf] or /explorar/estado-[uf]/[categoria] ---
    const isEstado = location.startsWith("estado-")
    if (isEstado) {
        const uf = location.replace("estado-", "").toLowerCase()
        const estadoNome = ESTADO_MAP[uf] || uf.toUpperCase()

        if (categoryName) {
            return buildExploreMetadata(
                `${categoryName} em ${estadoNome}`,
                `Encontre produtos, serviços e lojas de ${categoryName.toLowerCase()} em ${estadoNome}. Compre direto de vendedores e prestadores locais na Dudit.`,
                undefined,
                [`${categoryName} em ${estadoNome}`, `lojas de ${categoryName} em ${estadoNome}`, `serviços de ${categoryName} em ${estadoNome}`, "dudit"]
            )
        }

        return buildExploreMetadata(
            `Comprar em ${estadoNome} - Produtos, serviços e lojas locais`,
            `Encontre produtos, serviços, lojas e assinaturas em ${estadoNome}. Compre direto de quem vende na Dudit.`,
            undefined,
            [`comprar em ${estadoNome}`, `lojas em ${estadoNome}`, `serviços em ${estadoNome}`, `produtos em ${estadoNome}`, "dudit"]
        )
    }

    let cidadeDisplay = ""
    let cidadeNomeCurto = ""
    const resolvedCity = await resolveCityAndStateFromSlug(location)
    if (resolvedCity) {
        cidadeNomeCurto = resolvedCity.city
        cidadeDisplay = `${resolvedCity.city}, ${resolvedCity.state}`
    } else {
        const cityNameRaw = location
            .split("-")
            .slice(0, -1)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" ")
        const stateUf = location.split("-").pop()?.toUpperCase() || ""
        cidadeNomeCurto = cityNameRaw
        cidadeDisplay = `${cityNameRaw}, ${stateUf}`
    }

    if (categoryName) {
        return buildExploreMetadata(
            `${categoryName} em ${cidadeDisplay}`,
            `Encontre ${categoryName.toLowerCase()} em ${cidadeDisplay}: produtos, serviços, lojas e vitrines locais perto de você na Dudit.`,
            undefined,
            [
                `${categoryName} em ${cidadeNomeCurto}`,
                `${categoryName} em ${cidadeDisplay}`,
                `lojas de ${categoryName} em ${cidadeNomeCurto}`,
                `comprar ${categoryName} em ${cidadeNomeCurto}`,
                `serviços de ${categoryName} em ${cidadeNomeCurto}`,
                `dudit ${cidadeNomeCurto}`,
            ]
        )
    }

    return buildExploreMetadata(
        `Comprar em ${cidadeDisplay} - Produtos, serviços e lojas locais`,
        `Encontre produtos, serviços, lojas, vitrines e assinaturas em ${cidadeDisplay}. Compre direto de quem vende perto de você na Dudit.`,
        undefined,
        [
            `comprar em ${cidadeNomeCurto}`,
            `lojas em ${cidadeNomeCurto}`,
            `produtos em ${cidadeNomeCurto}`,
            `serviços em ${cidadeNomeCurto}`,
            `assinaturas em ${cidadeNomeCurto}`,
            `dudit ${cidadeNomeCurto}`,
        ]
    )
}

export type ForcedExploreVertical = "delivery" | "produtos" | "servicos"

export async function generateVerticalExploreMetadata({
    params,
    searchParams,
    forcedVertical,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
    forcedVertical: ForcedExploreVertical
}): Promise<Metadata> {
    const resolvedParams = await params
    const routeSlugs = resolvedParams.slug || []
    const first = routeSlugs[0] || ""
    const second = routeSlugs[1] || ""

    const isFirstCategory = Boolean(first && !isValidLocationSlug(first) && CATEGORY_SLUG_MAP[first])
    const locationSlug = isFirstCategory ? "" : first
    const categorySlug = isFirstCategory ? first : second
    const categoryName = categorySlug ? (CATEGORY_SLUG_MAP[categorySlug] || categorySlug) : ""

    const cityDisplay = locationSlug
        ? (locationSlug === "brasil"
            ? "Brasil"
            : locationSlug.startsWith("estado-")
                ? (ESTADO_MAP[locationSlug.replace("estado-", "").toLowerCase()] || locationSlug.replace("estado-", "").toUpperCase())
                : locationSlug
                    .split("-")
                    .slice(0, -1)
                    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
                    .join(" ") + " - " + (locationSlug.split("-").pop()?.toUpperCase() || ""))
        : ""

    const basePath = `/${forcedVertical}`
    const canonicalPath = [basePath, ...routeSlugs].join("/")
    const canonicalUrl = `https://dudit.com.br${canonicalPath}`

    if (forcedVertical === "delivery") {
        const title = categoryName && cityDisplay
            ? `${categoryName} com Delivery em ${cityDisplay} | Dudit`
            : cityDisplay
                ? `Delivery em ${cityDisplay} | Entrega rápida na Dudit`
                : "Dudit Delivery | Entrega rápida perto de você"
        const description = cityDisplay
            ? `Peça ${categoryName ? categoryName.toLowerCase() : "produtos"} com entrega rápida ou retirada em ${cityDisplay}. Lojas locais abertas, tempo estimado e taxa de entrega na Dudit.`
            : "Peça produtos com entrega rápida ou retirada nas lojas locais da sua cidade na Dudit."
        return {
            title,
            description,
            keywords: [
                cityDisplay ? `delivery em ${cityDisplay}` : "delivery perto de mim",
                cityDisplay ? `entrega rápida ${cityDisplay}` : "entrega rápida",
                ...(categoryName && cityDisplay ? [`${categoryName.toLowerCase()} delivery ${cityDisplay}`] : []),
                "dudit delivery",
            ],
            alternates: { canonical: canonicalUrl },
            openGraph: { title, description, url: canonicalUrl, siteName: "Dudit", locale: "pt_BR", type: "website" },
            twitter: { card: "summary_large_image", title, description },
        }
    }

    if (forcedVertical === "produtos") {
        const title = categoryName && cityDisplay && locationSlug !== "brasil"
            ? `${categoryName} em ${cityDisplay} | Dudit Produtos`
            : categoryName
                ? `${categoryName} | Comprar online na Dudit`
                : cityDisplay && locationSlug !== "brasil"
                    ? `Produtos em ${cityDisplay} | Dudit`
                    : "Dudit Produtos | Marketplace para todo o Brasil"
        const description = categoryName
            ? `Compre ${categoryName.toLowerCase()} direto de lojas verificadas com envio para todo o Brasil ou retirada local na Dudit.`
            : "Compre produtos de lojas perto de você ou com envio para todo o Brasil na Dudit."
        return {
            title,
            description,
            keywords: [
                categoryName ? `comprar ${categoryName.toLowerCase()}` : "comprar produtos online",
                "marketplace brasil",
                "dudit produtos",
            ],
            alternates: { canonical: canonicalUrl },
            openGraph: { title, description, url: canonicalUrl, siteName: "Dudit", locale: "pt_BR", type: "website" },
            twitter: { card: "summary_large_image", title, description },
        }
    }

    const title = categoryName && cityDisplay
        ? `${categoryName} em ${cityDisplay} | Dudit Serviços`
        : categoryName
            ? `${categoryName} | Profissionais e Serviços na Dudit`
            : cityDisplay
                ? `Serviços em ${cityDisplay} | Profissionais e agendamentos na Dudit`
                : "Dudit Serviços | Profissionais e agendamentos perto de você"
    const description = cityDisplay
        ? `Encontre ${categoryName ? categoryName.toLowerCase() : "profissionais, salões, oficinas e serviços"} em ${cityDisplay}. Agende online ou peça orçamento direto na Dudit.`
        : "Encontre profissionais e prestadores de serviço perto de você na Dudit."
    return {
        title,
        description,
        keywords: [
            cityDisplay ? `serviços em ${cityDisplay}` : "serviços perto de mim",
            cityDisplay ? `profissionais em ${cityDisplay}` : "agendar serviços online",
            ...(categoryName && cityDisplay ? [`${categoryName.toLowerCase()} em ${cityDisplay}`] : []),
            "dudit serviços",
        ],
        alternates: { canonical: canonicalUrl },
        openGraph: { title, description, url: canonicalUrl, siteName: "Dudit", locale: "pt_BR", type: "website" },
        twitter: { card: "summary_large_image", title, description },
    }
}

export async function renderVerticalExplorePage({
    params,
    searchParams,
    forcedVertical,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
    forcedVertical?: ForcedExploreVertical
}) {
    const pageStartedAt = performance.now()
    const resolvedParams = await params
    const resolvedSearchParams = await searchParams

    const routeSlugs = resolvedParams.slug || []
    if (routeSlugs.length > 2) {
        notFound()
    }

    let routeFirstSlug = routeSlugs[0] || ""
    let routeCategorySlug = routeSlugs[1] || ""

    if (forcedVertical && routeFirstSlug && !isValidLocationSlug(routeFirstSlug)) {
        const redirectedLegacy = LEGACY_CATEGORY_SLUG_REDIRECTS[routeFirstSlug]
        if (redirectedLegacy) {
            permanentRedirect(`/${forcedVertical}/${redirectedLegacy}`)
        }
        if (CATEGORY_SLUG_MAP[routeFirstSlug] && !routeCategorySlug) {
            routeCategorySlug = routeFirstSlug
            routeFirstSlug = ""
        } else {
            notFound()
        }
    } else if (routeFirstSlug && !isValidLocationSlug(routeFirstSlug)) {
        notFound()
    }

    if (routeCategorySlug && LEGACY_CATEGORY_SLUG_REDIRECTS[routeCategorySlug]) {
        const base = forcedVertical ? `/${forcedVertical}` : "/explorar"
        const locPart = routeFirstSlug ? `/${routeFirstSlug}` : ""
        permanentRedirect(`${base}${locPart}/${LEGACY_CATEGORY_SLUG_REDIRECTS[routeCategorySlug]}`)
    }
    if (routeCategorySlug && !CATEGORY_SLUG_MAP[routeCategorySlug]) {
        notFound()
    }

    const routeImpliedCategoryType = getCategoryImpliedTypeBySlug(routeCategorySlug)
    if (!forcedVertical && routeImpliedCategoryType && resolvedSearchParams.type !== undefined) {
        const nextParams = new URLSearchParams()
        for (const [key, value] of Object.entries(resolvedSearchParams)) {
            if (key === "type" || value === undefined) continue
            if (Array.isArray(value)) {
                value.forEach((item) => nextParams.append(key, item))
            } else {
                nextParams.append(key, value)
            }
        }
        const nextQuery = nextParams.toString()
        permanentRedirect(`/explorar/${routeFirstSlug}/${routeCategorySlug}${nextQuery ? `?${nextQuery}` : ""}`)
    }

    const rawCategoriaFromQuery = typeof resolvedSearchParams.categoria === "string" ? resolvedSearchParams.categoria : ""

    const query = typeof resolvedSearchParams.q === "string" ? resolvedSearchParams.q : ""
    const forcedMarketplaceType = forcedVertical === "delivery"
        ? "produtos"
        : forcedVertical === "produtos"
            ? "produtos"
            : forcedVertical === "servicos"
                ? "servicos"
                : null
    const type = forcedMarketplaceType ?? parseMarketplaceType(resolvedSearchParams.type)
    const queryImpliedCategoryType = rawCategoriaFromQuery
        ? (getCategoryImpliedTypeByName(rawCategoriaFromQuery, type) || getCategoryImpliedTypeBySlug(rawCategoriaFromQuery))
        : null
    const section = typeof resolvedSearchParams.section === "string" ? resolvedSearchParams.section : undefined

    const hasSearchIntent = Boolean(forcedVertical)
        || !!query
        || type !== "tudo"
        || !!section
        || typeof resolvedSearchParams.categoria === "string"
        || ["preco_min", "preco_max", "promo", "cond", "envio", "avaliacao", "entrega", "raio", "vitrine", "agrupar", "ord"]
            .some((key) => resolvedSearchParams[key] !== undefined)

    const normalizeCityToSlug = (city: string, state: string) => {
        const normCity = city
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "")
        return `${normCity}-${state.toLowerCase()}`
    }

    const slugToCityDisplay = (slug: string): string => {
        if (slug === "brasil") return "Brasil"
        if (slug.startsWith("estado-")) {
            const uf = slug.replace("estado-", "").toUpperCase()
            return ESTADO_MAP[uf as keyof typeof ESTADO_MAP] || uf
        }
        // slug format: cidade-estado (e.g., "sao-paulo-sp")
        const parts = slug.split("-")
        if (parts.length < 2) return slug
        const state = parts.pop()?.toUpperCase() || ""
        const city = parts.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
        return state ? `${city}, ${state}` : city
    }

    // Inicia a sessão do usuário em segundo plano de forma paralela
    const userSessionPromise = getCurrentUser()
        .then(async (user) => {
            if (!user) return null
            const sessionData = await getMarketplaceHomeSessionData(user.id)
            return { user, sessionData }
        })
        .catch(() => null)

    // Discovery Hub + Split-Screen Map:
    // Ativa em /explorar OU /explorar/[cidade-uf] quando NÃO há busca (?q=), categoria, filtro ou forcedVertical.
    const isDiscoveryHub = !forcedVertical && !routeCategorySlug && !hasSearchIntent
    if (isDiscoveryHub) {
        const landingSessionStartedAt = performance.now()
        const sessionResult = await userSessionPromise
        await traceRequestPhase("page.explore.landing_session", landingSessionStartedAt, {
            authenticated: Boolean(sessionResult?.user),
        })
        const user = sessionResult?.user || null
        const sessionData = sessionResult?.sessionData || null

        const userProfile = sessionData?.profile
            ? {
                full_name: sessionData.profile.full_name,
                latitude: sessionData.profile.latitude,
                longitude: sessionData.profile.longitude,
                address: sessionData.profile.city
                    ? `${sessionData.profile.city} - ${sessionData.profile.state}`
                    : null,
                street: sessionData.profile.street || null,
                number: sessionData.profile.number || null,
                zip_code: sessionData.profile.zip_code || null,
                city: sessionData.profile.city || null,
                state: sessionData.profile.state || null,
                avatar_url: sessionData.profile.avatar_url || null,
                userId: user?.id || null,
            }
            : null

        const cartCount = sessionData?.cartCount || 0

        // Padroniza /explorar → /explorar/[cidade-uf] quando há cidade resolvida (endereço salvo → cookie)
        let landingCitySlug = routeFirstSlug || "brasil"
        const cookieStore = await cookies()
        if (!routeFirstSlug) {
            let resolvedSlug: string | null = null
            if (userProfile?.city && userProfile?.state) {
                resolvedSlug = normalizeCityToSlug(userProfile.city, userProfile.state)
            } else {
                const savedCity = cookieStore.get("dudit_city")?.value
                if (savedCity) resolvedSlug = savedCity
            }
            if (resolvedSlug && resolvedSlug !== "brasil" && !resolvedSlug.startsWith("estado-")) {
                redirect(`/explorar/${resolvedSlug}`)
            }
            landingCitySlug = resolvedSlug || "brasil"
        }
        const landingCityDisplay = slugToCityDisplay(landingCitySlug)

        const isLandingCountry = landingCitySlug === "brasil"
        const isLandingState = landingCitySlug.startsWith("estado-")
        const landingScope = isLandingCountry ? "country" : isLandingState ? "state" : "city"
        const landingState = isLandingCountry
            ? "BR"
            : isLandingState
                ? landingCitySlug.replace("estado-", "").toUpperCase()
                : (landingCitySlug.split("-").pop()?.toUpperCase() || "")
        const landingCityName = isLandingCountry
            ? "Brasil"
            : isLandingState
                ? (ESTADO_MAP[landingState.toLowerCase()] || landingState)
                : (userProfile?.city || landingCityDisplay.split(",")[0].trim())

        let centerCoords: { lat: number; lng: number } | null = null
        if (landingScope === "city") {
            if (userProfile?.latitude != null && userProfile?.longitude != null) {
                centerCoords = { lat: Number(userProfile.latitude), lng: Number(userProfile.longitude) }
            } else {
                const rawCookieCoords = cookieStore.get("dudit_coords")?.value
                if (rawCookieCoords) {
                    const [latStr, lngStr] = decodeURIComponent(rawCookieCoords).split(",")
                    const lat = Number(latStr)
                    const lng = Number(lngStr)
                    if (Number.isFinite(lat) && Number.isFinite(lng)) {
                        centerCoords = { lat, lng }
                    }
                }
                if (!centerCoords) {
                    const cityCoords = await resolveCityCoordsFromSlug(landingCitySlug).catch(() => null)
                    if (cityCoords) centerCoords = cityCoords
                }
            }
        }

        const [homeSections, plansResult, communityVideosRes] = await Promise.all([
            getHomeSections({
                city: landingCityName,
                state: landingState,
                stateOnly: isLandingState,
                citySlug: landingCitySlug,
                coords: centerCoords,
                userId: user?.id ?? null,
                scope: landingScope,
            }).catch(() => []),
            getCachedExploreProducts("", "planos", landingCitySlug, undefined, undefined, undefined, false).catch(() => ({ items: [] })),
            getCommunityVideos(landingCitySlug || undefined).catch(() => ({ items: [] })),
        ])

        const discoveryStores = (
            homeSections.find((s) => s.id === "topVitrines")?.items ||
            homeSections.find((s) => s.id === "brasilTodoVitrines")?.items ||
            []
        )
        const discoveryProducts = (
            homeSections.find((s) => s.id === "trending" || s.id === "allProducts")?.items ||
            homeSections.find((s) => s.id === "brasilTodo")?.items ||
            []
        )
        const discoveryServices = homeSections.find((s) => s.id === "services")?.items || []
        const discoveryPlans = centerCoords && plansResult.items?.length
            ? enrichMarketplaceDistance(plansResult.items, centerCoords)
            : (plansResult.items || [])
        const discoveryLocationContext = landingScope === "country"
            ? ({ scope: "country" } as const)
            : landingScope === "state"
                ? ({ scope: "state", state: landingState } as const)
                : ({ scope: "city", city: landingCityName, state: landingState } as const)

        await traceRequestPhase("page.explore.data_ready", pageStartedAt, { route: "landing" })
        const productCategories = FALLBACK_CATEGORIES.filter(cat => cat.slug !== "servicos")
        const serviceCategories = FALLBACK_SERVICE_CATEGORIES
        const partnerCategories = FALLBACK_PARTNER_CATEGORIES

        return (
            <div className="min-h-screen bg-white dark:bg-dark-background pt-[80px] lg:pt-[108px] font-sans flex flex-col">
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{
                        __html: safeJsonLdStringify({
                            "@context": "https://schema.org",
                            "@type": "CollectionPage",
                            name: landingScope === "city" ? `Explorar em ${landingCityName} | Dudit` : "Explorar | Dudit",
                            description: `Descubra lojas, produtos, serviços e negócios perto de você${landingScope === "city" ? ` em ${landingCityName}` : ""}.`,
                            url: landingCitySlug !== "brasil" ? `https://dudit.com.br/explorar/${landingCitySlug}` : "https://dudit.com.br/explorar",
                        })
                    }}
                />
                <MarketplaceHeader userProfile={userProfile} cartCount={cartCount} />

                <main className="flex-grow">
                    <ExploreDiscoveryClient
                        citySlug={landingCitySlug}
                        cityDisplay={landingCityName}
                        centerCoords={centerCoords}
                        stores={discoveryStores}
                        items={discoveryProducts}
                        services={discoveryServices}
                        plans={discoveryPlans}
                        communityVideos={communityVideosRes.items || []}
                        locationContext={discoveryLocationContext}
                        categoriesSlot={
                            <>
                                <FormSection title="Categorias de Produtos" hasSeparator>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {productCategories.map((cat) => (
                                            <IntentPrefetchLink key={cat.slug} href={`/produtos/${cat.slug}`} className="block">
                                                <ListItem
                                                    icon={
                                                        cat.icon_url ? (
                                                            <img
                                                                src={cat.icon_url}
                                                                alt={cat.name}
                                                                className="w-6 h-6 object-contain"
                                                            />
                                                        ) : (
                                                            <span className="text-lg" aria-hidden="true">📦</span>
                                                        )
                                                    }
                                                    className="px-4 py-3"
                                                    title={cat.name}
                                                    showChevron
                                                />
                                            </IntentPrefetchLink>
                                        ))}
                                    </div>
                                </FormSection>

                                <FormSection title="Categorias de Serviços" hasSeparator>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {serviceCategories.map((cat) => (
                                            <IntentPrefetchLink
                                                key={cat.slug}
                                                href={landingCitySlug !== "brasil" ? `/servicos/${landingCitySlug}/${cat.slug}` : `/servicos/${cat.slug}`}
                                                className="block"
                                            >
                                                <ListItem
                                                    icon={
                                                        <img
                                                            src={cat.icon_url}
                                                            alt={cat.name}
                                                            className="w-6 h-6 object-contain"
                                                        />
                                                    }
                                                    className="px-4 py-3"
                                                    title={cat.name}
                                                    showChevron
                                                />
                                            </IntentPrefetchLink>
                                        ))}
                                    </div>
                                </FormSection>

                                <FormSection title="Tipos de Lojas e Negócios" hasSeparator>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {partnerCategories.map((cat) => (
                                            <IntentPrefetchLink
                                                key={cat.slug}
                                                href={landingCitySlug !== "brasil" ? `/delivery/${landingCitySlug}/${cat.slug}` : `/delivery/${cat.slug}`}
                                                className="block"
                                            >
                                                <ListItem
                                                    icon={
                                                        <img
                                                            src={cat.icon_url}
                                                            alt={cat.name}
                                                            className="w-6 h-6 object-contain"
                                                        />
                                                    }
                                                    className="px-4 py-3"
                                                    title={cat.name}
                                                    showChevron
                                                />
                                            </IntentPrefetchLink>
                                        ))}
                                    </div>
                                </FormSection>

                                <FormSection title="Explorar por Estado" hasSeparator>
                                    <div className="flex flex-wrap gap-2">
                                        {Object.entries(ESTADO_MAP).map(([uf, nome]) => (
                                            <IntentPrefetchLink
                                                key={uf}
                                                href={`/servicos/estado-${uf}`}
                                                className="px-3 py-1.5 rounded-full border border-brand-border dark:border-dark-border bg-white dark:bg-dark-surface text-xs font-medium text-brand-dark dark:text-dark-heading hover:border-brand-green hover:text-brand-green transition-colors"
                                            >
                                                {nome} ({uf.toUpperCase()})
                                            </IntentPrefetchLink>
                                        ))}
                                    </div>
                                </FormSection>

                                <div className="relative bg-brand-dark rounded-2xl px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4 overflow-hidden">
                                    <div className="absolute inset-0 opacity-10 pointer-events-none select-none" aria-hidden="true">
                                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] border border-white rounded-full" />
                                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] h-[320px] border border-white rounded-full" />
                                    </div>
                                    <p className="text-base md:text-lg font-bold text-white text-center sm:text-left relative z-10 leading-snug">
                                        Tem um negócio? Venda na sua cidade e em todo o Brasil com 0% de comissão.
                                    </p>
                                    <Button asChild className="h-10 shrink-0 relative z-10">
                                        <Link href="/auth/login?mode=partner" prefetch={false}>
                                            Começar grátis
                                        </Link>
                                    </Button>
                                </div>
                            </>
                        }
                    />
                </main>

                <div className="[overflow-anchor:none]">
                    <MarketplaceFooter />
                </div>
            </div>
        )
    }

    // Com busca (?q=, type, section...), permanece em /explorar e resolve o escopo para a
    // cidade do usuário (perfil → cookie → Brasil), mantendo o ?q= na URL.
    let slug = routeSlugs
    let firstSlug = routeFirstSlug
    let initialUserProfilePromise = userSessionPromise.then((res) => {
        const user = res?.user || null
        const sessionData = res?.sessionData || null
        return {
            userProfile: sessionData?.profile
                ? {
                    full_name: sessionData.profile.full_name,
                    latitude: sessionData.profile.latitude,
                    longitude: sessionData.profile.longitude,
                    address: sessionData.profile.city
                        ? `${sessionData.profile.city} - ${sessionData.profile.state}`
                        : null,
                    street: sessionData.profile.street || null,
                    number: sessionData.profile.number || null,
                    zip_code: sessionData.profile.zip_code || null,
                    city: sessionData.profile.city || null,
                    state: sessionData.profile.state || null,
                    avatar_url: sessionData.profile.avatar_url || null,
                    userId: user?.id || null,
                }
                : null,
            cartCount: sessionData?.cartCount || 0,
        }
    })

    if (!firstSlug) {
        let scopeSlug: string | null = null

        if (forcedVertical === "produtos") {
            scopeSlug = "brasil"
        } else {
            const { userProfile } = await initialUserProfilePromise
            if (userProfile?.city && userProfile?.state) {
                scopeSlug = normalizeCityToSlug(userProfile.city, userProfile.state)
            } else {
                const cookieStore = await cookies()
                const savedCity = cookieStore.get("dudit_city")?.value
                if (savedCity) scopeSlug = savedCity
            }
        }

        // Em /delivery e /servicos sem cidade na URL, redireciona para a URL canônica com cidade
        // (ex.: /delivery/lucelia-sp ou /servicos/lucelia-sp) para SEO/GEO local e compartilhamento limpo.
        if (
            (forcedVertical === "delivery" || forcedVertical === "servicos") &&
            scopeSlug &&
            scopeSlug !== "brasil" &&
            !scopeSlug.startsWith("estado-")
        ) {
            const nextParams = new URLSearchParams()
            for (const [key, value] of Object.entries(resolvedSearchParams)) {
                if (value === undefined) continue
                if (forcedVertical === "delivery" && key === "entrega" && value === "entrega") continue
                if (Array.isArray(value)) {
                    value.forEach((v) => nextParams.append(key, v))
                } else {
                    nextParams.append(key, value)
                }
            }
            const qs = nextParams.toString()
            const catPart = routeCategorySlug ? `/${routeCategorySlug}` : ""
            redirect(`/${forcedVertical}/${scopeSlug}${catPart}${qs ? `?${qs}` : ""}`)
        }

        firstSlug = scopeSlug || "brasil"
        slug = routeCategorySlug ? [firstSlug, routeCategorySlug] : [firstSlug]
    }

    // Detecta se é um estado (formato: "estado-sp") ou uma cidade
    const isStateRoute = firstSlug.startsWith("estado-")
    const stateSlug = isStateRoute ? firstSlug : null
    const cidade = !isStateRoute ? firstSlug : ""

    const categorySlug = slug[1] || ""
    const categoriaFromPath = categorySlug ? (CATEGORY_SLUG_MAP[categorySlug] || categorySlug) : ""
    const categoriaFromQuery = rawCategoriaFromQuery
        ? (CATEGORY_SLUG_MAP[rawCategoriaFromQuery.toLowerCase()] || rawCategoriaFromQuery)
        : ""
    const categoria = categoriaFromPath || categoriaFromQuery

    const impliedCategoryType = routeImpliedCategoryType
        || queryImpliedCategoryType
        || (categoria ? getCategoryImpliedTypeByName(categoria, type) : null)
    const serverFetchType = impliedCategoryType || type

    // Map section to a display title
    const sectionTitles: Record<string, string> = {
        trending: "🔥 Bombando na sua região",
        "ending-soon": "⏰ Acabando hoje",
        nearby: "📍 Perto de você",
        recent: "🆕 Recém anunciados",
        gems: "💎 Achados da Dudit",
        "for-you": "Recomendados para você",
        "best-sellers": "⭐ Mais vendidos",
        "top-rated": "🏆 Melhor avaliados",
        promos: "🎯 Promoções especiais",
        "most-viewed": "💬 Mais visualizados",
        popular: "🔥 Populares",
        products: "🛍️ Produtos",
        businesses: "🏢 Negócios",
        "well-rated": "⭐ Bem avaliados",
        "on-offer": "🎯 Em oferta",
        "high-demand": "🔥 Em alta",
        "newly-announced": "🆕 Novos anunciados",
    }
    const sectionTitle = section ? sectionTitles[section] || "Explorar" : undefined

    // Para estados, passa apenas o slug do estado; a função searchMarketplaceByCity filtrará por estado
    const searchSlug = stateSlug ? stateSlug : cidade
    const isSpecificCityRoute = cidade && cidade !== "brasil" && !cidade.startsWith("estado-")
    const deferDistantResults = Boolean(query.trim() && isSpecificCityRoute && section !== "for-you")

    // Coordenadas preliminares da cidade da rota (sem bloquear a busca de produtos)
    const requestedRadius = typeof resolvedSearchParams.raio === "string"
        ? Number(resolvedSearchParams.raio)
        : 0
    const needsCityCoordsForPage = !query.trim() || (Number.isFinite(requestedRadius) && requestedRadius > 0)
    const cityCoordsPromise = searchSlug && isSpecificCityRoute && needsCityCoordsForPage
        ? resolveCityCoordsFromSlug(searchSlug).catch(() => null)
        : Promise.resolve(null)

    // Tudo que não depende um do outro sobe em paralelo: busca, nome da cidade,
    // coordenadas, escopo do cookie e vídeos da comunidade.
    const explorePromise = section === "for-you"
        ? Promise.resolve({
            items: [] as any[],
            moreDistantSellers: [] as any[],
            moreDistantItems: [] as any[],
            searchIntent: null,
            proximityRings: null,
        })
        : getCachedExploreProducts(query, serverFetchType, searchSlug, section, undefined, undefined, !deferDistantResults, categoria || undefined)
            .then((fetched) => ({
                items: fetched.items || [],
                moreDistantSellers: fetched.moreDistantSellers || [],
                moreDistantItems: fetched.moreDistantItems || [],
                searchIntent: fetched.searchIntent ?? null,
                proximityRings: fetched.proximityRings ?? null,
            }))
            .catch((err) => {
                console.error("[ExplorarPage] Error fetching explore products:", err)
                return {
                    items: [] as any[],
                    moreDistantSellers: [] as any[],
                    moreDistantItems: [] as any[],
                    searchIntent: null,
                    proximityRings: null,
                }
            })

    const cityPromise: Promise<{ city: string; state: string } | null> = isSpecificCityRoute
        ? resolveCityAndStateFromSlug(cidade).catch(() => null)
        : Promise.resolve(null)

    const cookieScopePromise = (async () => {
        // Se a rota já for uma cidade específica ou estado, escopo de cookie não é necessário para a listagem
        if (isSpecificCityRoute || isStateRoute) return null
        const { userProfile } = await initialUserProfilePromise
        if (userProfile?.city && userProfile?.state) return null
        const cookieStore = await cookies()
        const cookieCity = cookieStore.get("dudit_city")?.value
        if (!cookieCity || cookieCity === "brasil" || cookieCity.startsWith("estado-")) return null
        const needsCoords = !userProfile?.latitude || !userProfile?.longitude
        const [resolved, coords] = await Promise.all([
            resolveCityAndStateFromSlug(cookieCity).catch(() => null),
            needsCoords ? resolveCityCoordsFromSlug(cookieCity).catch(() => null) : Promise.resolve(null),
        ])
        return { cookieCity, resolved, coords }
    })()

    // Só busca vídeos da comunidade quando a página vai realmente renderizar o carrossel (modo seções em "tudo").
    const shouldFetchVideos = !query && type === "tudo" && !section && !categoria
    const videosPromise = shouldFetchVideos
        ? getCommunityVideos(searchSlug || undefined)
            .catch((err) => {
                console.error("[ExplorarPage] Error fetching community videos:", err)
                return { items: [] as Awaited<ReturnType<typeof getCommunityVideos>>["items"], nextCursor: null, hasMore: false }
            })
        : Promise.resolve({ items: [] as Awaited<ReturnType<typeof getCommunityVideos>>["items"], nextCursor: null, hasMore: false })

    const categoriesPromise = getCachedExploreCategories().catch(() => ({
        products: [] as { id?: string; name: string; icon_url: string | null }[],
        services: [] as { id?: string; name: string; icon_url: string | null }[],
        partners: [] as { id?: string; name: string; icon_url: string | null }[],
    }))

    // Nas verticais (/delivery, /produtos, /servicos), busca vendedores em destaque em paralelo
    // para exibir o carrossel de vendedores normalmente (mesmo com serverFetchType filtrado).
    const shouldFetchFeaturedSellers = Boolean(forcedVertical) && !query && !section
    const featuredSellersPromise = shouldFetchFeaturedSellers
        ? getCachedExploreProducts("", "vitrines", searchSlug, undefined, undefined, undefined, false)
            .then((res) => res.items || [])
            .catch((err) => {
                console.error("[ExplorarPage] Error fetching featured sellers:", err)
                return [] as any[]
            })
        : Promise.resolve([] as any[])

    // Quando já temos o escopo geográfico na URL (cidade, estado ou brasil), disparamos
    // os anúncios patrocinados em paralelo com a busca em vez de bloquear em série depois.
    const earlyAdState = isStateRoute && stateSlug
        ? stateSlug.replace(/^estado-/, "").toUpperCase()
        : isSpecificCityRoute
            ? (cidade.split("-").pop()?.toUpperCase() || null)
            : null
    const earlyAdCitySlug = isSpecificCityRoute ? cidade : null
    const canFetchAdsInParallel = Boolean(isSpecificCityRoute || isStateRoute || cidade === "brasil")
    const earlyAdsPromise: Promise<SponsoredAd[] | null> = canFetchAdsInParallel
        ? getSponsoredAdsForSlot(query ? "search" : "explore", {
            lat: null,
            lng: null,
            citySlug: earlyAdCitySlug,
            city: null,
            state: earlyAdState,
        }).catch(() => [])
        : Promise.resolve(null)

    const parallelDataStartedAt = performance.now()
    const [
        fetched,
        resolvedCity,
        cityCoordsResolved,
        cookieScope,
        communityVideosData,
        userSessionRes,
        initialCategories,
        earlyAds,
        initialFeaturedSellersRaw,
    ] = await Promise.all([
        explorePromise,
        cityPromise,
        cityCoordsPromise,
        cookieScopePromise,
        videosPromise,
        initialUserProfilePromise,
        categoriesPromise,
        earlyAdsPromise,
        featuredSellersPromise,
    ])
    await traceRequestPhase("page.explore.parallel_data", parallelDataStartedAt, {
        resultCount: fetched.items.length,
        videoCount: communityVideosData.items.length,
        authenticated: Boolean(userSessionRes.userProfile),
    })

    const userProfile = userSessionRes.userProfile
    const cartCount = userSessionRes.cartCount

    let exploreItems: any[] = fetched.items
    let moreDistantSellers: any[] = fetched.moreDistantSellers
    let moreDistantItems: any[] = fetched.moreDistantItems

    const resolvedCityName: string | null = resolvedCity ? `${resolvedCity.city} - ${resolvedCity.state}` : null

    const cookieStoreForCoords = await cookies()
    const rawCookieCoords = cookieStoreForCoords.get("dudit_coords")?.value
    let cookieCoords: { lat: number; lng: number } | null = null
    if (rawCookieCoords) {
        const [latStr, lngStr] = decodeURIComponent(rawCookieCoords).split(",")
        const lat = Number(latStr)
        const lng = Number(lngStr)
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
            cookieCoords = { lat, lng }
        }
    }

    // Coordenadas de referência: perfil do usuário tem prioridade, depois GPS (dudit_coords), depois centro da cidade
    const refCoords = (userProfile?.latitude && userProfile?.longitude)
        ? { lat: userProfile.latitude, lng: userProfile.longitude }
        : (cookieCoords || cityCoordsResolved)

    let productsWithDistance = exploreItems
    let moreDistantSellersWithDistance = moreDistantSellers
    let moreDistantItemsWithDistance = moreDistantItems
    let proximityRingsWithDistance = fetched.proximityRings
    let featuredSellersWithDistance = initialFeaturedSellersRaw

    // Sempre enriquece com refCoords reais do usuário/GPS para garantir distâncias exatas
    if (refCoords) {
        try {
            const enrichIfNeeded = (list: any[]) =>
                list.length > 0 ? enrichMarketplaceDistance(list, refCoords) : list

            productsWithDistance = enrichIfNeeded(exploreItems || [])
            moreDistantSellersWithDistance = enrichIfNeeded(moreDistantSellers || [])
            moreDistantItemsWithDistance = enrichIfNeeded(moreDistantItems || [])
            featuredSellersWithDistance = enrichIfNeeded(initialFeaturedSellersRaw || [])

            if (proximityRingsWithDistance) {
                proximityRingsWithDistance = {
                    ...proximityRingsWithDistance,
                    nearby: enrichIfNeeded(proximityRingsWithDistance.nearby || []),
                    regional: enrichIfNeeded(proximityRingsWithDistance.regional || []),
                    regionalSellers: enrichIfNeeded(proximityRingsWithDistance.regionalSellers || []),
                    nationalShipping: enrichIfNeeded(proximityRingsWithDistance.nationalShipping || []),
                    otherDistant: enrichIfNeeded(proximityRingsWithDistance.otherDistant || []),
                    otherDistantSellers: enrichIfNeeded(proximityRingsWithDistance.otherDistantSellers || []),
                }
            }
        } catch (err) {
            console.error("[ExplorarPage] Error enriching distances:", err)
        }
    }

    // Resolução de localização para anúncios:
    let userCitySlug: string | null = null
    let userCityName: string | null = userProfile?.city || null
    let userStateName: string | null = userProfile?.state || null
    let userLat: number | null = userProfile?.latitude ?? null
    let userLng: number | null = userProfile?.longitude ?? null

    if (userProfile?.city && userProfile?.state) {
        userCitySlug = normalizeCityToSlug(userProfile.city, userProfile.state)
    } else if (cookieScope) {
        userCitySlug = cookieScope.cookieCity
        if (cookieScope.resolved) {
            userCityName = cookieScope.resolved.city
            userStateName = cookieScope.resolved.state
        }
        if ((!userLat || !userLng) && cookieScope.coords) {
            userLat = cookieScope.coords.lat
            userLng = cookieScope.coords.lng
        }
    }

    let targetCitySlug: string | null = null
    let targetCity: string | null = null
    let targetState: string | null = null
    let targetLat: number | null = userLat
    let targetLng: number | null = userLng

    if (isSpecificCityRoute) {
        targetCitySlug = cidade
        targetCity = resolvedCityName ? resolvedCityName.split(" - ")[0] : null
        targetState = cidade.split("-").pop()?.toUpperCase() || null
        if (!targetLat || !targetLng) {
            targetLat = refCoords?.lat ?? null
            targetLng = refCoords?.lng ?? null
        }
    } else if (isStateRoute && stateSlug) {
        targetState = stateSlug.replace(/^estado-/, "").toUpperCase()
        targetCitySlug = (userStateName?.toUpperCase() === targetState) ? userCitySlug : null
        targetCity = (userStateName?.toUpperCase() === targetState) ? userCityName : null
    } else {
        targetCitySlug = userCitySlug
        targetCity = userCityName
        targetState = userStateName
    }

    const adLocation = {
        lat: targetLat,
        lng: targetLng,
        citySlug: targetCitySlug,
        city: targetCity,
        state: targetState,
    }

    let exploreAds: SponsoredAd[] = []
    let searchAds: SponsoredAd[] = []
    const adsStartedAt = performance.now()
    if (earlyAds !== null) {
        if (query) searchAds = earlyAds
        else exploreAds = earlyAds
    } else if (query) {
        searchAds = await getSponsoredAdsForSlot("search", adLocation)
    } else {
        exploreAds = await getSponsoredAdsForSlot("explore", adLocation)
    }
    await traceRequestPhase("page.explore.ads", adsStartedAt, {
        searchAdCount: searchAds.length,
        exploreAdCount: exploreAds.length,
    })

    // BreadcrumbList Schema
    const ldRouteBase = forcedVertical ? `/${forcedVertical}` : "/explorar"
    const ldRootLabel = forcedVertical === "delivery"
        ? "Delivery"
        : forcedVertical === "produtos"
            ? "Produtos"
            : forcedVertical === "servicos"
                ? "Serviços"
                : "Explorar"

    const breadcrumbItems: { name: string; item: string }[] = [
        { name: "Home", item: "https://dudit.com.br" },
        { name: ldRootLabel, item: `https://dudit.com.br${ldRouteBase}` },
    ]

    if (isStateRoute && stateSlug) {
        const uf = stateSlug.replace("estado-", "").toLowerCase()
        const estadoNome = ESTADO_MAP[uf] || uf.toUpperCase()
        breadcrumbItems.push({
            name: estadoNome,
            item: `https://dudit.com.br${ldRouteBase}/${stateSlug}`,
        })
    } else if (cidade === "brasil" && !forcedVertical) {
        breadcrumbItems.push({
            name: "Brasil",
            item: "https://dudit.com.br/explorar/brasil",
        })
    } else if (routeFirstSlug && cidade && cidade !== "brasil") {
        const cidadeNome = resolvedCityName || cidade
            .split("-")
            .slice(0, -1)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
            .join(" ")
        const ufRaw = cidade.split("-").pop()?.toLowerCase() || ""
        const uf = ufRaw.toUpperCase()
        if (ufRaw && ESTADO_MAP[ufRaw]) {
            breadcrumbItems.push({
                name: ESTADO_MAP[ufRaw],
                item: `https://dudit.com.br${ldRouteBase}/estado-${ufRaw}`,
            })
        }
        breadcrumbItems.push({
            name: `${cidadeNome}, ${uf}`,
            item: `https://dudit.com.br${ldRouteBase}/${cidade}`,
        })
    }

    if (categoria) {
        const catPath = forcedVertical === "produtos" && (!cidade || cidade === "brasil")
            ? `${ldRouteBase}/${categorySlug || slug[slug.length - 1]}`
            : `${ldRouteBase}/${slug.join("/")}`
        breadcrumbItems.push({
            name: categoria,
            item: `https://dudit.com.br${catPath}`,
        })
    }

    const breadcrumbLd = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: breadcrumbItems.map((item, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: item.name,
            item: item.item,
        })),
    }

    // CollectionPage + ItemList JSON-LD para SEO local e GEO (Google / IA)
    const canonicalPagePath = forcedVertical === "produtos" && (!cidade || cidade === "brasil")
        ? (categorySlug ? `${ldRouteBase}/${categorySlug}` : ldRouteBase)
        : (slug.length > 0 ? `${ldRouteBase}/${slug.join("/")}` : ldRouteBase)
    const canonicalPageUrl = `https://dudit.com.br${canonicalPagePath}`
    const locationDisplayForLd = isStateRoute && stateSlug
        ? (ESTADO_MAP[stateSlug.replace("estado-", "").toLowerCase()] || stateSlug.replace("estado-", "").toUpperCase())
        : cidade === "brasil"
            ? "Brasil"
            : (resolvedCityName || (cidade ? cidade.split("-").slice(0, -1).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") : "Brasil"))

    const listItemsForLd = (productsWithDistance || []).slice(0, 20).map((item: any, idx: number) => {
        const itemType = item.itemType || item.type
        let relUrl = ""
        let schemaType = "Product"
        if (itemType === "loja") {
            relUrl = getStoreUrl(item)
            schemaType = "LocalBusiness"
        } else if (itemType === "servico") {
            relUrl = getServiceUrl(item)
            schemaType = "Service"
        } else if (itemType === "plano") {
            relUrl = getPlanUrl(item)
            schemaType = "Product"
        } else {
            relUrl = getProductUrl(item, item.partners || item.partner)
            schemaType = "Product"
        }
        const itemPrice = item.promotional_price ?? item.price
        return {
            "@type": "ListItem",
            position: idx + 1,
            url: relUrl ? `https://dudit.com.br${relUrl}` : canonicalPageUrl,
            item: {
                "@type": schemaType,
                name: item.name || item.title || "Item",
                ...(relUrl ? { url: `https://dudit.com.br${relUrl}` } : {}),
                ...(schemaType !== "LocalBusiness" && typeof itemPrice === "number" && itemPrice > 0
                    ? {
                        offers: {
                            "@type": "Offer",
                            priceCurrency: "BRL",
                            price: itemPrice,
                            availability: "https://schema.org/InStock",
                        },
                    }
                    : {}),
            },
        }
    })

    const collectionPageLd = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: categoria
            ? `${categoria} — ${ldRootLabel} em ${locationDisplayForLd} | Dudit`
            : `${ldRootLabel} em ${locationDisplayForLd} | Dudit`,
        description: forcedVertical === "delivery"
            ? `Peça ${categoria ? categoria.toLowerCase() : "produtos"} com entrega rápida ou retirada em ${locationDisplayForLd} na Dudit.`
            : forcedVertical === "servicos"
                ? `Encontre ${categoria ? categoria.toLowerCase() : "profissionais e serviços"} em ${locationDisplayForLd}. Agende online ou peça orçamento na Dudit.`
                : forcedVertical === "produtos"
                    ? `Compre ${categoria ? categoria.toLowerCase() : "produtos"} com envio para todo o Brasil ou retirada local na Dudit.`
                    : (categoria
                        ? `Produtos, serviços, lojas e assinaturas de ${categoria} em ${locationDisplayForLd} na Dudit.`
                        : `Produtos, serviços, lojas, vitrines e assinaturas em ${locationDisplayForLd} na Dudit.`),
        url: canonicalPageUrl,
        inLanguage: "pt-BR",
        ...(categoria ? { about: { "@type": "Thing", name: categoria } } : {}),
        areaServed: isStateRoute
            ? { "@type": "State", name: locationDisplayForLd }
            : cidade === "brasil" || !cidade
                ? { "@type": "Country", name: "Brasil" }
                : {
                    "@type": "City",
                    name: locationDisplayForLd,
                    address: {
                        "@type": "PostalAddress",
                        addressLocality: locationDisplayForLd,
                        addressCountry: "BR",
                    },
                },
        ...(listItemsForLd.length > 0
            ? {
                mainEntity: {
                    "@type": "ItemList",
                    numberOfItems: listItemsForLd.length,
                    itemListElement: listItemsForLd,
                },
            }
            : {}),
    }

    // Fallback nacional para páginas locais vazias (sem busca por texto):
    // evita tela vazia em cidades ainda sem lojas cadastradas, exibindo
    // produtos com envio nacional para todo o Brasil.
    let nationalFallbackItems: any[] = []
    const nationalFallbackStartedAt = performance.now()
    let attemptedNationalFallback = false
    if (
        !query &&
        searchSlug &&
        searchSlug !== "brasil" &&
        productsWithDistance.length === 0 &&
        serverFetchType !== "servicos" &&
        serverFetchType !== "vitrines" &&
        section !== "for-you"
    ) {
        attemptedNationalFallback = true
        try {
            const nationalFetched = await getCachedExploreProducts("", "produtos", "brasil", section)
            nationalFallbackItems = (nationalFetched.items || [])
                .filter((item: any) => matchesShippingFilter(item))
                .slice(0, 12)
        } catch (err) {
            console.error("[ExplorarPage] Error fetching national fallback products:", err)
        }
    }
    await traceRequestPhase("page.explore.national_fallback", nationalFallbackStartedAt, {
        attempted: attemptedNationalFallback,
        resultCount: nationalFallbackItems.length,
    })

    await traceRequestPhase("page.explore.data_ready", pageStartedAt, {
        resultCount: productsWithDistance.length,
        adCount: searchAds.length + exploreAds.length,
    })
    const communityVideosLd =
        communityVideosData.items.length > 0
            ? {
                  "@context": "https://schema.org",
                  "@type": "ItemList",
                  name: "Vídeos da comunidade",
                  numberOfItems: Math.min(communityVideosData.items.length, 12),
                  itemListElement: communityVideosData.items.slice(0, 12).map((video, idx) => {
                      const storeName = video.partner?.name || "Loja parceira"
                      const storeUrl = video.partner?.id ? `https://dudit.com.br${getStoreUrl(video.partner)}` : undefined
                      const videoName = video.title || video.linked_item?.name || `Vídeo de ${storeName}`
                      const videoDesc =
                          video.description ||
                          `Vídeo curto de ${storeName}${video.partner?.city ? ` em ${video.partner.city}${video.partner.state ? `, ${video.partner.state}` : ""}` : ""} na Dudit.`
                      const durationSec = Math.max(1, Math.round(Number(video.duration) || 15))
                      return {
                          "@type": "ListItem",
                          position: idx + 1,
                          item: {
                              "@type": "VideoObject",
                              name: videoName,
                              description: videoDesc,
                              thumbnailUrl: [video.video_thumbnail],
                              contentUrl: video.video_url,
                              embedUrl: `https://dudit.com.br/explorar?video=${video.id}`,
                              duration: `PT${durationSec}S`,
                              uploadDate: video.published_at || video.created_at,
                              inLanguage: "pt-BR",
                              publisher: {
                                  "@type": "Organization",
                                  name: storeName,
                                  ...(storeUrl ? { url: storeUrl } : {}),
                              },
                              ...(video.partner?.city
                                  ? {
                                        contentLocation: {
                                            "@type": "Place",
                                            name: [video.partner.city, video.partner.state].filter(Boolean).join(", "),
                                            address: {
                                                "@type": "PostalAddress",
                                                addressLocality: video.partner.city,
                                                ...(video.partner.state ? { addressRegion: video.partner.state } : {}),
                                                addressCountry: "BR",
                                            },
                                        },
                                    }
                                  : {}),
                              interactionStatistic: [
                                  {
                                      "@type": "InteractionCounter",
                                      interactionType: { "@type": "WatchAction" },
                                      userInteractionCount: Number(video.views_count || 0),
                                  },
                                  ...(Number(video.likes_count || 0) > 0
                                      ? [
                                            {
                                                "@type": "InteractionCounter",
                                                interactionType: { "@type": "LikeAction" },
                                                userInteractionCount: Number(video.likes_count || 0),
                                            },
                                        ]
                                      : []),
                              ],
                          },
                      }
                  }),
              }
            : null

    return (
        <div className="min-h-screen bg-white dark:bg-dark-background pt-[40px] lg:pt-[110px] font-sans flex flex-col">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(breadcrumbLd) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(collectionPageLd) }}
            />
            {communityVideosLd && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(communityVideosLd) }}
                />
            )}
            <MarketplaceHeader
                userProfile={userProfile}
                cartCount={cartCount}
                activeVertical={forcedVertical ?? "all"}
            />

            <Suspense fallback={
                <div className="min-h-screen bg-white dark:bg-dark-background pt-[40px] lg:pt-[110px] font-sans flex flex-col items-center justify-center">
                    <ThreeDotsLoader />
                </div>
            }>
                <ExplorarPageClient
                    initialResults={productsWithDistance}
                    initialMoreDistantSellers={proximityRingsWithDistance ? [] : moreDistantSellersWithDistance}
                    initialMoreDistantItems={proximityRingsWithDistance ? [] : moreDistantItemsWithDistance}
                    initialNationalFallbackItems={nationalFallbackItems}
                    initialSearchIntent={fetched.searchIntent}
                    initialProximityRings={proximityRingsWithDistance ? { ...proximityRingsWithDistance, nearby: [] } : null}
                    deferDistantResults={deferDistantResults}
                    initialCategories={initialCategories}
                    initialSection={section}
                    query={query}
                    type={serverFetchType}
                    cidade={searchSlug}
                    resolvedCityName={resolvedCityName}
                    categoria={categoria}
                    sectionTitle={sectionTitle}
                    userProfile={userProfile}
                    searchCenterCoords={refCoords}
                    cartCount={cartCount}
                    hideHeaderAndFooter={true}
                    exploreAds={exploreAds}
                    searchAds={searchAds}
                    isStateRoute={isStateRoute}
                    communityVideos={communityVideosData.items}
                    communityVideosNextCursor={communityVideosData.nextCursor}
                    communityVideosHasMore={communityVideosData.hasMore}
                    forcedVertical={forcedVertical}
                    initialFeaturedSellers={featuredSellersWithDistance}
                />
            </Suspense>

            <div className="[overflow-anchor:none]">
                <MarketplaceFooter />
            </div>
        </div>
    )
}
