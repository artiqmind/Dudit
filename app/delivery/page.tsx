import type { Metadata } from "next"
import { MarketplaceHomePageServer } from "@/components/marketplace/MarketplaceHomePageServer"

export const metadata: Metadata = {
    title: "Dudit Delivery | Lojas com entrega rápida perto de você",
    description: "Peça com entrega rápida nas lojas locais da sua cidade na Dudit. Veja lojas abertas agora, tempo estimado e taxa de entrega.",
    alternates: {
        canonical: "https://dudit.com.br/delivery",
    },
    openGraph: {
        title: "Dudit Delivery | Lojas com entrega rápida perto de você",
        description: "Peça com entrega rápida nas lojas locais da sua cidade na Dudit.",
        url: "https://dudit.com.br/delivery",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
}

export default function DeliveryPage({
    searchParams,
}: {
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    return (
        <MarketplaceHomePageServer
            activeVertical="delivery"
            searchParams={searchParams}
            srHeading="Dudit Delivery - Lojas com entrega rápida na sua cidade"
        />
    )
}
