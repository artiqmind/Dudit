import { createAdminClient } from "@/lib/supabase/server"
import { MarketplaceFooter } from "@/components/marketplace/MarketplaceFooter"
import { requireUser } from "@/lib/auth/authorization"
import { getMarketplaceHomeSessionData } from "@/lib/data/user"
import { MyOrdersListClient } from "@/components/marketplace/MyOrdersListClient"
import {
  fetchMyOrdersLightPageForUser,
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

  // Parallelize lightweight first page of orders, reviews, session header data,
  // and (only when deep-linking directly to an order) that single order's full details.
  const [ordersPage, reviewsResult, sessionData, initialDetailedOrder] = await Promise.all([
    fetchMyOrdersLightPageForUser(user.id, { offset: 0, limit: INITIAL_SSR_ORDERS_LIMIT }),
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
      }
    : null

  const cartCount = sessionData?.cartCount || 0

  return (
    <div className="flex flex-col min-h-screen bg-white dark:bg-dark-surface transition-colors duration-300">
      <MyOrdersListClient
        orders={ordersPage.orders}
        initialHasMore={ordersPage.hasMore}
        initialNextOffset={ordersPage.nextOffset}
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
