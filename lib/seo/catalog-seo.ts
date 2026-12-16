import type { Metadata } from "next"
import { getProductDisplayImages, PLACEHOLDER } from "@/lib/utils/product-display-images"
import { formatCurrency } from "@/lib/utils"
import { extractRelatedSeoIntents, resolveSchemaBusinessType } from "./intent-seo"

export interface NormalizedSpec {
  name: string
  value: string
}

const VALID_GTIN_LENGTHS = new Set([8, 12, 13, 14])

/**
 * Valida e normaliza GTIN (EAN-8, UPC-A/GTIN-12, EAN-13, ITF-14) conforme
 * regras GS1 exigidas pelo Google Search Console / Merchant Center:
 * - Apenas dígitos (8, 12, 13 ou 14)
 * - Não pode ser composto apenas de zeros
 * - Rejeita prefixos de uso interno/restrito GS1 (02, 04, 20-29) em GTIN-12/13/14
 * - Dígito verificador módulo 10 válido
 */
export function normalizeValidGtin(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null
  const digits = String(raw).replace(/\D/g, "")
  if (!VALID_GTIN_LENGTHS.has(digits.length)) return null
  if (/^0+$/.test(digits)) return null

  // Prefixos restritos GS1 (códigos internos de loja / peso variável)
  // Em GTIN-14, o primeiro dígito é indicador logístico, então o prefixo GS1 começa no índice 1.
  if (digits.length >= 12) {
    const prefixStart = digits.length === 14 ? 1 : 0
    const prefix2 = Number(digits.slice(prefixStart, prefixStart + 2))
    if (prefix2 === 2 || prefix2 === 4 || (prefix2 >= 20 && prefix2 <= 29)) {
      return null
    }
  }

  // Validação do dígito verificador GS1 (módulo 10, pesos alternados 3 e 1 da direita para a esquerda)
  const body = digits.slice(0, -1)
  const checkDigit = Number(digits[digits.length - 1])
  let sum = 0
  for (let i = body.length - 1, pos = 0; i >= 0; i--, pos++) {
    const num = Number(body[i])
    sum += pos % 2 === 0 ? num * 3 : num
  }
  const expectedCheck = (10 - (sum % 10)) % 10
  if (checkDigit !== expectedCheck) return null

  return digits
}

/**
 * Normaliza especificações técnicas de produtos ou serviços.
 * Suporta array de objetos ({ name/label, value }), objetos chave-valor ou string JSON.
 */
export function normalizeCatalogSpecs(specs: any): NormalizedSpec[] {
  if (!specs) return []

  let raw = specs
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw)
    } catch {
      return []
    }
  }

  if (Array.isArray(raw)) {
    return raw
      .map((item: any) => {
        const name = String(item?.name || item?.label || "").trim()
        const value = String(item?.value ?? "").trim()
        return { name, value }
      })
      .filter((item) => item.name.length > 0 && item.value.length > 0)
  }

  if (typeof raw === "object" && raw !== null) {
    if (Array.isArray(raw.attributes)) {
      return normalizeCatalogSpecs(raw.attributes)
    }

    const ignoredKeys = new Set([
      "attributes",
      "addon_groups",
      "condition",
      "condicao",
      "accepts_offers",
      "accepts_trades",
      "brand",
      "model",
      "warranty",
    ])

    return Object.entries(raw)
      .filter(([key, val]) => !ignoredKeys.has(key) && val !== null && val !== undefined && typeof val !== "object")
      .map(([key, val]) => ({
        name: key.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase()),
        value: String(val).trim(),
      }))
      .filter((item) => item.name.length > 0 && item.value.length > 0)
  }

  return []
}

/**
 * Normaliza tags de produtos ou serviços (array, string separada por vírgula ou JSON).
 */
export function normalizeCatalogTags(tags: any): string[] {
  if (!tags) return []

  let raw = tags
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw)
    } catch {
      return raw
        .split(",")
        .map((t: string) => t.trim().toLowerCase())
        .filter(Boolean)
    }
  }

  if (Array.isArray(raw)) {
    return raw
      .map((t: any) => String(t || "").trim().toLowerCase())
      .filter((t) => t.length > 0)
  }

  return []
}

