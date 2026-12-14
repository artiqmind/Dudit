import VideosManagement from "@/components/erp/marketing/VideosManagement"
import { ERPPageHeader } from "@/components/erp/page-header-state"
import { FadeIn } from "@/components/animations/FadeIn"
import { getErpRequestContext } from "@/lib/auth/erp-context"
import { getPartnerCommunityVideos } from "@/app/actions/marketplace/community-videos"

export default async function Page() {
    const context = await getErpRequestContext()
    const initialVideos = context
        ? (await getPartnerCommunityVideos(context.partnerId)).items
        : undefined

    return (
        <>
            <ERPPageHeader title="Vídeos" />
            <FadeIn className="p-4">
                <VideosManagement initialVideos={initialVideos} />
            </FadeIn>
        </>
    )
}
