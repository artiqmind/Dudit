import { createAdminClient } from "@/lib/supabase/server"
import { MarketplaceFooter } from "@/components/marketplace/MarketplaceFooter"
import { requireUser } from "@/lib/auth/authorization"
import { getMarketplaceHomeSessionData } from "@/lib/data/user"
import { MyOrdersListClient } from "@/components/marketplace/MyOrdersListClient"
import {
  fetchMyOrdersCursorPageForUser,
  fetchMyOrdersTabCountsForUser,
  fetchMyOrderDetailForUser,
} from "@/app/actions/marketplace/my-orders"
import type { Metadata } from "next"

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: true,
  },
}

const INITIAL_SSR_ORDERS_LIMIT = 20

export default async function MyOrdersPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; order_number?: string; order?: string; view?: string }>
}) {
  const [resolvedParams, user] = await Promise.all([searchParams, requireUser()])
  const adminClient = await createAdminClient()

  const initialOrderNumber =
    resolvedParams?.order_number || resolvedParams?.order || resolvedParams?.view
  const initialTab = resolvedParams?.tab

  // Resolve linked ERP customer IDs once, then parallelize lightweight cursor page,
  // 3-column tab counts, reviews, session data, and (if deep-linked) the single order detail.
  const { data: linkedCustomers } = await adminClient
    .from("customers")
    .select("id")
    .or(`user_id.eq.${user.id},marketplace_user_id.eq.${user.id}`)
    .limit(100)

  const linkedCustomerIds = Array.from(
    new Set((linkedCustomers || []).map((c: any) => (c?.id ? String(c.id) : null)).filter(Boolean)),
  ) as string[]

  const [ordersPage, tabCounts, reviewsResult, sessionData, initialDetailedOrder] = await Promise.all([
    fetchMyOrdersCursorPageForUser(user.id, {
      cursor: null,
      limit: INITIAL_SSR_ORDERS_LIMIT,
      preloadedLinkedCustomerIds: linkedCustomerIds,
    }),
    fetchMyOrdersTabCountsForUser(user.id, linkedCustomerIds),
    adminClient.from("reviews").select("order_id, product_id, service_id").eq("user_id", user.id),
    getMarketplaceHomeSessionData(user.id),
    initialOrderNumber
      ? fetchMyOrderDetailForUser(user.id, initialOrderNumber)
      : Promise.resolve(null),
  ])

  const reviewedItemsArray = reviewsResult.data || []

  const userProfile = sessionData?.profile
    ? {
        full_name: sessionData.profile.full_name,
        address: sessionData.profile.city
          ? `${sessionData.profile.city} - ${sessionData.profile.state}`
          : null,
        street: sessionData.profile.street || null,
        number: sessionData.profile.number || null,
        zip_code: sessionData.profile.zip_code || null,
        city: sessionData.profile.city || null,
        state: sessionData.profile.state || null,
      }
    : null

  const cartCount = sessionData?.cartCount || 0

  return (
    <div className="flex flex-col min-h-screen bg-white dark:bg-dark-surface transition-colors duration-300">
      <MyOrdersListClient
        orders={ordersPage.orders}
        initialNextCursor={ordersPage.nextCursor}
        initialHasMore={ordersPage.hasMore}
        initialTabCounts={tabCounts}
        initialDetailedOrder={initialDetailedOrder}
        reviewedItemsArray={reviewedItemsArray}
        userId={user.id}
        initialOrderNumber={initialOrderNumber}
        initialTab={initialTab}
        userProfile={userProfile}
        cartCount={cartCount}
      />

      <MarketplaceFooter />
    </div>
  )
}