/**
 * Monta as meta tags e dados estruturados para páginas de produto com foco em SEO e GEO (Generative Engine Optimization).
 */
export function buildProductSeo({
  product,
  city,
  productUrl,
  minPrice,
  reviews = [],
  variants = [],
}: {
  product: any
  city: string
  productUrl: string
  minPrice?: number
  reviews?: any[]
  variants?: any[]
}) {
  const isCityBrasil = !city || city.toLowerCase() === "brasil"
  const locationLabel = isCityBrasil ? "Brasil" : city

  // 1. Imagens reais (usando helper robusto de R2 + moderação + variações)
  const productImages = getProductDisplayImages(product, "large")
  const primaryImage = productImages[0] || PLACEHOLDER

  // 2. Especificações e Tags
  const specs = normalizeCatalogSpecs(product.technical_specs)
  const tags = normalizeCatalogTags(product.tags)

  const brandName = product.brand || product.brand_entity?.name || ""
  const categoryName = product.category?.name || product.marketplace_category?.name || ""
  const conditionLabel = product.condition === "used" ? "Usado" : "Novo"

  const rawFulfillmentModes: string[] = Array.isArray(product.fulfillment_modes)
    ? product.fulfillment_modes
    : []
  const hasExplicitModes = rawFulfillmentModes.length > 0
  const supportsShipping = hasExplicitModes ? rawFulfillmentModes.includes("shipping") : true
  const supportsDelivery = hasExplicitModes ? rawFulfillmentModes.includes("delivery") : true
  const supportsPickup = hasExplicitModes ? rawFulfillmentModes.includes("pickup") : true

  const availableDeliveryMethods: string[] = []
  if (supportsPickup) availableDeliveryMethods.push("http://purl.org/goodrelations/v1#DeliveryModePickUp")
  if (supportsDelivery) availableDeliveryMethods.push("http://purl.org/goodrelations/v1#DeliveryModeOwnFleet")
  if (supportsShipping) availableDeliveryMethods.push("http://purl.org/goodrelations/v1#ParcelService")

  // 3. Montagem de Keywords para SEO & GEO (incluindo intenções amplas locais)
  const relatedIntents = extractRelatedSeoIntents(
    product.name,
    product.description,
    categoryName,
    brandName,
    tags
  )
  const relatedIntentKeywords = relatedIntents.flatMap((intent) => [
    intent.label.toLowerCase(),
    `${intent.label.toLowerCase()} em ${locationLabel}`,
  ])

  const specKeywords = specs.slice(0, 6).map((s) => `${s.name}: ${s.value}`)
  const keywordsSet = new Set<string>([
    product.name,
    ...(brandName ? [brandName] : []),
    ...(categoryName ? [categoryName] : []),
    ...tags,
    ...specKeywords,
    `comprar ${product.name}`,
    `${product.name} em ${locationLabel}`,
    `preço ${product.name}`,
    ...relatedIntentKeywords,
    ...(supportsShipping ? ["envio para todo o Brasil", "frete para seu CEP"] : []),
    ...(supportsPickup ? [`retirada em ${locationLabel}`] : []),
    conditionLabel,
    "dudit",
  ])
  const keywords = Array.from(keywordsSet).filter(Boolean)

  // 4. Meta Description otimizada (incluindo marca, specs e modalidade local/nacional)
  const cleanDesc = product.description
    ? product.description.replace(/<[^>]*>?/gm, "").replace(/\s+/g, " ").trim()
    : ""
  const descSnippet = cleanDesc ? cleanDesc.slice(0, 110) : ""

  const specsHighlights = specs.slice(0, 3).map((s) => `${s.name}: ${s.value}`).join(" | ")
  const brandHighlight = brandName ? `Marca: ${brandName}.` : ""
  const fulfillmentHighlight = supportsShipping && !isCityBrasil
    ? `em ${locationLabel} ou com envio para todo o Brasil`
    : supportsShipping
      ? "com envio para todo o Brasil"
      : `em ${locationLabel}`

  let metaDescription = ""
  if (descSnippet) {
    metaDescription = `${descSnippet}... ${brandHighlight} ${specsHighlights ? `[${specsHighlights}]. ` : ""}Compre ${fulfillmentHighlight} pela Dudit!`
  } else {
    metaDescription = `Oferta ${fulfillmentHighlight}: ${product.name}. ${brandHighlight} ${specsHighlights ? `Especificações: ${specsHighlights}. ` : ""}Compre direto do vendedor pela Dudit com 0% de comissão!`
  }
  metaDescription = metaDescription.replace(/\s+/g, " ").trim().slice(0, 155)

  // 5. Preço formatado
  const activePrice = minPrice ?? product.promotional_price ?? product.price ?? 0
  const priceFormatted = formatCurrency(activePrice)

  const pageTitle = isCityBrasil
    ? `${product.name} - ${priceFormatted} | Dudit`
    : `${product.name} - ${priceFormatted} em ${city} | Dudit`

  // Disponibilidade real para Google Shopping / Rich Results:
  // Considera variantes em estoque (quando o produto pai tem stock_quantity = 0)
  // e evita falsos "OutOfStock" quando stock_available está defasado em 0 mas stock_quantity > 0.
  const effectiveVariants = Array.isArray(variants) && variants.length > 0
    ? variants
    : (Array.isArray(product.product_variants) ? product.product_variants : (Array.isArray(product.variants) ? product.variants : []))
  const hasVariantInStock = effectiveVariants.length > 0
    ? effectiveVariants.some((v: any) => Math.max(Number(v?.stock_available ?? 0), Number(v?.stock_quantity ?? 0)) > 0)
    : false
  const allowSellWithoutStock = product.allow_sell_without_stock === true
  const parentStockAvailable = product.stock_available != null ? Number(product.stock_available) : null
  const parentStockQuantity = product.stock_quantity != null ? Number(product.stock_quantity) : null
  const parentInStock =
    allowSellWithoutStock ||
    (parentStockAvailable === null && parentStockQuantity === null
      ? true
      : Math.max(parentStockAvailable ?? 0, parentStockQuantity ?? 0) > 0)
  const inStock = effectiveVariants.length > 0
    ? (allowSellWithoutStock || hasVariantInStock || parentInStock)
    : parentInStock
  const validGtin = normalizeValidGtin(product.gtin)

  // 6. Next.js Metadata
  const metadata: Metadata = {
    title: pageTitle,
    description: metaDescription,
    keywords,
    robots: {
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
    alternates: { canonical: productUrl },
    openGraph: {
      title: pageTitle,
      description: metaDescription,
      url: productUrl,
      siteName: "Dudit",
      images: productImages.map((imgUrl) => ({
        url: imgUrl,
        width: 1200,
        height: 630,
        alt: `${product.name} em ${locationLabel}`,
      })),
      locale: "pt_BR",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description: metaDescription,
      images: [primaryImage],
    },
    other: {
      "product:price:amount": String(activePrice),
      "product:price:currency": "BRL",
      "product:condition": product.condition || "new",
      "product:availability": inStock ? "in stock" : "out of stock",
      ...(brandName ? { "product:brand": brandName } : {}),
      ...(categoryName ? { "product:category": categoryName } : {}),
    },
  }

  // 7. Schema.org JSON-LD para Google Shopping / Rich Results e GEO
  const reviewCount = reviews.length
  const avgRating = reviewCount > 0
    ? (reviews.reduce((acc: number, cur: any) => acc + (cur.rating || 0), 0) / reviewCount).toFixed(1)
    : undefined

  const storeData = (Array.isArray(product.stores) ? product.stores[0] : product.stores) || {}
  const storeName = storeData.name || (product.partner_id ? "Loja Parceira Dudit" : "Dudit")

  // Política de devolução real do vendedor (partner_return_policies).
  // Fallbacks espelham DEFAULT_POLICY de lib/returns/policy.ts.
  const partnerRecord = Array.isArray(product.partners) ? product.partners[0] : product.partners
  const rawReturnPolicy = partnerRecord?.partner_return_policies
  const returnPolicyRow = Array.isArray(rawReturnPolicy) ? rawReturnPolicy[0] : rawReturnPolicy
  const acceptsShippingReturn = returnPolicyRow?.accepts_shipping_return !== false
  const acceptsInPersonReturn = returnPolicyRow?.accepts_in_person_return !== false
  const rawReturnDays = Number(returnPolicyRow?.commercial_deadline_days)
  const merchantReturnDays = Number.isFinite(rawReturnDays) && rawReturnDays > 0 ? rawReturnDays : 30
  const shippingPayer = String(returnPolicyRow?.shipping_payer || "case_by_case")
  const returnMethods: string[] = []
  if (acceptsShippingReturn) returnMethods.push("https://schema.org/ReturnByMail")
  if (acceptsInPersonReturn) returnMethods.push("https://schema.org/ReturnInStore")
  const returnFees = shippingPayer === "seller"
    ? "https://schema.org/FreeReturn"
    : "https://schema.org/ReturnFeesCustomerResponsibility"

  const createdAt = product.created_at ? new Date(product.created_at) : null
  const validFrom = createdAt && !Number.isNaN(createdAt.getTime())
    ? createdAt.toISOString()
    : undefined

  const schemaJsonLd: Record<string, any> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: cleanDesc || metaDescription,
    image: productImages,
    sku: product.sku || product.short_id || product.id,
    ...(validGtin ? { gtin: validGtin } : { mpn: product.sku || product.short_id || product.id }),
    brand: {
      "@type": "Brand",
      name: brandName || storeName,
    },
    ...(categoryName ? { category: categoryName } : {}),
    keywords: keywords.join(", "),
    itemCondition: product.condition === "used"
      ? "https://schema.org/UsedCondition"
      : "https://schema.org/NewCondition",
    ...(specs.length > 0 ? {
      additionalProperty: specs.map((spec) => ({
        "@type": "PropertyValue",
        name: spec.name,
        value: spec.value,
      })),
    } : {}),
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "BRL",
      price: activePrice,
      ...(validFrom ? { validFrom } : {}),
      priceValidUntil: `${new Date().getFullYear() + 1}-12-31`,
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: product.condition === "used"
        ? "https://schema.org/UsedCondition"
        : "https://schema.org/NewCondition",
      ...(availableDeliveryMethods.length > 0 ? { availableDeliveryMethod: availableDeliveryMethods } : {}),
      areaServed: supportsShipping
        ? { "@type": "Country", name: "Brasil" }
        : { "@type": "City", name: locationLabel },
      ...(supportsShipping ? {
        shippingDetails: {
          "@type": "OfferShippingDetails",
          shippingDestination: {
            "@type": "DefinedRegion",
            addressCountry: "BR",
          },
        },
      } : {}),
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "BR",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays,
        ...(returnMethods.length > 0 ? { returnMethod: returnMethods } : {}),
        returnFees,
      },
      seller: (() => {
        const sellerAddress =
          (Array.isArray(storeData?.addresses) ? storeData.addresses[0] : storeData?.addresses) ||
          (Array.isArray(partnerRecord?.addresses) ? partnerRecord.addresses[0] : partnerRecord?.addresses) ||
          null
        const sellerType = sellerAddress
          ? resolveSchemaBusinessType(storeName, categoryName, product.name, tags)
          : "Organization"
        return {
          "@type": sellerType,
          name: storeName,
          ...(sellerAddress?.city ? {
            address: {
              "@type": "PostalAddress",
              ...(sellerAddress.street ? { streetAddress: sellerAddress.street } : {}),
              addressLocality: sellerAddress.city,
              ...(sellerAddress.state ? { addressRegion: sellerAddress.state } : {}),
              ...(sellerAddress.zip_code ? { postalCode: sellerAddress.zip_code } : {}),
              addressCountry: "BR",
            },
          } : {}),
          ...(sellerAddress?.latitude && sellerAddress?.longitude ? {
            geo: {
              "@type": "GeoCoordinates",
              latitude: sellerAddress.latitude,
              longitude: sellerAddress.longitude,
            },
          } : {}),
        }
      })(),
    },
    ...(avgRating && reviewCount > 0 ? {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: avgRating,
        reviewCount,
      },
    } : {}),
  }

  return {
    metadata,
    schemaJsonLd,
    specs,
    tags,
    keywords,
    pageTitle,
    metaDescription,
  }
}

