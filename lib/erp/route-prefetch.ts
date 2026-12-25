"use client"

import type { QueryClient } from "@tanstack/react-query"
import { getERPProductsPageAction } from "@/app/actions/erp/products"
import { getERPOrdersPageAction } from "@/app/actions/erp/orders"
import { getERPCustomersPageAction } from "@/app/actions/erp/customers"
import { getFinancialTransactionsAction } from "@/app/actions/erp/transactions"
import { getFinancialPageMetadataAction } from "@/app/actions/erp/financial-metadata"
import { getERPSuppliersPageAction } from "@/app/actions/erp/suppliers"
import { getERPQuotesPageAction } from "@/app/actions/erp/quotes"
import { getERPServiceOrdersPageAction } from "@/app/actions/erp/service-orders"
import { getERPServicesPageAction } from "@/app/actions/erp/servicos"
import { getERPStockMovementsPageAction } from "@/app/actions/erp/stock-movements"
import { listRecurringPlansAction } from "@/app/actions/erp/recurring-plans"
import { listRecurringSubscriptionsAction } from "@/app/actions/erp/recurring-subscriptions"
import { getReturnRequestsPageAction } from "@/app/actions/erp/returns"
import { getCashSessionsHistoryPageAction } from "@/app/actions/erp/cash-register"

export const ERP_LIST_STALE_TIME_MS = 60_000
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

export const erpSuppliersQueryKey = (partnerId: string) =>
  ["erp", "suppliers", partnerId] as const

export const erpQuotesQueryKey = (partnerId: string) =>
  ["erp", "quotes", partnerId] as const

export const erpServiceOrdersQueryKey = (partnerId: string, storeId: string | null) =>
  ["service-orders", partnerId, storeId, "all", ""] as const

export const erpServicesQueryKey = (partnerId: string, storeId: string | null) =>
  ["erp", "services", partnerId, storeId] as const

export const erpStockMovementsQueryKey = (partnerId: string, storeId?: string) =>
  ["erp", "stock-movements", partnerId, storeId] as const

export const erpRecurringPlansQueryKey = (partnerId: string, storeId?: string) =>
  ["erp", "recurring_plans", partnerId, storeId] as const

export const erpRecurringSubscriptionsQueryKey = (partnerId: string, storeId?: string) =>
  ["erp", "recurring_subscriptions", partnerId, storeId] as const

export const erpReturnsQueryKey = (partnerId: string, storeId?: string) =>
  ["erp", "returns", partnerId, storeId] as const

export const erpCashSessionsQueryKey = (partnerId: string, storeId?: string) =>
  ["erp", "cash-sessions", partnerId, storeId] as const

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
  const effectiveStoreId = storeId || undefined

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
          storeId: effectiveStoreId,
          filters: { includeArchived: true },
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar produtos.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/pedidos") {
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
    return
  }

  if (cleanHref === "/erp/fornecedores") {
    const queryKey = erpSuppliersQueryKey(partnerId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getERPSuppliersPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
          storeId: effectiveStoreId,
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar fornecedores.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/orcamentos") {
    const queryKey = erpQuotesQueryKey(partnerId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getERPQuotesPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
          storeId,
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar orçamentos.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/ordens-de-servico") {
    const queryKey = erpServiceOrdersQueryKey(partnerId, storeId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getERPServiceOrdersPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
          storeId,
          statuses: [],
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar OS.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/servicos") {
    const queryKey = erpServicesQueryKey(partnerId, storeId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getERPServicesPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
          storeId: effectiveStoreId,
          filters: { includeArchived: true },
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar serviços.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/movimentacao-estoque") {
    const queryKey = erpStockMovementsQueryKey(partnerId, effectiveStoreId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getERPStockMovementsPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
          storeId: effectiveStoreId,
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar movimentações.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/recorrentes/planos") {
    const queryKey = erpRecurringPlansQueryKey(partnerId, effectiveStoreId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await listRecurringPlansAction(partnerId, {
          cursor: pageParam ?? null,
          storeId: effectiveStoreId,
        })
        if (!res.success || !res.data) throw new Error(res.error || "Erro ao carregar planos.")
        return { items: res.data.items, nextCursor: res.data.nextCursor, hasMore: res.data.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/recorrentes/assinaturas") {
    const queryKey = erpRecurringSubscriptionsQueryKey(partnerId, effectiveStoreId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await listRecurringSubscriptionsAction(partnerId, {
          cursor: pageParam ?? null,
          storeId: effectiveStoreId,
        })
        if (!res.success || !res.data) throw new Error(res.error || "Erro ao carregar assinaturas.")
        return { items: res.data.items, nextCursor: res.data.nextCursor, hasMore: res.data.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/devolucoes") {
    const queryKey = erpReturnsQueryKey(partnerId, effectiveStoreId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getReturnRequestsPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar devoluções.")
        return { items: res.items, nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
    return
  }

  if (cleanHref === "/erp/caixa") {
    const queryKey = erpCashSessionsQueryKey(partnerId, effectiveStoreId)
    if (shouldSkipPrefetch(queryClient, queryKey, ERP_LIST_STALE_TIME_MS)) return
    void queryClient.prefetchInfiniteQuery({
      queryKey,
      initialPageParam: null as any,
      staleTime: ERP_LIST_STALE_TIME_MS,
      queryFn: async ({ pageParam }) => {
        const res = await getCashSessionsHistoryPageAction(partnerId, {
          cursor: pageParam ?? null,
          limit: 40,
          storeId: effectiveStoreId,
        })
        if (!res.success) throw new Error(res.error || "Erro ao carregar histórico do caixa.")
        return { items: res.items || [], nextCursor: res.nextCursor, hasMore: res.hasMore }
      },
    })
  }
}
