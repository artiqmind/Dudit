import { CartPageClient } from "@/components/marketplace/CartPage"
import { GuestCartSync, GuestCartView } from "@/components/marketplace/GuestCartView"
import { getCachedCart } from "@/app/actions/marketplace/cart"
import { getCurrentUser } from "@/lib/auth/authorization"
import { recordCartAbandonmentClick } from "@/lib/services/cart-abandonment.service"
import type { Metadata } from "next"

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: true,
  },
}

// No need for force-dynamic - the page uses cookies() via auth which already makes it dynamic.

export default async function CartPage({
  searchParams,
}: {
  searchParams?: Promise<{ from?: string | string[]; partner?: string | string[] }>
}) {
  // Permite sacola visitante (localStorage) sem forçar login antes do checkout
  const user = await getCurrentUser()
  if (!user) {
    return <GuestCartView />
  }

  const resolvedParams = searchParams ? await searchParams : {}
  const fromParam = Array.isArray(resolvedParams.from) ? resolvedParams.from[0] : resolvedParams.from
  const partnerParam = Array.isArray(resolvedParams.partner) ? resolvedParams.partner[0] : resolvedParams.partner

  const [cartPageData] = await Promise.all([
    getCachedCart(user.id),
    fromParam === "cart_abandoned"
      ? recordCartAbandonmentClick({
          userId: user.id,
          partnerId: partnerParam || null,
        }).catch(() => {})
      : Promise.resolve(),
  ])

  return (
    <>
      <GuestCartSync />
      <CartPageClient
        itemsByPartner={cartPageData.itemsByPartner}
        userId={user.id}
        initialCartCount={cartPageData.cartCount}
        initialUserProfile={cartPageData.userProfile}
        initialUserAddresses={cartPageData.userAddresses}
      />
    </>
  )
}
