"use server"

import { unstable_cache } from "next/cache"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { getAdminClient } from "@/lib/supabase/admin"
import { requireUser } from "@/lib/auth/authorization"
import { requireRateLimit } from "@/lib/security/require-rate-limit"
import { RateLimitCategory } from "@/lib/rate-limiter"
import { safeRevalidateTag } from "@/lib/utils/revalidation"
import { TAGS } from "@/lib/utils/revalidation-tags"
import { moderateProductContent } from "@/lib/moderation/product-moderation"
import { scheduleDeferredTextModeration } from "@/lib/moderation/deferred-moderation"
import { hasMinimumPlan } from "@/lib/subscription/plan-tier"
import { getPartnerPlan } from "@/lib/services/subscription.service"
import { getR2PublicUrl } from "@/lib/r2/r2-server-config"
import { resolveCityAndStateFromSlug } from "./products"
import { sanitizeUUID } from "@/lib/security/input-sanitizer"
import { getR2ImageUrl } from "@/lib/utils/get-r2-image-url"
import { isUuid } from "@/lib/utils/short-id"
import {
  rankAndDiversifyCommunityVideos,
  type CommunityVideoGeoScope,
} from "@/lib/marketplace/video-ranking"
import { listActivePromotionsInBatch } from "@/app/actions/shared/promotions"
import { computeItemDisplayPrice } from "@/lib/services/pricing-engine"
import { getProductUrl, getServiceUrl, getCollectionUrl } from "@/lib/utils/url-generator"
import { getPrimaryProductDisplayImage } from "@/lib/utils/product-display-images"

type ActionResult<T = void> = { success: true; data?: T } | { success: false; error: string }

export interface CommunityVideoLinkedItem {
  id: string
  name: string
  type: "product" | "service" | "collection"
  price?: number | null
  displayPrice?: number
  referencePrice?: number | null
  discountPercent?: number
  hasDiscount?: boolean
  showPrice?: boolean
  itemsCount?: number
  imageUrl?: string | null
  url?: string | null
}

export interface CommunityVideoItem {
  id: string
  partner_id: string
  store_id?: string | null
  title: string | null
  description: string | null
  video_url: string
  video_thumbnail: string
  duration: number
  linked_item_type: "product" | "service" | "collection" | null
  linked_item_id: string | null
  moderation_status: string
  views_count: number
  clicks_count: number
  likes_count?: number
  views_last_30_days?: number
  clicks_last_30_days?: number
  orders_origin_count: number
  published_at: string | null
  created_at: string
  linked_collection_short_id?: string | null
  linked_item?: CommunityVideoLinkedItem | null
  geo_scope?: CommunityVideoGeoScope
  is_fallback?: boolean
  partner?: { name?: string; store_image_url?: string | null; short_id?: string | null; id?: string | null; slug?: string | null; city?: string | null; state?: string | null } | null
}

function normalizeLocationText(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
}

