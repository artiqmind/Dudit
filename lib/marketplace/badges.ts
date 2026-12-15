/**
 * Shared badge utilities for marketplace items.
 * Single source of truth used by Home (discover.ts), Explore (search.ts & ExplorarPageClient),
 * and Storefront (VendorPage).
 */

export type BadgeVariant = "purple" | "red" | "green" | "blue"

export interface BadgeData {
    _badgeLabel?: string
    _badgeVariant?: BadgeVariant
}

export interface MarketplaceBadgeOptions {
    /** User ID (used for daily deterministic low-stock urgency rotation) */
    userId?: string | null
}

/**
 * Hash function for deterministic low-stock badge rotation based on seed and item ID.
 */
function badgeHash(seed: string, id: string): number {
    let h = 0
    const s = `${seed}-${id}`
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h) + s.charCodeAt(i)
    return Math.abs(h)
}

/**
 * Generates a daily per-user seed for low-stock urgency badge rotation
 * using America/Sao_Paulo timezone so server (UTC) and client (BRT) always match.
 */
export function getVendorBadgeSeed(userId?: string | null): string {
    const brDate = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date())
    return `dudit-${userId ?? "anon"}-${brDate}`
}

function isProductItem(item: any): boolean {
    if (!item) return false
    const rawType = String(item.itemType ?? "").toLowerCase()
    if (rawType === "plano" || rawType === "servico" || rawType === "serviço" || rawType === "loja" || rawType === "vitrine") {
        return false
    }
    if (item.duration_minutes !== undefined) return false
    return true
}

function resolveStock(item: any): number | null {
    const raw = item._stock ?? item.stock_available ?? item.stock_quantity
    if (raw === undefined || raw === null || raw === "") return null
    const num = Number(raw)
    return Number.isFinite(num) ? num : null
}

/**
 * Applies marketplace urgency badges to a list of items:
 * - "Últimos X" (red): low-stock urgency for products with 1-5 units left.
 */
export function applyMarketplaceBadges<T extends Record<string, any>>(
    items: T[],
    options: MarketplaceBadgeOptions = {}
): T[] {
    if (!Array.isArray(items) || items.length === 0) return items || []

    const { userId = null } = options
    const seed = getVendorBadgeSeed(userId)

    return items.map((item) => {
        if (!isProductItem(item) || item._badgeLabel) return item

        const stock = resolveStock(item)
        if (stock !== null && stock > 0 && stock <= 5) {
            const h = badgeHash(seed, `${item.id}-launch-badge`) % 100
            if (h < 45) {
                return { ...item, _badgeLabel: `Últimos ${stock}`, _badgeVariant: "red" as BadgeVariant }
            }
        }

        return item
    })
}

/**
 * Convenience wrapper for vendor storefront / client lists.
 */
export function applyVendorUrgencyBadges(
    items: any[],
    userId?: string | null
): any[] {
    return applyMarketplaceBadges(items, { userId })
}
