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
    return generateVerticalExploreMetadata({ params, searchParams, forcedVertical: "servicos" })
}

export default async function ServicosExplorePage({
    params,
    searchParams,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    return renderVerticalExplorePage({ params, searchParams, forcedVertical: "servicos" })
}