async function _fetchCommunityVideosUncached(
  citySlug?: string,
  cursor?: string,
  limit = 16,
  excludeIds?: string[],
): Promise<{
  items: CommunityVideoItem[]
  nextCursor: string | null
  hasMore: boolean
}> {
  const admin = getAdminClient()
  const safeLimit = Math.min(Math.max(Math.floor(Number(limit) || 16), 1), 32)
  const safeExcludeIds = Array.isArray(excludeIds)
    ? [...new Set(excludeIds.filter((id): id is string => typeof id === "string" && isUuid(id)))].slice(0, 300)
    : []
  const excludeSet = new Set(safeExcludeIds)
  const useNotInFilter = safeExcludeIds.length > 0 && safeExcludeIds.length <= 100
  const useCursorFilter = Boolean(cursor) && !useNotInFilter

  // 1. Resolve target geography (city route, state route, or national)
  let targetCityNorm: string | null = null
  let targetStateUf: string | null = null
  const isStateSlug = Boolean(citySlug && citySlug.startsWith("estado-"))
  const isCitySlug = Boolean(citySlug && citySlug !== "brasil" && !isStateSlug)

  if (isCitySlug && citySlug) {
    const resolved = await resolveCityAndStateFromSlug(citySlug)
    if (resolved) {
      targetCityNorm = normalizeLocationText(resolved.city)
      targetStateUf = resolved.state.trim().toUpperCase()
    }
  } else if (isStateSlug && citySlug) {
    targetStateUf = citySlug.replace("estado-", "").toUpperCase()
  }

  // 2. Fetch state stores (covers both city + state in 1 query) and national video pool in parallel
  const nationalPoolSize = Math.max(safeLimit * 3, 48)
  const localPoolSize = Math.max(safeLimit * 2, 32)

  let nationalQuery = admin
    .from("community_videos")
    .select("*")
    .eq("moderation_status", "approved")
    .order("published_at", { ascending: false })
    .limit(nationalPoolSize)

  if (useNotInFilter) {
    nationalQuery = nationalQuery.not("id", "in", `(${safeExcludeIds.join(",")})`)
  } else if (useCursorFilter && cursor) {
    nationalQuery = nationalQuery.lt("published_at", cursor)
  }

  const [stateStoresRes, nationalVideosRes] = await Promise.all([
    targetStateUf
      ? admin
          .from("stores")
          .select("id, partner_id, addresses!store_id!inner(city, state)")
          .eq("is_active", true)
          .ilike("addresses.state", targetStateUf)
      : Promise.resolve({ data: null as any[] | null }),
    nationalQuery,
  ])

  const cityStoreIds = new Set<string>()
  const cityPartnerIds = new Set<string>()
  const stateStoreIds = new Set<string>()
  const statePartnerIds = new Set<string>()

  for (const s of (stateStoresRes.data || []) as any[]) {
    if (s.id) stateStoreIds.add(s.id)
    if (s.partner_id) statePartnerIds.add(s.partner_id)

    if (targetCityNorm) {
      const addrs = Array.isArray(s.addresses) ? s.addresses : s.addresses ? [s.addresses] : []
      const matchesCity = addrs.some(
        (a: any) => normalizeLocationText(a?.city) === targetCityNorm,
      )
      if (matchesCity) {
        if (s.id) cityStoreIds.add(s.id)
        if (s.partner_id) cityPartnerIds.add(s.partner_id)
      }
    }
  }

  // If we have local/state partners, also fetch a dedicated local/state slice so older local videos
  // aren't pushed out by national volume.
  let localVideos: CommunityVideoItem[] = []
  if (statePartnerIds.size > 0) {
    let localQuery = admin
      .from("community_videos")
      .select("*")
      .eq("moderation_status", "approved")
      .in("partner_id", Array.from(statePartnerIds))
      .order("published_at", { ascending: false })
      .limit(localPoolSize)

    if (useNotInFilter) {
      localQuery = localQuery.not("id", "in", `(${safeExcludeIds.join(",")})`)
    } else if (useCursorFilter && cursor) {
      localQuery = localQuery.lt("published_at", cursor)
    }
    const { data: localData } = await localQuery
    localVideos = (localData || []) as CommunityVideoItem[]
  }

  // 3. Deduplicate candidate pool and tag geographic scope (city -> state -> national)
  const candidateMap = new Map<string, CommunityVideoItem>()
  for (const v of localVideos) {
    if (!excludeSet.has(v.id)) {
      candidateMap.set(v.id, v)
    }
  }
  for (const v of ((nationalVideosRes.data || []) as CommunityVideoItem[])) {
    if (!excludeSet.has(v.id) && !candidateMap.has(v.id)) {
      candidateMap.set(v.id, v)
    }
  }

  const candidates = Array.from(candidateMap.values()).map((video) => {
    let geoScope: CommunityVideoGeoScope = "national"
    if (targetCityNorm) {
      const inCity =
        (video.store_id && cityStoreIds.has(video.store_id)) ||
        (!video.store_id && cityPartnerIds.has(video.partner_id))
      const inState =
        (video.store_id && stateStoreIds.has(video.store_id)) ||
        (!video.store_id && statePartnerIds.has(video.partner_id))
      if (inCity) geoScope = "city"
      else if (inState) geoScope = "state"
    } else if (targetStateUf) {
      const inState =
        (video.store_id && stateStoreIds.has(video.store_id)) ||
        (!video.store_id && statePartnerIds.has(video.partner_id))
      if (inState) geoScope = "state"
    }

    const isFallback = targetCityNorm
      ? geoScope !== "city"
      : targetStateUf
        ? geoScope !== "state"
        : false

    return {
      ...video,
      likes_count: Number((video as any).likes_count ?? 0),
      geo_scope: geoScope,
      is_fallback: isFallback,
    }
  })

  // 4. Fair meritocratic ranking + seller diversity, preserving geo tier priority
  const rankedAll = rankAndDiversifyCommunityVideos(candidates, {
    limit: safeLimit + 1,
    maxConsecutive: 1,
    maxPerStore: 2,
  })
  const hasMore = rankedAll.length > safeLimit
  const items = rankedAll.slice(0, safeLimit)
  let nextCursor: string | null = null
  if (hasMore && items.length > 0) {
    let oldestTs = cursor ? new Date(cursor).getTime() : Number.POSITIVE_INFINITY
    let oldestIso: string | null = cursor || null
    for (const item of items) {
      const iso = item.published_at || item.created_at
      if (!iso) continue
      const ts = new Date(iso).getTime()
      if (Number.isFinite(ts) && ts < oldestTs) {
        oldestTs = ts
        oldestIso = iso
      }
    }
    nextCursor = oldestIso
  }

  if (items.length === 0) {
    return { items: [], nextCursor: null, hasMore: false }
  }

  // 5. Batch-enrich ONLY the final selected items (stores + linked products/services/collections)
  const partnerIds = [...new Set(items.map((i) => i.partner_id).filter(Boolean))]
  const storeIds = [...new Set(items.map((i) => i.store_id).filter(Boolean))] as string[]

  const productItems = items.filter(
    (i) => i.linked_item_type === "product" && i.linked_item_id && isUuid(i.linked_item_id),
  )
  const serviceItems = items.filter(
    (i) => i.linked_item_type === "service" && i.linked_item_id && isUuid(i.linked_item_id),
  )
  const collectionItems = items.filter(
    (i) => i.linked_item_type === "collection" && i.linked_item_id,
  )

  const linkedPartnerIds = [
    ...new Set(
      [...productItems, ...serviceItems]
        .map((i) => i.partner_id)
        .filter(Boolean),
    ),
  ]

  const [storesRes, productsRes, servicesRes, collectionsRes, promotionsMap] = await Promise.all([
    (async () => {
      if (partnerIds.length === 0 && storeIds.length === 0) return []
      let storeQuery = admin
        .from("stores")
        .select("id, short_id, slug, name, logo_url, partner_id, addresses!store_id!left(city, state)")
        .eq("is_active", true)

      const conditions: string[] = []
      if (storeIds.length > 0) conditions.push(`id.in.(${storeIds.join(",")})`)
      if (partnerIds.length > 0) conditions.push(`partner_id.in.(${partnerIds.join(",")})`)

      if (conditions.length === 1) {
        if (storeIds.length > 0 && partnerIds.length === 0) {
          storeQuery = storeQuery.in("id", storeIds)
        } else {
          storeQuery = storeQuery.in("partner_id", partnerIds)
        }
      } else if (conditions.length > 1) {
        storeQuery = storeQuery.or(conditions.join(","))
      }

      const { data: stores, error: storeError } = await storeQuery
      if (storeError) console.error("[getCommunityVideos] Store query error:", storeError)
      return stores || []
    })(),
    (async () => {
      if (productItems.length === 0) return [] as any[]
      const pIds = [...new Set(productItems.map((i) => i.linked_item_id!))]
      const { data, error } = await admin
        .from("products")
        .select("id, name, price, promotional_price, images, show_price_in_store, show_in_marketplace, deleted_at, short_id, partner_id")
        .in("id", pIds)
      if (error) console.error("[getCommunityVideos] Products query error:", error)
      return (data || []).filter((p: any) => p.show_in_marketplace !== false && !p.deleted_at)
    })(),
    (async () => {
      if (serviceItems.length === 0) return [] as any[]
      const sIds = [...new Set(serviceItems.map((i) => i.linked_item_id!))]
      const { data, error } = await admin
        .from("services")
        .select("id, name, price, promotional_price, images, show_price_in_store, show_in_marketplace, deleted_at, short_id, partner_id")
        .in("id", sIds)
      if (error) console.error("[getCommunityVideos] Services query error:", error)
      return (data || []).filter((s: any) => s.show_in_marketplace !== false && !s.deleted_at)
    })(),
    (async () => {
      if (collectionItems.length === 0) return [] as any[]
      const colUuids = collectionItems.map((i) => i.linked_item_id!).filter(isUuid)
      const colShortIds = collectionItems.map((i) => i.linked_item_id!).filter((id) => !isUuid(id))
      let colQuery = admin.from("collections").select("id, name, short_id, cover_url, items_count")
      if (colUuids.length > 0 && colShortIds.length > 0) {
        colQuery = colQuery.or(`id.in.(${colUuids.join(",")}),short_id.in.(${colShortIds.join(",")})`)
      } else if (colUuids.length > 0) {
        colQuery = colQuery.in("id", colUuids)
      } else if (colShortIds.length > 0) {
        colQuery = colQuery.in("short_id", colShortIds)
      }
      const { data } = await colQuery
      return data || []
    })(),
    linkedPartnerIds.length > 0
      ? listActivePromotionsInBatch(linkedPartnerIds).catch(() => ({} as Record<string, any[]>))
      : Promise.resolve({} as Record<string, any[]>),
  ])

  type StoreRow = {
    id: string
    name: string | null
    logo_url: string | null
    partner_id: string
    short_id: string | null
    slug: string | null
    addresses?: { city: string | null; state: string | null }[] | null
  }
  const storeByPartnerMap = new Map<string, StoreRow>()
  const storeByIdMap = new Map<string, StoreRow>()

  for (const s of storesRes as StoreRow[]) {
    if (s.id) storeByIdMap.set(s.id, s)
    if (s.partner_id && !storeByPartnerMap.has(s.partner_id)) storeByPartnerMap.set(s.partner_id, s)
  }

  for (const item of items) {
    const s = (item.store_id ? storeByIdMap.get(item.store_id) : null) || storeByPartnerMap.get(item.partner_id)
    const storeName = s?.name || "Loja parceira"
    item.partner = {
      name: storeName,
      store_image_url: s?.logo_url || null,
      short_id: s?.short_id || null,
      id: s?.id || null,
      slug: s?.slug || null,
      city: s?.addresses?.[0]?.city || null,
      state: s?.addresses?.[0]?.state || null,
    }
  }

  // Attach enriched linked products
  if (productsRes.length > 0) {
    const prodMap = new Map<string, any>(productsRes.map((p: any) => [p.id, p]))
    for (const item of productItems) {
      const p = prodMap.get(item.linked_item_id!)
      if (!p) continue
      const partnerPromos = (promotionsMap as Record<string, any[]>)[p.partner_id] || []
      const unitPrice = Number(p.price) || 0
      const individualPromo = p.promotional_price ? Number(p.promotional_price) : null
      const pricing = computeItemDisplayPrice(unitPrice, individualPromo, partnerPromos, {
        productId: p.id,
      })
      const storeRow = (item.store_id ? storeByIdMap.get(item.store_id) : null) || storeByPartnerMap.get(item.partner_id)
      const urlPartner = storeRow || { id: p.partner_id }

      item.linked_item = {
        id: p.id,
        name: p.name,
        type: "product",
        price: pricing.bestPrice,
        displayPrice: pricing.bestPrice,
        referencePrice: pricing.referencePrice || null,
        discountPercent: pricing.discountPercent,
        hasDiscount: pricing.hasDiscount,
        showPrice: p.show_price_in_store !== false,
        imageUrl: getPrimaryProductDisplayImage(p),
        url: getProductUrl(p, urlPartner),
      }
    }
  }

  // Attach enriched linked services
  if (servicesRes.length > 0) {
    const servMap = new Map<string, any>(servicesRes.map((s: any) => [s.id, s]))
    for (const item of serviceItems) {
      const s = servMap.get(item.linked_item_id!)
      if (!s) continue
      const partnerPromos = (promotionsMap as Record<string, any[]>)[s.partner_id] || []
      const unitPrice = Number(s.price) || 0
      const individualPromo = s.promotional_price ? Number(s.promotional_price) : null
      const pricing = computeItemDisplayPrice(unitPrice, individualPromo, partnerPromos, {
        serviceId: s.id,
      })
      const rawImages = s.images
      const img =
        Array.isArray(rawImages) && rawImages.length > 0
          ? getR2ImageUrl(rawImages[0], "thumb")
          : typeof rawImages === "string" && rawImages
            ? getR2ImageUrl(rawImages, "thumb")
            : "/images/Placeholder.png"
      const storeRow = (item.store_id ? storeByIdMap.get(item.store_id) : null) || storeByPartnerMap.get(item.partner_id)
      const urlPartner = storeRow || { id: s.partner_id }

      item.linked_item = {
        id: s.id,
        name: s.name,
        type: "service",
        price: pricing.bestPrice,
        displayPrice: pricing.bestPrice,
        referencePrice: pricing.referencePrice || null,
        discountPercent: pricing.discountPercent,
        hasDiscount: pricing.hasDiscount,
        showPrice: s.show_price_in_store !== false,
        imageUrl: img,
        url: getServiceUrl(s, urlPartner),
      }
    }
  }

  // Attach enriched linked collections
  if (collectionsRes.length > 0) {
    const colById = new Map<string, any>(collectionsRes.map((c: any) => [c.id, c]))
    const colByShort = new Map<string, any>(collectionsRes.map((c: any) => [c.short_id, c]))
    for (const item of collectionItems) {
      const c = colById.get(item.linked_item_id!) || colByShort.get(item.linked_item_id!)
      if (!c) continue
      item.linked_collection_short_id = c.short_id || null
      item.linked_item = {
        id: c.id,
        name: c.name,
        type: "collection",
        itemsCount: c.items_count || 0,
        imageUrl: c.cover_url
          ? c.cover_url.startsWith("http")
            ? c.cover_url
            : getR2ImageUrl(c.cover_url, "thumb")
          : "/images/Placeholder.png",
        url: getCollectionUrl({ short_id: c.short_id, id: c.id }),
      }
    }
  }

  return { items, nextCursor, hasMore }
}

