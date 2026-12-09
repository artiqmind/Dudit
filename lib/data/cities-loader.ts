import { COMMON_CITY_ACCENTS, ESTADO_MAP } from "@/components/marketplace/explorar-constants"

let cachedCities: string[] | null = null
let cachedCityNames: Record<string, string> | null = null

export async function getCityNamesMap(): Promise<Record<string, string>> {
    if (cachedCityNames) return cachedCityNames
    const mod = await import("@/lib/data/cities-names.json")
    cachedCityNames = (mod.default || mod) as Record<string, string>
    return cachedCityNames
}

export function getCachedCityNamesMap(): Record<string, string> | null {
    return cachedCityNames
}

export async function getCitiesData(): Promise<string[]> {
    if (cachedCities && cachedCityNames) return cachedCities
    const [citiesMod, namesMap] = await Promise.all([
        cachedCities ? Promise.resolve(cachedCities) : import("@/lib/data/cities.json").then((m) => (m.default || m) as string[]),
        getCityNamesMap(),
    ])
    cachedCities = citiesMod
    cachedCityNames = namesMap
    return cachedCities
}

export function formatCitySlugWithAccents(
    slug: string,
    namesMap?: Record<string, string> | null,
): string {
    if (!slug) return ""
    const normalized = slug.trim().toLowerCase()
    if (normalized === "brasil") return "Brasil"
    if (normalized.startsWith("estado-")) {
        const uf = normalized.replace("estado-", "").toLowerCase()
        return ESTADO_MAP[uf] || uf.toUpperCase()
    }

    const parts = normalized.split("-")
    const state = parts.pop()?.toUpperCase() || ""
    const cityKey = parts.join("-")

    const resolvedMap = namesMap ?? cachedCityNames
    const officialName = resolvedMap?.[normalized]
    if (officialName) {
        return state ? `${officialName} - ${state}` : officialName
    }

    let city = COMMON_CITY_ACCENTS[cityKey]
    if (!city) {
        city = parts
            .map((p) => {
                if (p === "sao") return "São"
                if (p === "joao") return "João"
                if (p === "jose") return "José"
                if (p === "conceicao") return "Conceição"
                if (p === "ribeirao") return "Ribeirão"
                if (p === "uniao") return "União"
                if (p === "cristovao") return "Cristóvão"
                if (p === "sebastiao") return "Sebastião"
                if (p === "cambe") return "Cambé"
                if (p === "e") return "e"
                if (p === "do" || p === "da" || p === "dos" || p === "das" || p === "de") return p
                return p.charAt(0).toUpperCase() + p.slice(1)
            })
            .join(" ")
    }
    return state ? `${city} - ${state}` : city
}
