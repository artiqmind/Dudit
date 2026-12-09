"use client"

import { useInfiniteQuery, useQuery, type InfiniteData, type QueryKey } from "@tanstack/react-query"
import { useMemo } from "react"
import type { InfiniteListPage } from "@/lib/services/infinite-list.types"

type CursorGetter<TPage, TCursor> = (page: TPage) => TCursor | null | undefined

export type UseInfiniteListOptions<TItem, TCursor, TPage extends InfiniteListPage<TItem, TCursor>> = {
  queryKey: QueryKey
  fetchFn: (args: { cursor: TCursor | null }) => Promise<TPage>
  getCursor?: CursorGetter<TPage, TCursor>
  /**
   * Key used for client-side deduplication across pages.
   * Defaults to `item.id` when present, else the item JSON string.
   */
  dedupeKey?: (item: TItem) => string
  /**
   * Initial page for SSR/route-level prefetch.
   * Shape matches the standardized backend response.
   */
  initialPage?: TPage
  enabled?: boolean
  staleTime?: number
  gcTime?: number
  refetchOnWindowFocus?: boolean
  refetchOnMount?: boolean
}

function defaultDedupeKey(item: any): string {
  if (item && (typeof item.id === "string" || typeof item.id === "number")) return String(item.id)
  try {
    return JSON.stringify(item)
  } catch {
    return String(item)
  }
}

export function useInfiniteList<
  TItem,
  TCursor,
  TPage extends InfiniteListPage<TItem, TCursor> = InfiniteListPage<TItem, TCursor>,
>(options: UseInfiniteListOptions<TItem, TCursor, TPage>) {
  const {
    queryKey,
    fetchFn,
    getCursor,
    dedupeKey = defaultDedupeKey,
    initialPage,
    enabled = true,
    staleTime,
    gcTime,
    refetchOnWindowFocus,
    refetchOnMount,
  } = options

  const query = useInfiniteQuery<TPage>({
    queryKey,
    enabled,
    initialPageParam: null as TCursor | null,
    queryFn: async ({ pageParam }) => fetchFn({ cursor: (pageParam ?? null) as TCursor | null }),
    getNextPageParam: (lastPage) => {
      const cursor = (getCursor ? getCursor(lastPage) : lastPage.nextCursor) ?? null
      if (!lastPage.hasMore) return undefined
      return cursor ?? undefined
    },
    ...(initialPage
      ? ({
          initialData: {
            pages: [initialPage],
            pageParams: [null],
          } satisfies InfiniteData<TPage, TCursor | null>,
        } as const)
      : null),
    staleTime,
    gcTime,
    refetchOnWindowFocus,
    // Default to false when initialPage is provided (server data is fresh)
    refetchOnMount: refetchOnMount ?? (initialPage ? false : undefined),
  })

  const items = useMemo(() => {
    const pages = query.data?.pages ?? []
    const flat = pages.flatMap((p) => p.items)
    const seen = new Set<string>()
    const out: TItem[] = []
    for (const item of flat) {
      const key = dedupeKey(item)
      if (seen.has(key)) continue
      seen.add(key)
      out.push(item)
    }
    return out
  }, [query.data?.pages, dedupeKey])

  return {
    ...query,
    items,
    fetchNextPage: query.fetchNextPage,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
  }
}

export interface UseServerSearchMergeOptions<TItem> {
  queryKey: QueryKey
  /** Already-loaded items from the infinite list */
  loadedItems: TItem[]
  /** Debounced search string */
  search: string
  /**
   * Only trigger server-side search when `hasNextPage` is true (i.e. more
   * records exist in the database beyond the currently loaded batch).
   * When false, all records are already in memory so 0 server requests fire.
   */
  hasNextPage: boolean
  /** Minimum trimmed length before querying the server (default: 2) */
  minLength?: number
  /** Server fetch function returning matching items */
  searchFn?: (term: string) => Promise<TItem[]>
  dedupeKey?: (item: TItem) => string
  staleTime?: number
  enabled?: boolean
}

/**
 * Hybrid local + on-demand server search for cursor-paginated ERP lists.
 *
 * - No search term or all rows already loaded (`!hasNextPage`): returns
 *   `loadedItems` with zero network requests.
 * - Search term >= `minLength` AND `hasNextPage === true`: queries the server
 *   and merges results with `loadedItems` (deduplicated by `dedupeKey`), so
 *   matching rows from unloaded pages appear while keeping instant local hits
 *   and preserving all client-side tab/status/date/sort filters.
 */
export function useServerSearchMerge<TItem>(options: UseServerSearchMergeOptions<TItem>) {
  const {
    queryKey,
    loadedItems,
    search,
    hasNextPage,
    minLength = 2,
    searchFn,
    dedupeKey = defaultDedupeKey,
    staleTime = 30_000,
    enabled = true,
  } = options

  const trimmed = search.trim()
  const shouldQuery = Boolean(enabled && searchFn && hasNextPage && trimmed.length >= minLength)

  const searchQuery = useQuery<TItem[]>({
    queryKey: [...queryKey, "server-search", trimmed.toLowerCase()],
    enabled: shouldQuery,
    queryFn: () => searchFn!(trimmed),
    staleTime,
    refetchOnWindowFocus: false,
    retry: false,
  })

  const mergedItems = useMemo(() => {
    const remote = searchQuery.data
    if (!shouldQuery || !remote || remote.length === 0) return loadedItems
    const seen = new Set<string>()
    const out: TItem[] = []
    for (const item of loadedItems) {
      const k = dedupeKey(item)
      if (seen.has(k)) continue
      seen.add(k)
      out.push(item)
    }
    for (const item of remote) {
      const k = dedupeKey(item)
      if (seen.has(k)) continue
      seen.add(k)
      out.push(item)
    }
    return out
  }, [loadedItems, searchQuery.data, shouldQuery, dedupeKey])

  return {
    items: mergedItems,
    isSearchingServer: shouldQuery && searchQuery.isFetching,
  }
}