const getCachedCommunityVideosFirstPage = unstable_cache(
  (cityKey: string, limit: number) =>
    _fetchCommunityVideosUncached(cityKey === "__all__" ? undefined : cityKey, undefined, limit),
  ["community-videos-first-page-v4"],
  { revalidate: 120, tags: ["community-videos"] }
)

export async function getCommunityVideos(
  citySlug?: string,
  cursor?: string,
  limit = 16,
  excludeIds?: string[],
): Promise<{
  items: CommunityVideoItem[]
  nextCursor: string | null
  hasMore: boolean
}> {
  const safeLimit = Math.min(Math.max(Math.floor(Number(limit) || 16), 1), 32)
  const hasExcludeIds = Array.isArray(excludeIds) && excludeIds.length > 0
  if (!cursor && !hasExcludeIds) {
    return getCachedCommunityVideosFirstPage(citySlug || "__all__", safeLimit)
  }
  return _fetchCommunityVideosUncached(citySlug, cursor, safeLimit, excludeIds)
}

export async function getPartnerCommunityVideos(partnerId: string, cursor?: string, limit = 20): Promise<{
  items: CommunityVideoItem[]
  nextCursor: string | null
  hasMore: boolean
}> {
  const supabase = await getSupabaseServerClient()

  let query = supabase
    .from("community_videos")
    .select("*")
    .eq("partner_id", partnerId)
    .order("created_at", { ascending: false })
    .limit(limit + 1)

  if (cursor) {
    query = query.lt("created_at", cursor)
  }

  const { data } = await query
  const hasMore = data ? data.length > limit : false
  const items = data ? data.slice(0, limit) as CommunityVideoItem[] : []
  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].created_at : null

  if (items.length > 0) {
    const collectionItems = items.filter(i => i.linked_item_type === "collection" && i.linked_item_id)
    const productItems = items.filter(i => i.linked_item_type === "product" && i.linked_item_id && isUuid(i.linked_item_id))
    const serviceItems = items.filter(i => i.linked_item_type === "service" && i.linked_item_id && isUuid(i.linked_item_id))

    const [collectionsRes, productsRes, servicesRes] = await Promise.all([
      (async () => {
        if (collectionItems.length === 0) return null
        const colUuids = collectionItems.map(i => i.linked_item_id!).filter(isUuid)
        const colShortIds = collectionItems.map(i => i.linked_item_id!).filter(id => !isUuid(id))
        let colQuery = supabase.from("collections").select("id, name, short_id, cover_url")
        if (colUuids.length > 0 && colShortIds.length > 0) {
          colQuery = colQuery.or(`id.in.(${colUuids.join(",")}),short_id.in.(${colShortIds.join(",")})`)
        } else if (colUuids.length > 0) {
          colQuery = colQuery.in("id", colUuids)
        } else if (colShortIds.length > 0) {
          colQuery = colQuery.in("short_id", colShortIds)
        }
        const { data } = await colQuery
        return data || []
      })(),
      (async () => {
        if (productItems.length === 0) return null
        const pIds = [...new Set(productItems.map(i => i.linked_item_id!))]
        const { data } = await supabase
          .from("products")
          .select("id, name, price, promotional_price, images")
          .in("id", pIds)
        return data || []
      })(),
      (async () => {
        if (serviceItems.length === 0) return null
        const sIds = [...new Set(serviceItems.map(i => i.linked_item_id!))]
        const { data } = await supabase
          .from("services")
          .select("id, name, price, promotional_price, images")
          .in("id", sIds)
        return data || []
      })(),
    ])

    if (collectionsRes) {
      const colById = new Map(collectionsRes.map(c => [c.id, c]))
      const colByShort = new Map(collectionsRes.map(c => [c.short_id, c]))

      for (const item of collectionItems) {
        const c = colById.get(item.linked_item_id!) || colByShort.get(item.linked_item_id!)
        if (c) {
          item.linked_collection_short_id = c.short_id || null
          item.linked_item = {
            id: c.id,
            name: c.name,
            type: "collection",
            imageUrl: c.cover_url ? (c.cover_url.startsWith("http") ? c.cover_url : getR2ImageUrl(c.cover_url)) : null,
          }
        }
      }
    }

    if (productsRes) {
      const prodMap = new Map(productsRes.map(p => [p.id, p]))
      for (const item of productItems) {
        const p = prodMap.get(item.linked_item_id!)
        if (p) {
          const rawImages = p.images
          let img: string | null = null
          if (Array.isArray(rawImages) && rawImages.length > 0) {
            img = getR2ImageUrl(rawImages[0])
          } else if (typeof rawImages === "string" && rawImages) {
            img = getR2ImageUrl(rawImages)
          }
          item.linked_item = {
            id: p.id,
            name: p.name,
            type: "product",
            price: p.promotional_price != null ? Number(p.promotional_price) : (p.price != null ? Number(p.price) : null),
            imageUrl: img,
          }
        }
      }
    }

    if (servicesRes) {
      const servMap = new Map(servicesRes.map(s => [s.id, s]))
      for (const item of serviceItems) {
        const s = servMap.get(item.linked_item_id!)
        if (s) {
          const rawImages = s.images
          let img: string | null = null
          if (Array.isArray(rawImages) && rawImages.length > 0) {
            img = getR2ImageUrl(rawImages[0])
          } else if (typeof rawImages === "string" && rawImages) {
            img = getR2ImageUrl(rawImages)
          }
          item.linked_item = {
            id: s.id,
            name: s.name,
            type: "service",
            price: s.promotional_price != null ? Number(s.promotional_price) : (s.price != null ? Number(s.price) : null),
            imageUrl: img,
          }
        }
      }
    }
  }

  return { items, nextCursor, hasMore }
}

