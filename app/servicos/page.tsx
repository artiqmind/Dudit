import type { Metadata } from "next"
import { MarketplaceHomePageServer } from "@/components/marketplace/MarketplaceHomePageServer"

export const metadata: Metadata = {
    title: "Dudit Serviços | Agende horários e peça orçamentos na sua cidade",
    description: "Encontre profissionais, salões, oficinas, assistências e prestadores de serviço perto de você na Dudit.",
    alternates: {
        canonical: "https://dudit.com.br/servicos",
    },
    openGraph: {
        title: "Dudit Serviços | Agende horários e peça orçamentos na sua cidade",
        description: "Encontre profissionais e prestadores de serviço perto de você na Dudit.",
        url: "https://dudit.com.br/servicos",
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
}

export default function ServicosPage({
    searchParams,
}: {
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    return (
        <MarketplaceHomePageServer
            activeVertical="servicos"
            searchParams={searchParams}
            srHeading="Dudit Serviços - Profissionais e agendamentos perto de você"
        />
    )
}
