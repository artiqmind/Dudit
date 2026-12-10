"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query"
import {
  getNotificationsAction,
  getUnreadNotificationCountAction,
  getUserStoreAccessAction,
  markAllNotificationsReadAction,
  deleteAllNotificationsAction,
} from "@/app/actions/notifications"
import type {
  NotificationPageCursor,
  NotificationRecord,
  NotificationsPageResult,
} from "@/lib/notifications/types"
import { useSupabase } from "@/providers/supabase-provider"
import { useStoreOrNull } from "@/lib/store-context"

interface NotificationUnreadState {
  count: number
  allRead: boolean
  lastReadAt: string | null
}

const EMPTY_UNREAD_STATE: NotificationUnreadState = { count: 0, allRead: true, lastReadAt: null }

function groupNotificationsByDate(items: NotificationRecord[]) {
  const groups: { label: string; items: NotificationRecord[] }[] = []
  const map = new Map<string, NotificationRecord[]>()

  for (const item of items) {
    const date = new Date(item.created_at)
    const today = new Date()
    const yesterday = new Date()
    yesterday.setDate(today.getDate() - 1)

    let label: string
    if (date.toDateString() === today.toDateString()) {
      label = "Hoje"
    } else if (date.toDateString() === yesterday.toDateString()) {
      label = "Ontem"
    } else {
      label = date.toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    }

    if (!map.has(label)) map.set(label, [])
    map.get(label)!.push(item)
  }

  for (const [label, groupItems] of map) {
    groups.push({ label, items: groupItems })
  }
  return groups
}

