"use server"

import { getAdminClient } from "@/lib/supabase/admin"
import type { MarketplaceVertical } from "@/lib/marketplace/verticals"
import { isStoreDeliveryActive } from "@/lib/services/location.service"

export interface CityOfferCoupon {
  code: string
  label: string
  discountType: "percentage" | "fixed" | "free_shipping"
  discountValue: number | null
  minCartValue: number | null
  firstPurchaseOnly: boolean
}

export interface CityOfferStore {
  partnerId: string
  storeId: string
  storeShortId?: string | null
  storeName: string
  storeSlug: string
  storeAvatar: string | null
  category: string | null
  city: string | null
  state: string | null
  hasQrBoost: boolean
  cashbackPercentage: number | null
  cashbackValidityDays: number | null
  topCoupon: CityOfferCoupon | null
}

function normalizeText(value?: string | null): string {
  if (!value) return ""
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

function parseLocationFromSlug(citySlug?: string | null): { city?: string; state?: string } {
  if (!citySlug) return {}
  const cleaned = citySlug.trim().toLowerCase()
  if (!cleaned || cleaned === "brasil") return {}
  if (cleaned.startsWith("estado-")) {
    const uf = cleaned.replace("estado-", "").toUpperCase()
    return uf.length === 2 ? { state: uf } : {}
  }
  const match = cleaned.match(/^(.+)-([a-z]{2})$/)
  if (match) {
    return {
      city: match[1].replace(/-/g, " "),
      state: match[2].toUpperCase(),
    }
  }
  return {}
}

function formatCouponLabel(coupon: {
  discount_type: string
  discount_value: number | null
}): string {
  if (coupon.discount_type === "free_shipping") return "Frete Grátis"
  const val = Number(coupon.discount_value || 0)
  if (coupon.discount_type === "percentage") {
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1).replace(".", ",")}% OFF`
  }
  return `R$ ${val.toFixed(2).replace(".", ",")} OFF`
}

function scoreCouponValue(coupon: {
  discount_type: string
  discount_value: number | null
}): number {
  if (coupon.discount_type === "percentage") return Number(coupon.discount_value || 0) * 2
  if (coupon.discount_type === "fixed") return Number(coupon.discount_value || 0)
  if (coupon.discount_type === "free_shipping") return 15
  return 0
}

/**
 * Fetches stores in the user's city (or state fallback) that offer active
 * marketplace-visible coupons and/or automatic store cashback.
 *
 * Supports `excludePartnerId` and `excludeCategory` for post-order
 * cross-category discovery (never showing direct competitors).
 */
export async function getCityCouponAndCashbackStoresAction(params: {
  city?: string | null
  state?: string | null
  citySlug?: string | null
  vertical?: MarketplaceVertical | null
  excludePartnerId?: string | null
  excludeCategory?: string | null
  limit?: number
}): Promise<{ success: boolean; items: CityOfferStore[] }> {
  try {
    const admin = getAdminClient()
    const limit = Math.max(1, Math.min(100, Number(params.limit || 12)))
    const nowIso = new Date().toISOString()
    const vertical: MarketplaceVertical = params.vertical || "all"

    const parsedSlug = parseLocationFromSlug(params.citySlug)
    const targetCity = normalizeText(params.city || parsedSlug.city)
    const targetState = normalizeText(params.state || parsedSlug.state)
    const excludedCategoryNorm = normalizeText(params.excludeCategory)

    // 1. Fetch active marketplace-visible coupons & cashback-enabled partners in parallel
    const [{ data: activeCoupons }, { data: cashbackPartners }] = await Promise.all([
      admin
        .from("coupons")
        .select(
          "id, partner_id, code, discount_type, discount_value, apply_scope, min_cart_value, first_purchase_only, starts_at, ends_at, customer_scope"
        )
        .eq("is_active", true)
        .eq("show_in_marketplace", true)
        .neq("customer_scope", "specific")
        .limit(200),
      admin
        .from("partners")
        .select(
          "id, category_id, cashback_enabled, cashback_percentage, cashback_validity_days, qr_boost_until"
        )
        .eq("cashback_enabled", true)
        .gt("cashback_percentage", 0)
        .limit(150),
    ])

    // Filter coupons by active date window + vertical scope compatibility, then pick best per partner
    const bestCouponByPartner = new Map<string, CityOfferCoupon & { _score: number }>()
    const nowMs = Date.now()

    for (const c of activeCoupons || []) {
      if (!c.partner_id || !c.code) continue
      if (c.starts_at && new Date(c.starts_at).getTime() > nowMs) continue
      if (c.ends_at && new Date(c.ends_at).getTime() < nowMs) continue

      const scope = String((c as any).apply_scope || "all")
      if (vertical === "delivery" && (scope === "services" || scope === "subscriptions")) continue
      if (vertical === "produtos" && (scope === "services" || scope === "subscriptions")) continue
      if (vertical === "servicos" && (scope === "products" || scope === "subscriptions")) continue

      const score = scoreCouponValue(c)
      const current = bestCouponByPartner.get(c.partner_id)
      if (!current || score > current._score) {
        bestCouponByPartner.set(c.partner_id, {
          code: String(c.code).toUpperCase(),
          label: formatCouponLabel(c),
          discountType: c.discount_type as CityOfferCoupon["discountType"],
          discountValue: c.discount_value != null ? Number(c.discount_value) : null,
          minCartValue: c.min_cart_value != null ? Number(c.min_cart_value) : null,
          firstPurchaseOnly: Boolean(c.first_purchase_only),
          _score: score,
        })
      }
    }

    const candidatePartnerIds = new Set<string>()
    for (const pid of bestCouponByPartner.keys()) candidatePartnerIds.add(pid)
    for (const p of cashbackPartners || []) {
      if (p.id) candidatePartnerIds.add(p.id)
    }
    if (params.excludePartnerId) {
      candidatePartnerIds.delete(params.excludePartnerId)
    }

    if (candidatePartnerIds.size === 0) {
      return { success: true, items: [] }
    }

    const partnerIdList = Array.from(candidatePartnerIds).slice(0, 150)

    // 2. Load partner metadata + active showcase stores + addresses + delivery settings
    const [{ data: partnerRows }, { data: storeRows }, verticalPartnerIds] = await Promise.all([
      admin
        .from("partners")
        .select(
          "id, category_id, cashback_enabled, cashback_percentage, cashback_validity_days, qr_boost_until, category:marketplace_partner_categories!category_id(name)"
        )
        .in("id", partnerIdList),
      admin
        .from("stores")
        .select(
          "id, short_id, partner_id, name, slug, logo_url, is_showcase_active, category_id, category:marketplace_partner_categories!category_id(name), addresses!store_id!left(city, state), delivery_settings!store_id!left(is_delivery_enabled)"
        )
        .in("partner_id", partnerIdList)
        .eq("is_showcase_active", true),
      (async (): Promise<Set<string> | null> => {
        if (vertical === "produtos") {
          const { data } = await admin
            .from("products")
            .select("partner_id")
            .in("partner_id", partnerIdList)
            .in("status", ["ativo", "active"])
            .is("deleted_at", null)
            .eq("show_in_marketplace", true)
            .limit(400)
          return new Set((data || []).map((r: any) => r.partner_id).filter(Boolean))
        }
        if (vertical === "servicos") {
          const { data } = await admin
            .from("services")
            .select("partner_id")
            .in("partner_id", partnerIdList)
            .in("status", ["ativo", "active"])
            .is("deleted_at", null)
            .eq("show_in_marketplace", true)
            .limit(400)
          return new Set((data || []).map((r: any) => r.partner_id).filter(Boolean))
        }
        return null
      })(),
    ])

    const partnerById = new Map<string, any>()
    for (const p of partnerRows || []) {
      partnerById.set(p.id, p)
    }

    const seenPartners = new Set<string>()
    const scoredItems: Array<{ item: CityOfferStore; rankScore: number; cityMatch: number }> = []

    for (const store of storeRows || []) {
      if (!store.partner_id || seenPartners.has(store.partner_id)) continue
      const partner = partnerById.get(store.partner_id)
      if (!partner) continue

      if (vertical === "delivery" && !isStoreDeliveryActive((store as any).delivery_settings)) {
        continue
      }
      if (verticalPartnerIds && !verticalPartnerIds.has(store.partner_id)) {
        continue
      }

      const storeSlug = store.slug
      if (!storeSlug) continue

      const rawStoreCat = Array.isArray((store as any).category) ? (store as any).category[0] : (store as any).category
      const rawPartnerCat = Array.isArray(partner.category) ? partner.category[0] : partner.category
      const category = rawStoreCat?.name || rawPartnerCat?.name || null
      if (excludedCategoryNorm && normalizeText(category) === excludedCategoryNorm) {
        continue
      }

      const rawAddr = Array.isArray(store.addresses) ? store.addresses[0] : store.addresses
      const storeCity = rawAddr?.city || null
      const storeState = rawAddr?.state || null

      const cityNorm = normalizeText(storeCity)
      const stateNorm = normalizeText(storeState)

      let cityMatch = 0
      if (targetCity && cityNorm && cityNorm === targetCity) {
        cityMatch = 2
      } else if (targetState && stateNorm && stateNorm === targetState) {
        cityMatch = 1
      } else if (!targetCity && !targetState) {
        cityMatch = 1
      }

      // If caller asked for a specific city or state, don't mix unrelated states
      if ((targetCity || targetState) && cityMatch === 0) {
        continue
      }

      const topCouponRaw = bestCouponByPartner.get(store.partner_id) || null
      const cashbackPct =
        partner.cashback_enabled && Number(partner.cashback_percentage || 0) > 0
          ? Number(partner.cashback_percentage)
          : null

      if (!topCouponRaw && !cashbackPct) continue

      const hasQrBoost = Boolean(
        partner.qr_boost_until && new Date(partner.qr_boost_until).toISOString() > nowIso
      )

      const topCoupon: CityOfferCoupon | null = topCouponRaw
        ? {
            code: topCouponRaw.code,
            label: topCouponRaw.label,
            discountType: topCouponRaw.discountType,
            discountValue: topCouponRaw.discountValue,
            minCartValue: topCouponRaw.minCartValue,
            firstPurchaseOnly: topCouponRaw.firstPurchaseOnly,
          }
        : null

      const rankScore =
        (cityMatch === 2 ? 100 : 20) +
        (hasQrBoost ? 40 : 0) +
        (topCoupon && cashbackPct ? 25 : 0) +
        (topCouponRaw?._score || 0) +
        (cashbackPct || 0) * 2

      seenPartners.add(store.partner_id)
      scoredItems.push({
        cityMatch,
        rankScore,
        item: {
          partnerId: store.partner_id,
          storeId: store.id,
          storeShortId: (store as any).short_id || null,
          storeName: store.name || "Loja",
          storeSlug,
          storeAvatar: store.logo_url || null,
          category,
          city: storeCity,
          state: storeState,
          hasQrBoost,
          cashbackPercentage: cashbackPct,
          cashbackValidityDays: cashbackPct ? Number(partner.cashback_validity_days || 30) : null,
          topCoupon,
        },
      })
    }

    scoredItems.sort((a, b) => b.rankScore - a.rankScore)

    return {
      success: true,
      items: scoredItems.slice(0, limit).map((entry) => entry.item),
    }
  } catch (error) {
    console.error("[city-offers] Error loading city coupon/cashback stores:", error)
    return { success: false, items: [] }
  }
}