async function resolveCollectionLinkedId(
  collectionRef: string
): Promise<{ ok: true; id: string } | { ok: false }> {
  const admin = getAdminClient()
  const ref = collectionRef.trim()
  if (!ref) return { ok: false }

  let query = admin.from("collections").select("id, short_id")
  if (isUuid(ref)) {
    query = query.eq("id", ref)
  } else {
    query = query.eq("short_id", ref)
  }

  const { data, error } = await query.maybeSingle()
  if (error || !data) return { ok: false }
  return { ok: true, id: data.short_id || data.id }
}

export async function createCommunityVideo(data: {
  title?: string
  description?: string
  videoUrl: string
  videoThumbnail: string
  duration: number
  storeId?: string | null
  linkedItemType?: "product" | "service" | "collection" | null
  linkedItemId?: string | null
}): Promise<ActionResult<{ id: string }>> {
  try {
    await requireRateLimit(RateLimitCategory.COMMUNITY_VIDEO_UPLOAD)
    const user = await requireUser()

    const supabase = await getSupabaseServerClient()
    const { data: partner } = await supabase
      .from("partners")
      .select("id, user_id")
      .eq("user_id", user.id)
      .single()

    if (!partner) return { success: false, error: "Partner não encontrado" }

    const plan = await getPartnerPlan(partner.id)
    const planSlug = plan.slug

    if (!hasMinimumPlan(planSlug, "crescer")) {
      return { success: false, error: "Vídeos da comunidade não disponíveis no seu plano. Faça upgrade para Crescer ou Escalar." }
    }

    const admin = getAdminClient()
    const { data: monthlyCount } = await admin.rpc("get_partner_video_monthly_count", { p_partner_id: partner.id })
    const { data: weeklyCount } = await admin.rpc("get_partner_video_weekly_count", { p_partner_id: partner.id })

    if (planSlug === "crescer" && monthlyCount >= 1) {
      return { success: false, error: "Limite do plano Crescer: 1 vídeo por mês. Faça upgrade para Escalar para publicar mais." }
    }
    if (planSlug === "escalar" && weeklyCount >= 1) {
      return { success: false, error: "Limite do plano Escalar: 1 vídeo por semana." }
    }

    const textsToModerate: string[] = []
    if (data.title?.trim()) textsToModerate.push(data.title.trim())
    if (data.description?.trim()) textsToModerate.push(data.description.trim())

    let moderationDeferred = false
    if (textsToModerate.length > 0) {
      const moderation = await moderateProductContent({
        name: data.title,
        description: data.description,
        userId: partner.id,
      })
      if (!moderation.valid) {
        return { success: false, error: moderation.error || "Conteúdo não aprovado pela moderação" }
      }
      moderationDeferred = !!moderation.infraFailure
    }

    let linkedItemType = data.linkedItemType || null
    let linkedItemId = data.linkedItemId?.trim() || null

    if (linkedItemType === "collection" && linkedItemId) {
      const collection = await resolveCollectionLinkedId(linkedItemId)
      if (!collection.ok) {
        return { success: false, error: "Coleção não encontrada. Verifique o link informado." }
      }
      linkedItemId = collection.id
    }

    const { data: video, error } = await supabase
      .from("community_videos")
      .insert({
        partner_id: partner.id,
        store_id: data.storeId || null,
        title: data.title?.trim().substring(0, 150) || null,
        description: data.description?.trim() || null,
        video_url: data.videoUrl,
        video_thumbnail: data.videoThumbnail,
        duration: data.duration,
        linked_item_type: linkedItemType,
        linked_item_id: linkedItemId,
        moderation_status: "pending_moderation",
      })
      .select("id")
      .single()

    if (error) return { success: false, error: error.message }

    // Vídeo já nasce pending (revisão manual). Se a IA estourou o timeout,
    // re-checa em background só para reprovar conteúdo obviamente impróprio.
    if (moderationDeferred) {
      await scheduleDeferredTextModeration({
        entityType: "community_video",
        entityId: video.id,
        partnerId: partner.id,
        autoApprove: false,
        texts: [data.title, data.description],
      })
    }

    await safeRevalidateTag(TAGS.communityVideos)
    return { success: true, data: { id: video.id } }
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao criar vídeo" }
  }
}

