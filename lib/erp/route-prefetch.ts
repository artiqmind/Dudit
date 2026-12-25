"use client"

import type { QueryClient } from "@tanstack/react-query"
import { getERPProductsPageAction } from "@/app/actions/erp/products"
import { getERPOrdersPageAction } from "@/app/actions/erp/orders"
import { getERPCustomersPageAction } from "@/app/actions/erp/customers"
import { getFinancialTransactionsAction } from "@/app/actions/erp/transactions"
import { getFinancialPageMetadataAction } from "@/app/actions/erp/financial-metadata"

export const ERP_LIST_STALE_TIME_MS = 30_000
export const ERP_META_STALE_TIME_MS = 120_000

export const erpProductsQueryKey = (partnerId: string, storeId: string | null) =>
  ["erp", "products", partnerId, storeId] as const

export const erpOrdersQueryKey = (partnerId: string, storeId?: string) =>
  ["erp", "orders", partnerId, storeId] as const

export const erpCustomersQueryKey = (partnerId: string) =>
  ["erp", "customers", partnerId] as const

export const erpTransactionsQueryKey = (partnerId: string) =>
  ["erp-financial-transactions", partnerId] as const

export const erpFinancialMetaQueryKey = (partnerId: string) =>
  ["erp-financial-meta", partnerId] as const

function shouldSkipPrefetch(queryClient: QueryClient, queryKey: readonly unknown[], staleTime: number): boolean {
  const state = queryClient.getQueryState(queryKey)
  if (state?.fetchStatus === "fetching") return true
  if (state?.data !== undefined && state.dataUpdatedAt) {
    if (Date.now() - state.dataUpdatedAt < staleTime) return true
  }
  return false
}

export function prefetchErpRouteData(
  queryClient: QueryClient,
  href: string,
  opts: { partnerId: string; storeId?: string | null }
): void {
  const { partnerId, storeId = null } = opts
  if (!partnerId) return

  const cleanHref = href.split("?")[0]

  if (cleanHref === "/erp/produtos") {
    const queryKey = erpProductsQueryKey(partnerId, storeId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getERPProductsPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
          storeId: storeId || undefined,
          filters: { includeArchived: true },
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar produtos.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/pedidos") {
    const effectiveStoreId = storeId || undefined
    const queryKey = erpOrdersQueryKey(partnerId, effectiveStoreId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getERPOrdersPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
          storeId: effectiveStoreId,
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar pedidos.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/clientes") {
    const queryKey = erpCustomersQueryKey(partnerId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getERPCustomersPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
          filters: { includeArchived: true },
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar clientes.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (
    cleanHref === "/erp/transacoes" ||
    cleanHref === "/erp/contas-a-pagar" ||
    cleanHref === "/erp/contas-a-receber"
  ) {
    const txKey = erpTransactionsQueryKey(partnerId)
    if (!shouldSkipPrefetch(queryClient, txKey, ERP_LIST_STALE_TIME_MS)) {
      void queryClient.prefetchInfiniteQuery({
        queryKey: txKey,
        initialPageParam: null as any,
        staleTime: ERP_LIST_STALE_TIME_MS,
        queryFn: async ({ pageParam }) => {
          const res = await getFinancialTransactionsAction(partnerId, {
            cursor: pageParam ?? null,
            storeId,
          })
          if (!res.success) throw new Error(res.error || "Erro ao carregar transações.")
          return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
        },
      })
    }

    const metaKey = erpFinancialMetaQueryKey(partnerId)
    if (!shouldSkipPrefetch(queryClient, metaKey, ERP_META_STALE_TIME_MS)) {
      void queryClient.prefetchQuery({
        queryKey: metaKey,
        staleTime: ERP_META_STALE_TIME_MS,
        queryFn: async () => {
          const res = await getFinancialPageMetadataAction(partnerId)
          if (!res.success) throw new Error(res.error || "Erro ao carregar metadados financeiros.")
          return res.data
        },
      })
    }
  }
}
