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
    return generateVerticalExploreMetadata({ params, searchParams, forcedVertical: "produtos" })
}

export default async function ProdutosExplorePage({
    params,
    searchParams,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    return renderVerticalExplorePage({ params, searchParams, forcedVertical: "produtos" })
}