export async function updateCommunityVideo(
  id: string,
  data: {
    title?: string
    description?: string
    linkedItemType?: "product" | "service" | "collection" | null
    linkedItemId?: string | null
  }
): Promise<ActionResult> {
  try {
    const user = await requireUser()
    const supabase = await getSupabaseServerClient()

    const { data: partner } = await supabase
      .from("partners")
      .select("id")
      .eq("user_id", user.id)
      .single()

    if (!partner) return { success: false, error: "Partner não encontrado" }

    const { data: existingVideo } = await supabase
      .from("community_videos")
      .select("title, description")
      .eq("id", id)
      .eq("partner_id", partner.id)
      .maybeSingle()

    const currentTitle = typeof existingVideo?.title === "string" ? existingVideo.title.trim() : null
    const currentDescription =
      typeof existingVideo?.description === "string" ? existingVideo.description.trim() : null
    const titleChanged =
      data.title !== undefined && (currentTitle === null || data.title.trim() !== currentTitle)
    const descriptionChanged =
      data.description !== undefined &&
      (currentDescription === null || data.description.trim() !== currentDescription)

    let moderationDeferred = false
    if (titleChanged || descriptionChanged) {
      const moderation = await moderateProductContent({
        name: titleChanged ? data.title : undefined,
        description: descriptionChanged ? data.description : undefined,
        userId: partner.id,
      })
      if (!moderation.valid) {
        return { success: false, error: moderation.error || "Conteúdo não aprovado pela moderação" }
      }
      moderationDeferred = !!moderation.infraFailure
    }

    let resolvedLinkedItemId = data.linkedItemId?.trim() || null
    if (data.linkedItemType === "collection" && resolvedLinkedItemId) {
      const collection = await resolveCollectionLinkedId(resolvedLinkedItemId)
      if (!collection.ok) {
        return { success: false, error: "Coleção não encontrada. Verifique o link informado." }
      }
      resolvedLinkedItemId = collection.id
    }

    const updateData: Record<string, any> = { updated_at: new Date().toISOString() }
    if (data.title !== undefined) updateData.title = data.title.trim().substring(0, 150) || null
    if (data.description !== undefined) updateData.description = data.description.trim() || null
    if (data.linkedItemType !== undefined) updateData.linked_item_type = data.linkedItemType
    if (data.linkedItemId !== undefined) updateData.linked_item_id = resolvedLinkedItemId

    const { error } = await supabase
      .from("community_videos")
      .update(updateData)
      .eq("id", id)
      .eq("partner_id", partner.id)

    if (error) return { success: false, error: error.message }

    if (moderationDeferred) {
      await scheduleDeferredTextModeration({
        entityType: "community_video",
        entityId: id,
        partnerId: partner.id,
        autoApprove: false,
        texts: [data.title, data.description],
      })
    }

    await safeRevalidateTag(TAGS.communityVideo(id))
    await safeRevalidateTag(TAGS.communityVideos)
    return { success: true }
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao atualizar vídeo" }
  }
}

