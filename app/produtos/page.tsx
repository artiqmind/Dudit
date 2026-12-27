import type { Metadata } from "next"
import { MarketplaceHomePageServer } from "@/components/marketplace/MarketplaceHomePageServer"

export const metadata: Metadata = {
    title: "Dudit Produtos | Marketplace local e para todo o Brasil",
    description: "Encontre produtos de lojas perto de você ou com envio para todo o Brasil na Dudit. Compre direto com quem vende.",
    alternates: {
        canonical: "https://dudit.com.br/produtos",
    },
    openGraph: {
        title: "Dudit Produtos | Marketplace local e para todo o Brasil",
        description: "Encontre produtos de lojas perto de você ou com envio para todo o Brasil na Dudit.",
        url: "https://dudit.com.br/produtos",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
}

export default function ProdutosPage({
    searchParams,
}: {
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    return (
        <MarketplaceHomePageServer
            activeVertical="produtos"
            searchParams={searchParams}
            srHeading="Dudit Produtos - Marketplace local e para todo o Brasil"
        />
    )
}
