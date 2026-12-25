import { cache } from "react"
import { unstable_cache } from "next/cache"
import { getSupabaseServerClient } from "@/lib/supabase/request-client"
import { isCartItemUnavailable } from "@/lib/commerce/cart-availability"
import { getAdminClient } from "@/lib/supabase/admin"
import { TAGS } from "@/lib/utils/revalidation-tags"

const IS_PARTNER_MEM_TTL_MS = 60_000
const IS_PARTNER_MEM_MAX = 1000
const isPartnerMemCache = new Map<string, { value: boolean; expiresAt: number }>()
const isPartnerInFlight = new Map<string, Promise<boolean>>()

const USER_FULL_NAME_MEM_TTL_MS = 60_000
const USER_FULL_NAME_MEM_MAX = 1000
const userFullNameMemCache = new Map<string, { value: string | null; expiresAt: number }>()
const userFullNameInFlight = new Map<string, Promise<string | null>>()

export function invalidateUserFullNameCache(userId: string): void {
    userFullNameMemCache.delete(userId)
}

const getCachedUserFullNameStatic = (userId: string) => unstable_cache(
    async (): Promise<string | null> => {
        const admin = getAdminClient()
        const { data } = await admin
            .from("user_profiles")
            .select("full_name")
            .eq("user_id", userId)
            .maybeSingle()
        return data?.full_name ?? null
    },
    [`user-full-name-${userId}`],
    {
        tags: [`user-profile-${userId}`],
        revalidate: 300, // 5 minutes
    }
)

export async function getUserFullNameCached(userId: string): Promise<string | null> {
    if (process.env.VITEST === "true") {
        const admin = getAdminClient()
        const { data } = await admin
            .from("user_profiles")
            .select("full_name")
            .eq("user_id", userId)
            .maybeSingle()
        return data?.full_name ?? null
    }

    const now = Date.now()
    const mem = userFullNameMemCache.get(userId)
    if (mem && now < mem.expiresAt) return mem.value

    const inflight = userFullNameInFlight.get(userId)
    if (inflight) return inflight

    const promise = (async (): Promise<string | null> => {
        try {
            const fullName = await getCachedUserFullNameStatic(userId)()
            if (userFullNameMemCache.size >= USER_FULL_NAME_MEM_MAX) {
                userFullNameMemCache.clear()
            }
            userFullNameMemCache.set(userId, { value: fullName, expiresAt: Date.now() + USER_FULL_NAME_MEM_TTL_MS })
            return fullName
        } catch {
            return null
        }
    })()

    userFullNameInFlight.set(userId, promise)
    try {
        return await promise
    } finally {
        userFullNameInFlight.delete(userId)
    }
}

const getCachedIsUserPartnerStatic = (userId: string) => unstable_cache(
    async (): Promise<boolean> => {
        const admin = getAdminClient()
        const [partnerRes, partnerUserRes] = await Promise.all([
            admin.from("partners").select("id").eq("user_id", userId).limit(1),
            admin.from("partner_users").select("id").eq("user_id", userId).limit(1),
        ])
        return !!(partnerRes.data?.length || partnerUserRes.data?.length)
    },
    [`user-is-partner-${userId}`],
    {
        tags: [TAGS.userAccess(userId)],
        revalidate: 300, // 5 minutes (invalidated on partner/invite changes via userAccess tag)
    }
)

async function getCachedIsUserPartner(userId: string): Promise<boolean> {
    const now = Date.now()
    const mem = isPartnerMemCache.get(userId)
    if (mem && now < mem.expiresAt) return mem.value

    const existing = isPartnerInFlight.get(userId)
    if (existing) return existing

    const pending = (async (): Promise<boolean> => {
        const isPartner = await getCachedIsUserPartnerStatic(userId)()
        if (isPartnerMemCache.size >= IS_PARTNER_MEM_MAX) {
            isPartnerMemCache.clear()
        }
        isPartnerMemCache.set(userId, { value: isPartner, expiresAt: Date.now() + IS_PARTNER_MEM_TTL_MS })
        return isPartner
    })().finally(() => {
        if (isPartnerInFlight.get(userId) === pending) {
            isPartnerInFlight.delete(userId)
        }
    })

    isPartnerInFlight.set(userId, pending)
    return pending
}

type MarketplaceSessionData = {
    profile: {
        id: string
        full_name: string | null
        street: string | null
        number: string | null
        zip_code: string | null
        city: string | null
        state: string | null
        latitude: number | null
        longitude: number | null
        avatar_url: string | null
    } | null
    cartCount: number
}

// React.cache() no core garante que getMarketplaceHomeSessionData(userId) e
// getUserSessionData(userId) chamados no mesmo request RSC compartilhem 1 única
// execução (em vez de duplicar user_profiles, addresses e cart_items).
const getMarketplaceSessionCore = cache(async (userId: string): Promise<MarketplaceSessionData> => {
    const supabase = await getSupabaseServerClient()

    const [profileRes, addressRes, cartRes] = await Promise.all([
        supabase.from("user_profiles").select("id, full_name").eq("user_id", userId).maybeSingle(),
        // 1 única query prioriza is_default=true e faz fallback automático para o mais recente
        supabase.from("addresses").select("street, number, zip_code, city, state, latitude, longitude")
            .eq("user_id", userId)
            .order("is_default", { ascending: false, nullsFirst: false })
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        // Linhas de assinatura são artefato do checkout direto da página do
        // plano e não contam como itens da sacola. Itens indisponíveis
        // (deletados/inativos/ocultos) também não somam no badge.
        supabase
            .from("cart_items")
            .select(
                "quantity, item_type, products(is_active, deleted_at, status, show_in_marketplace), services(is_active, deleted_at, status, show_in_marketplace)"
            )
            .eq("user_id", userId)
            .or("item_type.is.null,item_type.neq.subscription"),
    ])

    if (profileRes.error) console.error("[SessionData] Profile fetch error:", profileRes.error)
    if (cartRes.error) console.error("[SessionData] Cart fetch error:", cartRes.error)

    const profileData = profileRes.data || null
    const addressData = addressRes.data || null

    if (profileData) {
        if (userFullNameMemCache.size >= USER_FULL_NAME_MEM_MAX) {
            userFullNameMemCache.clear()
        }
        userFullNameMemCache.set(userId, {
            value: profileData.full_name ?? null,
            expiresAt: Date.now() + USER_FULL_NAME_MEM_TTL_MS,
        })
    }

    const cartItems = cartRes.data || []

    return {
        profile: profileData
            ? {
                id: profileData.id,
                full_name: profileData.full_name,
                street: addressData?.street || null,
                number: addressData?.number || null,
                zip_code: addressData?.zip_code || null,
                city: addressData?.city || null,
                state: addressData?.state || null,
                latitude: addressData?.latitude || null,
                longitude: addressData?.longitude || null,
                avatar_url: null,
            }
            : null,
        cartCount: cartItems.reduce(
            (acc: number, item: any) => acc + (isCartItemUnavailable(item) ? 0 : (item.quantity || 1)),
            0,
        ),
    }
})

/**
 * Only the session data needed to render the public marketplace home.
 * Partner membership is intentionally loaded by the routes that need it,
 * rather than making every visit to the home query ERP-related tables.
 */
export const getMarketplaceHomeSessionData = cache(async (userId: string) => {
    return getMarketplaceSessionCore(userId)
})

export const getUserSessionData = cache(async (userId: string) => {
    const [core, isPartner] = await Promise.all([
        getMarketplaceSessionCore(userId),
        getCachedIsUserPartner(userId),
    ])

    return {
        ...core,
        isPartner,
    }
})