export async function deleteCommunityVideo(id: string): Promise<ActionResult> {
  try {
    const user = await requireUser()
    const supabase = await getSupabaseServerClient()

    const { data: partner } = await supabase
      .from("partners")
      .select("id")
      .eq("user_id", user.id)
      .single()

    if (!partner) return { success: false, error: "Partner não encontrado" }

    const { error } = await supabase
      .from("community_videos")
      .delete()
      .eq("id", id)
      .eq("partner_id", partner.id)

    if (error) return { success: false, error: error.message }

    await safeRevalidateTag(TAGS.communityVideos)
    return { success: true }
  } catch (err: any) {
    return { success: false, error: err.message || "Erro ao excluir vídeo" }
  }
}

export async function deleteCommunityVideosInBatch(ids: string[]): Promise<ActionResult> {
    try {
        const user = await requireUser()
        const supabase = await getSupabaseServerClient()

        const { data: partner } = await supabase
            .from("partners")
            .select("id")
            .eq("user_id", user.id)
            .single()

        if (!partner) return { success: false, error: "Partner não encontrado" }

        const { error } = await supabase
            .from("community_videos")
            .delete()
            .eq("partner_id", partner.id)
            .in("id", ids)

        if (error) return { success: false, error: error.message }

        await safeRevalidateTag(TAGS.communityVideos)
        return { success: true }
    } catch (err: any) {
        return { success: false, error: err.message || "Erro ao excluir vídeos" }
    }
}

