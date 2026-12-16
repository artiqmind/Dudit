import { cache } from "react"
import { notFound, redirect } from "next/navigation"
import { after } from "next/server"
import { headers } from "next/headers"
import { getCollectionWithItems, recordCollectionView } from "@/app/actions/marketplace/collections"
import { CollectionDetailPage } from "@/components/marketplace/CollectionDetailPage"
import { getCollectionUrl } from "@/lib/utils/url-generator"
import { getCurrentUser } from "@/lib/auth/server-user"
import { getTrustedClientIP } from "@/lib/security/client-ip"
import { Metadata } from "next"
import { absoluteAsset } from "@/lib/assets/static-assets"

export const dynamic = "force-dynamic"

const getCollectionCached = cache(getCollectionWithItems)

interface PageProps {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const collection = await getCollectionCached(id)
  if (!collection) return { title: "Coleção não encontrada - Dudit" }

  const canonicalUrl = `https://dudit.com.br${getCollectionUrl(collection)}`

  return {
    title: `${collection.name} - Dudit`,
    description: collection.description || `Coleção de produtos e serviços na Dudit`,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: `${collection.name} - Dudit`,
      description: collection.description || `Coleção de produtos e serviços na Dudit`,
      url: canonicalUrl,
      images: [
        {
          url: collection.cover_url || absoluteAsset("/images/Logo.png"),
          alt: collection.name,
        },
      ],
    },
  }
}

export default async function CollectionPage({ params }: PageProps) {
  const { id } = await params
  const [collection, currentUser] = await Promise.all([
    getCollectionCached(id),
    getCurrentUser(),
  ])

  if (!collection) notFound()

  // Canonical URL redirect (UUID -> short_id)
  const canonicalUrl = getCollectionUrl(collection)
  const currentPath = `/colecoes/${id}`
  if (currentPath !== canonicalUrl) {
    redirect(canonicalUrl)
  }

  // Fire-and-forget view increment (skip when the author is viewing/editing their own collection).
  // Runs after the response is sent so Redis/DB latency never delays the page.
  if (!currentUser || currentUser.id !== collection.author_id) {
    const requestHeaders = await headers()
    const platformIP = getTrustedClientIP(requestHeaders)
    after(() => {
      recordCollectionView(collection.id, platformIP).catch(() => {})
    })
  }

  const { items: collectionItems, ...collectionData } = collection

  return <CollectionDetailPage collection={collectionData} initialItems={collectionItems} />
}