/**
 * Monta as meta tags e dados estruturados para páginas de serviços com foco em SEO e GEO.
 */
export function buildServiceSeo({
  service,
  city,
  serviceUrl,
  reviews = [],
}: {
  service: any
  city: string
  serviceUrl: string
  reviews?: any[]
}) {
  const isCityBrasil = !city || city.toLowerCase() === "brasil"
  const locationLabel = isCityBrasil ? "Brasil" : city

  // 1. Imagens do serviço
  const serviceImages: string[] = []
  if (Array.isArray(service.images)) {
    service.images.forEach((img: any) => {
      if (typeof img === "string" && img.trim().length > 0) serviceImages.push(img.trim())
    })
  }
  if (serviceImages.length === 0) {
    const partner = Array.isArray(service.partners) ? service.partners[0] : service.partners
    if (partner?.store_image_url) serviceImages.push(partner.store_image_url)
    else serviceImages.push(PLACEHOLDER)
  }
  const primaryImage = serviceImages[0]

  // 2. Detalhes técnicos e Tags
  const details = normalizeCatalogSpecs(service.technical_details)
  const tags = normalizeCatalogTags(service.tags)

  // 3. Keywords
  const rawServiceModes: string[] = Array.isArray(service.fulfillment_modes)
    ? service.fulfillment_modes
    : []
  const supportsCustomerLocation = rawServiceModes.includes("customer_location")
  const supportsOnSite = rawServiceModes.includes("on_site")

  const detailKeywords = details.slice(0, 6).map((d) => `${d.name}: ${d.value}`)
  const serviceTypeName = service.service_type || service.name
  const relatedIntents = extractRelatedSeoIntents(
    service.name,
    service.description,
    service.service_type,
    service.category?.name || service.category_name || service.category,
    tags
  )
  const relatedIntentKeywords = relatedIntents.flatMap((intent) => [
    intent.label.toLowerCase(),
    `${intent.label.toLowerCase()} em ${locationLabel}`,
  ])

  const keywordsSet = new Set<string>([
    service.name,
    serviceTypeName,
    ...tags,
    ...detailKeywords,
    `agendar ${service.name}`,
    `serviço de ${service.name}`,
    `${service.name} em ${locationLabel}`,
    ...relatedIntentKeywords,
    ...(supportsCustomerLocation ? ["atendimento a domicílio", `${service.name} a domicílio`] : []),
    ...(supportsOnSite ? ["atendimento no local"] : []),
    "agendamento online",
    "dudit",
  ])
  const keywords = Array.from(keywordsSet).filter(Boolean)

  // 4. Meta Description otimizada
  const cleanDesc = service.description
    ? service.description.replace(/<[^>]*>?/gm, "").replace(/\s+/g, " ").trim()
    : ""
  const descSnippet = cleanDesc ? cleanDesc.slice(0, 110) : ""
  const detailsHighlights = details.slice(0, 3).map((d) => `${d.name}: ${d.value}`).join(" | ")

  let metaDescription = ""
  if (descSnippet) {
    metaDescription = `${descSnippet}... ${detailsHighlights ? `[${detailsHighlights}]. ` : ""}Agende online em ${locationLabel} pela Dudit com confirmação imediata!`
  } else {
    metaDescription = `Agende ${service.name} em ${locationLabel}. ${detailsHighlights ? `Detalhes: ${detailsHighlights}. ` : ""}Reserve horários em tempo real direto pela Dudit!`
  }
  metaDescription = metaDescription.replace(/\s+/g, " ").trim().slice(0, 155)

  const pageTitle = isCityBrasil
    ? `${service.name} - Agendar online | Dudit`
    : `${service.name} - Agendar em ${city} | Dudit`

  // 5. Next.js Metadata
  const metadata: Metadata = {
    title: pageTitle,
    description: metaDescription,
    keywords,
    robots: {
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
    alternates: { canonical: serviceUrl },
    openGraph: {
      title: pageTitle,
      description: metaDescription,
      url: serviceUrl,
      siteName: "Dudit",
      images: serviceImages.map((imgUrl) => ({
        url: imgUrl,
        width: 1200,
        height: 630,
        alt: `Agendar ${service.name} em ${locationLabel}`,
      })),
      locale: "pt_BR",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description: metaDescription,
      images: [primaryImage],
    },
    other: {
      "service:price:amount": String(service.price || 0),
      "service:price:currency": "BRL",
    },
  }

  // 6. Schema.org JSON-LD para Service
  const reviewCount = reviews.length
  const avgRating = reviewCount > 0
    ? (reviews.reduce((acc: number, cur: any) => acc + (cur.rating || 0), 0) / reviewCount).toFixed(1)
    : undefined

  const partner = Array.isArray(service.partners) ? service.partners[0] : service.partners
  const storeName = partner?.store_name || "Profissional Dudit"
  const address = partner?.addresses?.[0]

  const providerBusinessType = resolveSchemaBusinessType(
    storeName,
    service.name,
    service.service_type,
    service.category?.name || service.category_name || service.category,
    tags
  )

  const schemaJsonLd: Record<string, any> = {
    "@context": "https://schema.org",
    "@type": "Service",
    name: service.name,
    description: cleanDesc || metaDescription,
    serviceType: serviceTypeName,
    image: serviceImages,
    keywords: keywords.join(", "),
    provider: {
      "@type": providerBusinessType === "LocalBusiness" ? "LocalBusiness" : [providerBusinessType, "LocalBusiness"],
      name: storeName,
      ...(partner?.store_image_url ? { image: partner.store_image_url } : {}),
      ...(address ? {
        address: {
          "@type": "PostalAddress",
          streetAddress: address.street,
          addressLocality: address.city,
          addressRegion: address.state,
          postalCode: address.zip_code,
          addressCountry: "BR",
        },
      } : {}),
      ...(address?.latitude && address?.longitude ? {
        geo: {
          "@type": "GeoCoordinates",
          latitude: address.latitude,
          longitude: address.longitude,
        },
      } : {}),
    },
    ...(details.length > 0 ? {
      additionalProperty: details.map((d) => ({
        "@type": "PropertyValue",
        name: d.name,
        value: d.value,
      })),
    } : {}),
    offers: {
      "@type": "Offer",
      url: serviceUrl,
      priceCurrency: "BRL",
      price: service.price || 0,
      availability: "https://schema.org/InStock",
    },
    ...(!isCityBrasil || (supportsCustomerLocation && address?.latitude && address?.longitude && service.service_max_km) ? {
      areaServed: (supportsCustomerLocation && address?.latitude && address?.longitude && service.service_max_km)
        ? {
            "@type": "GeoCircle",
            geoMidpoint: {
              "@type": "GeoCoordinates",
              latitude: address.latitude,
              longitude: address.longitude,
            },
            geoRadius: Number(service.service_max_km) * 1000,
          }
        : {
            "@type": "City",
            name: city,
          },
    } : {}),
    ...(avgRating && reviewCount > 0 ? {
      aggregateRating: {
        "@type": "AggregateRating",
        ratingValue: avgRating,
        reviewCount,
      },
    } : {}),
  }

  return {
    metadata,
    schemaJsonLd,
    details,
    tags,
    keywords,
    pageTitle,
    metaDescription,
  }
}