export async function recordVideoView(id: string): Promise<void> {
  try {
    const videoId = sanitizeUUID(id)
    if (!videoId) return
    const rateLimit = await requireRateLimit(RateLimitCategory.API_GENERAL)
    if (!rateLimit.success) return
    const admin = getAdminClient()
    await admin.rpc("increment_community_video_views", { p_video_id: videoId })
  } catch {
    // fire-and-forget
  }
}

export async function recordVideoClick(id: string): Promise<void> {
  try {
    const videoId = sanitizeUUID(id)
    if (!videoId) return
    const rateLimit = await requireRateLimit(RateLimitCategory.API_GENERAL)
    if (!rateLimit.success) return
    const admin = getAdminClient()
    await admin.rpc("increment_community_video_clicks", { p_video_id: videoId })
  } catch {
    // fire-and-forget
  }
}

export async function toggleCommunityVideoLike(
  id: string,
): Promise<ActionResult<{ liked: boolean; likesCount: number }>> {
  try {
    const videoId = sanitizeUUID(id)
    if (!videoId) return { success: false, error: "Vídeo inválido" }

    const rateLimit = await requireRateLimit(RateLimitCategory.API_GENERAL)
    if (!rateLimit.success) {
      return { success: false, error: "Muitas tentativas. Aguarde um instante." }
    }

    const user = await requireUser()
    const admin = getAdminClient()

    const { data, error } = await admin.rpc("toggle_community_video_like", {
      p_video_id: videoId,
      p_user_id: user.id,
    })

    if (error) {
      return { success: false, error: "Não foi possível registrar sua curtida agora." }
    }

    const row = Array.isArray(data) ? data[0] : data
    if (!row) {
      return { success: false, error: "Vídeo não encontrado." }
    }

    return {
      success: true,
      data: {
        liked: Boolean(row.liked),
        likesCount: Number(row.likes_count ?? 0),
      },
    }
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Faça login para curtir vídeos.",
    }
  }
}

