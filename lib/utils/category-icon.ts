import {
    FALLBACK_CATEGORIES,
    FALLBACK_PARTNER_CATEGORIES,
    FALLBACK_SERVICE_CATEGORIES,
} from "@/components/marketplace/explorar-constants"

type CategoryLike = {
    slug?: string | null
    name?: string | null
    icon_url?: string | null
}

const EXTRA_CATEGORY_ICONS = [
    { name: "Outros Negócios", slug: "outros-negocios", icon_url: "/images/categories/Outros.png" },
    { name: "Outros", slug: "outros", icon_url: "/images/categories/Outros.png" },
]

const ALL_FALLBACK_CATEGORIES = [
    ...FALLBACK_CATEGORIES,
    ...FALLBACK_SERVICE_CATEGORIES,
    ...FALLBACK_PARTNER_CATEGORIES,
    ...EXTRA_CATEGORY_ICONS,
]

const normalizeCategoryKey = (value: string) =>
    value
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/&/g, "e")
        .replace(/[-_]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()

const ICON_BY_SLUG = new Map<string, string>()
const ICON_BY_NAME = new Map<string, string>()

for (const category of ALL_FALLBACK_CATEGORIES) {
    if (!ICON_BY_SLUG.has(category.slug)) ICON_BY_SLUG.set(category.slug, category.icon_url)
    const nameKey = normalizeCategoryKey(category.name)
    if (!ICON_BY_NAME.has(nameKey)) ICON_BY_NAME.set(nameKey, category.icon_url)
}

const isImageUrl = (value: string) =>
    value.startsWith("http://") || value.startsWith("https://") || value.startsWith("/")

/**
 * Resolves a category icon to a real image URL.
 *
 * Some categories (notably store/partner categories) are stored with a legacy
 * Lucide icon name (e.g. "car", "shirt") instead of an image path. Rendering
 * that value directly as `<img src>` results in a broken image, so we fall
 * back to the official image for the category slug/name.
 */
export function resolveCategoryIconUrl(category: CategoryLike | null | undefined): string | null {
    if (!category) return null

    const rawIcon = typeof category.icon_url === "string" ? category.icon_url.trim() : ""
    if (rawIcon && isImageUrl(rawIcon)) return rawIcon

    const slug = typeof category.slug === "string" ? category.slug.trim().toLowerCase() : ""
    if (slug) {
        const bySlug = ICON_BY_SLUG.get(slug)
        if (bySlug) return bySlug
    }

    const name = typeof category.name === "string" ? category.name.trim() : ""
    if (name) {
        const byName = ICON_BY_NAME.get(normalizeCategoryKey(name))
        if (byName) return byName
    }

    return null
}
