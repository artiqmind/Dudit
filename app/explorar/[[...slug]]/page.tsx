import type { Metadata } from "next"
import {
    generateMetadata as generateExploreMetadata,
    renderVerticalExplorePage,
} from "@/components/marketplace/ExplorePageServer"

export async function generateMetadata({
    params,
    searchParams,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}): Promise<Metadata> {
    return generateExploreMetadata({ params, searchParams })
}

export default async function ExplorarPage({
    params,
    searchParams,
}: {
    params: Promise<{ slug?: string[] }>
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    return renderVerticalExplorePage({ params, searchParams })
}
