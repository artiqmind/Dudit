import type { Metadata } from "next"
import {
    generateVerticalExploreMetadata,
    renderVerticalExplorePage,
} from "@/components/marketplace/ExplorePageServer"

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}): Promise<Metadata> {
    return generateVerticalExploreMetadata({ params, searchParams, forcedVertical: "delivery" })
}

export default async function DeliveryExplorePage({
    params,
    searchParams,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    return renderVerticalExplorePage({ params, searchParams, forcedVertical: "delivery" })
}
