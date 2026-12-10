import ThreeDotsLoader from "@/components/reusable/ThreeDotsLoader"
import { MarketplaceFooterSkeleton } from "@/components/marketplace/MarketplaceFooterSkeleton"

export default function FavoritosLoading() {
  return (
    <div className="flex min-h-screen w-full flex-col bg-white dark:bg-dark-background">
      <div className="flex flex-1 items-center justify-center px-4 py-24">
        <ThreeDotsLoader />
      </div>
      <MarketplaceFooterSkeleton />
    </div>
  )
}
