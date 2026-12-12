/**
 * Helpers for building accurate Google Maps links and Mapbox geocoding queries
 * for Brazilian addresses (full addresses, masked neighborhood-only addresses,
 * and exact latitude/longitude coordinates).
 */

const BRAZILIAN_STATES = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS",
  "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR",
  "SC", "SP", "SE", "TO",
])

/**
 * Normalizes a Brazilian address (full or masked "Bairro - Cidade/UF") into a
 * clean query string that Google Maps and Mapbox parse reliably.
 *
 * Fixes common issues:
 * - "Lado Sul - Lucélia/SP" -> "Lado Sul, Lucélia - SP, Brasil"
 * - "Rua José Canuto Barbosa,  - Lado Sul, Lucélia" -> "Rua José Canuto Barbosa, Lado Sul, Lucélia, Brasil"
 * - "Praça Melvin Jones, S/N, Lado Sul, Lucélia - SP, 17783-128" -> "Praça Melvin Jones, Lado Sul, Lucélia - SP, 17783-128, Brasil"
 */
export function normalizeBrazilianAddressQuery(rawAddress: string | null | undefined): string {
  if (!rawAddress || typeof rawAddress !== "string") return ""
  let cleaned = rawAddress.trim()
  if (!cleaned) return ""

  // Masked locality: "Bairro - Cidade/UF" -> "Bairro, Cidade - UF"
  const maskedMatch = cleaned.match(/^([^,]+?)\s+-\s+([^,/]+?)\/([A-Za-z]{2})$/)
  if (maskedMatch && BRAZILIAN_STATES.has(maskedMatch[3].toUpperCase())) {
    cleaned = `${maskedMatch[1].trim()}, ${maskedMatch[2].trim()} - ${maskedMatch[3].toUpperCase()}`
  } else {
    // Convert trailing "Cidade/UF" to "Cidade - UF"
    cleaned = cleaned.replace(/([^,/-]+?)\/([A-Za-z]{2})(?=\s*(?:,|$))/, (full, city: string, uf: string) =>
      BRAZILIAN_STATES.has(uf.toUpperCase()) ? `${city.trim()} - ${uf.toUpperCase()}` : full
    )
  }

  // Remove placeholder house numbers ("S/N", "SN", "s/n") which confuse geocoders
  cleaned = cleaned.replace(/(?:^|,\s*)(?:s\/n|sn)\b(?=\s*(?:,|-|$))/gi, "")

  // Clean up empty segments like ",  - " or ", ,"
  cleaned = cleaned
    .replace(/,\s*-\s*/g, ", ")
    .replace(/\s*,\s*,+/g, ", ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s,-]+|[\s,-]+$/g, "")

  if (!cleaned) return ""

  if (!/\bbrasil\b|\bbrazil\b/i.test(cleaned)) {
    cleaned = `${cleaned}, Brasil`
  }

  return cleaned
}

export interface BuildGoogleMapsUrlOptions {
  address?: string | null
  latitude?: number | string | null
  longitude?: number | string | null
  /** Optional fallback city/state if the address lacks them (e.g. store_city, store_state) */
  city?: string | null
  state?: string | null
  /** Use directions mode (/maps/dir/) instead of pin search (/maps/search/) */
  directions?: boolean
}

/**
 * Builds an accurate Google Maps URL.
 * - Prefers exact `lat,lng` when valid finite coordinates are present (never misses the pin).
 * - Otherwise normalizes the Brazilian address string (and appends city/state + Brasil if missing).
 */
export function buildGoogleMapsUrl(options: BuildGoogleMapsUrlOptions): string | null {
  const lat = options.latitude != null && options.latitude !== "" ? Number(options.latitude) : NaN
  const lng = options.longitude != null && options.longitude !== "" ? Number(options.longitude) : NaN

  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0)) {
    const coordStr = `${lat},${lng}`
    return options.directions
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coordStr)}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordStr)}`
  }

  let address = (options.address || "").trim()
  if (!address) {
    if (options.city && options.state) {
      address = `${options.city.trim()} - ${options.state.trim()}`
    } else if (options.city) {
      address = options.city.trim()
    } else {
      return null
    }
  } else if (options.city && !address.toLowerCase().includes(options.city.trim().toLowerCase())) {
    address = `${address}, ${options.city.trim()}${options.state ? ` - ${options.state.trim()}` : ""}`
  } else if (options.state && !new RegExp(`\\b${options.state.trim()}\\b`, "i").test(address)) {
    address = `${address} - ${options.state.trim()}`
  }

  const normalized = normalizeBrazilianAddressQuery(address)
  if (!normalized) return null

  return options.directions
    ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(normalized)}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(normalized)}`
}