export function useNotifications() {
  const { user } = useSupabase()
  const queryClient = useQueryClient()
  const store = useStoreOrNull()
  const [panelOpen, setPanelOpen] = useState(false)
  const autoMarkedRef = useRef(false)
  const unreadQueryKey = useMemo(
    () => ["notifications", "unread-count", user?.id] as const,
    [user?.id],
  )
  const listQueryKey = useMemo(
    () => ["notifications", "list", user?.id] as const,
    [user?.id],
  )

  const unreadQuery = useQuery({
    queryKey: unreadQueryKey,
    queryFn: async (): Promise<NotificationUnreadState> => {
      const result = await getUnreadNotificationCountAction()
      return {
        count: "count" in result ? result.count ?? 0 : 0,
        allRead: "allRead" in result ? Boolean(result.allRead) : true,
        lastReadAt: "lastReadAt" in result ? result.lastReadAt ?? null : null,
      }
    },
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    refetchInterval: 5 * 60_000,
    refetchIntervalInBackground: false,
  })

  const listQuery = useInfiniteQuery({
    queryKey: listQueryKey,
    queryFn: async ({ pageParam }) => {
      const result = await getNotificationsAction({
        cursor: (pageParam as NotificationPageCursor | null) ?? null,
      })
      if ("error" in result && result.error) throw new Error(result.error)
      return result.data!
    },
    initialPageParam: null as NotificationPageCursor | null,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    enabled: Boolean(user?.id) && panelOpen,
    staleTime: 60_000,
  })

  const allItems = useMemo(
    () => listQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [listQuery.data],
  )

  // Marcar como lido é "tudo de uma vez" (um único last_read_at no banco).
  // Isso evita depender de `is_read` item a item e cobre a corrida entre a
  // listagem e o mark-all: tudo criado até o corte já aparece como lido.
  const readCutoffAt = useMemo(() => {
    const lastReadAt = unreadQuery.data?.lastReadAt
    if (!lastReadAt) return null
    const parsed = Date.parse(lastReadAt)
    return Number.isNaN(parsed) ? null : parsed
  }, [unreadQuery.data?.lastReadAt])

  const readableItems = useMemo(() => {
    if (readCutoffAt === null) return allItems
    return allItems.map((item) => {
      if (item.is_read) return item
      const createdAt = Date.parse(item.created_at)
      if (Number.isNaN(createdAt) || createdAt > readCutoffAt) return item
      return {
        ...item,
        is_read: true,
        read_at: item.read_at ?? new Date(readCutoffAt).toISOString(),
      }
    })
  }, [allItems, readCutoffAt])

  const activePartnerId = store?.selectedStore?.partner_id ?? null

  const storeAccessQueryKey = useMemo(
    () => ["notifications", "store-access", user?.id] as const,
    [user?.id],
  )

  const storeAccessQuery = useQuery({
    queryKey: storeAccessQueryKey,
    queryFn: async () => {
      const result = await getUserStoreAccessAction()
      if ("error" in result) throw new Error(result.error)
      return result.stores ?? []
    },
    enabled: Boolean(user?.id) && panelOpen,
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  })

  // Mapa de lojas às quais o usuário tem acesso, indexado por storeId.
  const accessByStore = useMemo(() => {
    const access = storeAccessQuery.data ?? []
    const map = new Map<string, { label: string; partnerId: string }>()
    for (const a of access) {
      if (!a.storeId) continue
      if (map.has(a.storeId)) continue
      const base = a.storeName || a.partnerName || "Loja"
      const label = base.length > 24 ? `${base.slice(0, 23)}…` : base
      map.set(a.storeId, { label, partnerId: a.partnerId })
    }
    return map
  }, [storeAccessQuery.data])

  // Mapeia um partnerId para uma loja de acesso (usado quando a notificação
  // traz apenas o partner_id, sem store_id explícito).
  const partnerToStoreId = useMemo(() => {
    const entry = new Map<string, string>()
    for (const [storeId, info] of accessByStore) {
      if (!entry.has(info.partnerId)) entry.set(info.partnerId, storeId)
    }
    return entry
  }, [accessByStore])

  // As abas de ERP/loja só aparecem quando o usuário tem acesso a elas E
  // existe ao menos uma notificação associada. Fora isso, só a aba "Todos".
  const erpOptions = useMemo(() => {
    const total = new Map<string, number>()
    const unread = new Map<string, number>()

    for (const n of readableItems) {
      if (n.type === "cart_abandoned") continue
      const d = (n.data as Record<string, unknown> | null) || {}
      const storeId = (d.store_id as string | undefined) || (d.storeId as string | undefined)

      let targetStore = storeId
      if (!targetStore) {
        const pid = (d.partner_id as string | undefined) || (d.partnerId as string | undefined)
        if (pid) targetStore = partnerToStoreId.get(pid)
      }

      if (!targetStore || !accessByStore.has(targetStore)) continue

      total.set(targetStore, (total.get(targetStore) ?? 0) + 1)
      if (!n.is_read) unread.set(targetStore, (unread.get(targetStore) ?? 0) + 1)
    }

    return Array.from(accessByStore, ([storeId, info]) => ({
      id: storeId,
      label: info.label,
      count: total.get(storeId) ?? 0,
      unread: unread.get(storeId) ?? 0,
    })).filter((o) => o.count > 0)
  }, [readableItems, accessByStore, partnerToStoreId])

  const [erpFilter, setErpFilter] = useState<string>("all")

  useEffect(() => {
    if (typeof window === "undefined") return
    const saved = window.localStorage.getItem("notifications.erpFilter")
    if (saved === "all" || (saved && erpOptions.some((o) => o.id === saved))) {
      setErpFilter(saved)
    } else {
      setErpFilter("all")
    }
  }, [erpOptions])

  useEffect(() => {
    if (typeof window === "undefined") return
    window.localStorage.setItem("notifications.erpFilter", String(erpFilter))
  }, [erpFilter])

  const validErpFilter = erpFilter === "all" || erpOptions.some((o) => o.id === erpFilter)

  const filteredItems = useMemo(() => {
    if (!validErpFilter || erpFilter === "all") {
      return readableItems
    }
    const info = accessByStore.get(erpFilter)
    if (!info) return readableItems
    return readableItems.filter((n) => {
      if (n.type === "cart_abandoned") return false
      const d = (n.data as Record<string, unknown> | null) || {}
      const storeId = (d.store_id as string | undefined) || (d.storeId as string | undefined)
      if (storeId === erpFilter) return true
      const pid = (d.partner_id as string | undefined) || (d.partnerId as string | undefined)
      return pid === info.partnerId
    })
  }, [readableItems, erpFilter, accessByStore, validErpFilter])

  const grouped = useMemo(() => groupNotificationsByDate(filteredItems), [filteredItems])

  const markAllAsRead = useCallback(async () => {
    // Otimista: o badge zera e os itens viram "lidos" na hora.
    queryClient.setQueryData<NotificationUnreadState>(unreadQueryKey, {
      count: 0,
      allRead: true,
      lastReadAt: new Date().toISOString(),
    })

    try {
      await markAllNotificationsReadAction()
    } catch (e) {
      console.error("[notifications] markAllAsRead error:", e)
      queryClient.invalidateQueries({ queryKey: unreadQueryKey })
    }
  }, [queryClient, unreadQueryKey])

  // Abriu a central de notificações? Tudo é marcado como lido de uma vez.
  useEffect(() => {
    if (!panelOpen) {
      autoMarkedRef.current = false
      return
    }
    if (autoMarkedRef.current) return
    if ((unreadQuery.data?.count ?? 0) <= 0) return

    autoMarkedRef.current = true
    void markAllAsRead()
  }, [panelOpen, unreadQuery.data?.count, markAllAsRead])

  const deleteAll = useCallback(async (): Promise<{ success: boolean; deleted: number }> => {
    try {
      const result = await deleteAllNotificationsAction()
      if (result.success) {
        queryClient.setQueryData<InfiniteData<NotificationsPageResult, NotificationPageCursor | null>>(listQueryKey, {
          pages: [],
          pageParams: [],
        })
        queryClient.setQueryData<NotificationUnreadState>(unreadQueryKey, EMPTY_UNREAD_STATE)
        return { success: true, deleted: result.deleted ?? 0 }
      }
      return { success: false, deleted: 0 }
    } catch (e) {
      console.error("[notifications] deleteAll error:", e)
      return { success: false, deleted: 0 }
    }
  }, [listQueryKey, unreadQueryKey, queryClient])

  return {
    user,
    panelOpen,
    setPanelOpen,
    unreadCount: unreadQuery.data?.count ?? 0,
    grouped,
    allItems: readableItems,
    erpOptions,
    erpFilter,
    setErpFilter,
    activePartnerId,
    isLoading: listQuery.isLoading,
    isFetchingMore: listQuery.isFetchingNextPage,
    hasMore: listQuery.hasNextPage ?? false,
    fetchMore: () => listQuery.fetchNextPage(),
    markAllAsRead,
    deleteAll,
  }
}

export type NotificationsController = ReturnType<typeof useNotifications>