export async function getUserLikedCommunityVideoIds(videoIds: string[]): Promise<string[]> {
  try {
    if (!Array.isArray(videoIds) || videoIds.length === 0) return []
    const validIds = videoIds.map((id) => sanitizeUUID(id)).filter((id): id is string => Boolean(id))
    if (validIds.length === 0) return []

    const supabase = await getSupabaseServerClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.id) return []

    const { data, error } = await supabase
      .from("community_video_likes")
      .select("video_id")
      .eq("user_id", user.id)
      .in("video_id", validIds)

    if (error || !data) return []
    return data.map((r: any) => r.video_id).filter(Boolean)
  } catch {
    return []
  }
}

export async function getCommunityVideoById(id: string): Promise<CommunityVideoItem | null> {
  try {
    const videoId = sanitizeUUID(id)
    if (!videoId) return null

    const admin = getAdminClient()
    const { data: rawVideo } = await admin
      .from("community_videos")
      .select("*")
      .eq("id", videoId)
      .eq("moderation_status", "approved")
      .maybeSingle()

    if (!rawVideo) return null

    const video: CommunityVideoItem = {
      ...(rawVideo as any),
      likes_count: Number((rawVideo as any).likes_count ?? 0),
    }

    let storeQuery = admin
      .from("stores")
      .select("id, short_id, slug, name, logo_url, partner_id, addresses!store_id!left(city, state)")
      .eq("is_active", true)

    storeQuery = video.store_id
      ? storeQuery.eq("id", video.store_id)
      : storeQuery.eq("partner_id", video.partner_id)

    const { data: storeRow } = await storeQuery.limit(1).maybeSingle()
    const s = storeRow as any

    video.partner = {
      name: s?.name || "Loja parceira",
      store_image_url: s?.logo_url || null,
      short_id: s?.short_id || null,
      id: s?.id || null,
      slug: s?.slug || null,
      city: s?.addresses?.[0]?.city || null,
      state: s?.addresses?.[0]?.state || null,
    }

    return video
  } catch {
    return null
  }
}

export async function getVideoLinkedItemSummary(
  type: "product" | "service",
  id: string
): Promise<{ id: string; name: string; price: number | null; imageUrl: string | null } | null> {
  try {
    const supabase = await getSupabaseServerClient()
    if (type === "product") {
      const { data: p } = await supabase
        .from("products")
        .select("id, name, price, promotional_price, images")
        .eq("id", id)
        .maybeSingle()
      if (!p) return null
      const rawImages = p.images
      let img: string | null = null
      if (Array.isArray(rawImages) && rawImages.length > 0) {
        img = getR2ImageUrl(rawImages[0])
      } else if (typeof rawImages === "string" && rawImages) {
        img = getR2ImageUrl(rawImages)
      }
      return {
        id: p.id,
        name: p.name,
        price: p.promotional_price != null ? Number(p.promotional_price) : (p.price != null ? Number(p.price) : null),
        imageUrl: img,
      }
    } else if (type === "service") {
      const { data: s } = await supabase
        .from("services")
        .select("id, name, price, promotional_price, images")
        .eq("id", id)
        .maybeSingle()
      if (!s) return null
      const rawImages = s.images
      let img: string | null = null
      if (Array.isArray(rawImages) && rawImages.length > 0) {
        img = getR2ImageUrl(rawImages[0])
      } else if (typeof rawImages === "string" && rawImages) {
        img = getR2ImageUrl(rawImages)
      }
      return {
        id: s.id,
        name: s.name,
        price: s.promotional_price != null ? Number(s.promotional_price) : (s.price != null ? Number(s.price) : null),
        imageUrl: img,
      }
    }
    return null
  } catch {
    return null
  }
}
