"use server"

import { unstable_cache } from "next/cache"
import { getAdminClient } from "@/lib/supabase/admin"
import { normalizeSearchQuery } from "@/lib/search/normalize"
import { filterMarketplaceVisibleProducts, filterMarketplaceVisibleServices } from "@/lib/resolve-marketplace-visibility"

export type AutocompleteSuggestion = {
  label: string
  type: "produto" | "servico" | "loja" | "plano"
  id?: string
  score?: number
}

const TYPE_MAP: Record<string, AutocompleteSuggestion["type"]> = {
  produto: "produto",
  servico: "servico",
  loja: "loja",
  plano: "plano",
}

const AUTOCOMPLETE_CACHE_TTL_MS = 60_000
const AUTOCOMPLETE_CACHE_MAX = 500
const autocompleteCache = new Map<string, { data: AutocompleteSuggestion[]; expiresAt: number }>()
const autocompleteInFlight = new Map<string, Promise<AutocompleteSuggestion[]>>()

/**
 * Prefix + trigram autocomplete via PostgreSQL (marketplace_search_autocomplete RPC).
 */
export async function getMarketplaceAutocompleteAction(
  query: string,
  type: "tudo" | "produtos" | "servicos" | "vitrines" | "planos" = "tudo",
): Promise<AutocompleteSuggestion[]> {
  const normalized = normalizeSearchQuery(query)
  if (normalized.length < 2) return []

  const cacheKey = `${type}:${normalized}`
  const now = Date.now()
  const cached = autocompleteCache.get(cacheKey)
  if (cached && cached.expiresAt > now) {
    return cached.data
  }

  const existing = autocompleteInFlight.get(cacheKey)
  if (existing) return existing

  const pending = (async (): Promise<AutocompleteSuggestion[]> => {
    const supabase = getAdminClient()
    const { data, error } = await supabase.rpc("marketplace_search_autocomplete", {
      p_query: query,
      p_type: type,
      p_limit: 12,
      p_partner_ids: null,
    })

    if (error) {
      console.error("[Autocomplete] RPC error:", error.message)
      return []
    }

    const mapped = (data || []).map((row: { label: string; item_type: string; id: string; score: number }) => ({
      label: row.label,
      type: TYPE_MAP[row.item_type] || "produto",
      id: row.id,
      score: row.score,
    }))

    if (autocompleteCache.size >= AUTOCOMPLETE_CACHE_MAX) {
      const ts = Date.now()
      for (const [k, entry] of autocompleteCache.entries()) {
        if (entry.expiresAt <= ts) autocompleteCache.delete(k)
      }
      while (autocompleteCache.size >= AUTOCOMPLETE_CACHE_MAX) {
        const oldest = autocompleteCache.keys().next().value
        if (!oldest) break
        autocompleteCache.delete(oldest)
      }
    }
    autocompleteCache.set(cacheKey, { data: mapped, expiresAt: Date.now() + AUTOCOMPLETE_CACHE_TTL_MS })
    return mapped
  })()

  autocompleteInFlight.set(cacheKey, pending)
  try {
    return await pending
  } finally {
    if (autocompleteInFlight.get(cacheKey) === pending) {
      autocompleteInFlight.delete(cacheKey)
    }
  }
}

/**
 * Legacy bucket for offline fallback - kept for first-focus warm cache.
 * @deprecated Prefer getMarketplaceAutocompleteAction for typed queries.
 */
export const getSearchSuggestionsBucket = async () => {
  const fn = unstable_cache(
    async () => {
      const supabase = getAdminClient()

      const [productsRes, servicesRes, partnersRes] = await Promise.all([
        supabase
          .from("products")
          .select("id, name")
          .eq("is_active", true)
          .eq("show_in_marketplace", true)
          .limit(200),
        supabase
          .from("services")
          .select("id, name")
          .eq("is_active", true)
          .limit(200),
        supabase
          .from("stores")
          .select("name")
          .eq("is_active", true)
          .limit(100),
      ])

      const suggestions: AutocompleteSuggestion[] = []

      if (productsRes.data && productsRes.data.length > 0) {
        const visibleIds = await filterMarketplaceVisibleProducts(productsRes.data.map((p: any) => p.id))
        productsRes.data = productsRes.data.filter((p: any) => visibleIds.has(p.id))
      }
      if (servicesRes.data && servicesRes.data.length > 0) {
        const visibleIds = await filterMarketplaceVisibleServices(servicesRes.data.map((s: any) => s.id))
        servicesRes.data = servicesRes.data.filter((s: any) => visibleIds.has(s.id))
      }

      if (productsRes.data) {
        productsRes.data.forEach((p: { name: string }) => {
          if (p.name) suggestions.push({ label: p.name, type: "produto" })
        })
      }

      if (servicesRes.data) {
        servicesRes.data.forEach((s: { name: string }) => {
          if (s.name) suggestions.push({ label: s.name, type: "servico" })
        })
      }

      if (partnersRes.data) {
        partnersRes.data.forEach((pr: { name: string }) => {
          if (pr.name) suggestions.push({ label: pr.name, type: "loja" })
        })
      }

      const uniqueLabels = new Set<string>()
      return suggestions.filter((item) => {
        const lowerLabel = item.label.toLowerCase().trim()
        if (uniqueLabels.has(lowerLabel)) return false
        uniqueLabels.add(lowerLabel)
        return true
      })
    },
    ["search-suggestions-bucket-v2"],
    { tags: ["products", "services", "partners", "search-suggestions"], revalidate: 3600 },
  )

  return fn()
}
