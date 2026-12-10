import { MarketplaceHeader } from "@/components/marketplace/MarketplaceHeader"
import { MarketplaceFooterSkeleton } from "@/components/marketplace/MarketplaceFooterSkeleton"
import { SkeletonLoader } from "@/components/reusable"

export default function CollectionDetailLoading() {
    return (
        <>
            <MarketplaceHeader />
            <div className="min-h-screen bg-white dark:bg-dark-background pt-[90px] lg:pt-[110px] flex flex-col">
                <main className="container mx-auto px-4 max-w-[1400px] flex-grow pb-24 lg:pb-12 mt-4">
                    <div className="mb-8 space-y-3">
                        <SkeletonLoader width={240} height={32} className="rounded" />
                        <SkeletonLoader width={360} height={16} className="rounded" />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
                        {Array.from({ length: 10 }).map((_, i) => (
                            <div key={i} className="space-y-2">
                                <SkeletonLoader height={220} className="rounded-xl" />
                                <SkeletonLoader width="80%" height={14} className="rounded" />
                                <SkeletonLoader width="50%" height={14} className="rounded" />
                            </div>
                        ))}
                    </div>
                </main>
                <MarketplaceFooterSkeleton />
            </div>
        </>
    )
}
