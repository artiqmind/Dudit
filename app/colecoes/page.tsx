import { getCurrentUser } from "@/lib/auth/authorization"
import { getUserCollections } from "@/app/actions/marketplace/collections"
import { UserCollectionsPage } from "@/components/marketplace/UserCollectionsPage"
import { getMarketplaceHomeSessionData } from "@/lib/data/user"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function MinhasColecoesPage() {
  const user = await getCurrentUser()

  if (!user) {
    redirect("/auth/login?next=/colecoes")
  }

  const [collectionsResult, sessionData] = await Promise.all([
    getUserCollections(user.id, undefined, 200),
    getMarketplaceHomeSessionData(user.id),
  ])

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

  return (
    <UserCollectionsPage
      collections={collectionsResult.items || []}
      userProfile={userProfile}
      cartCount={sessionData?.cartCount || 0}
    />
  )
}
