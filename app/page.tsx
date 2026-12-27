import type { Metadata } from "next"
import { MarketplaceHomePageServer } from "@/components/marketplace/MarketplaceHomePageServer"
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld"
import { absoluteAsset } from "@/lib/assets/static-assets"

const homeJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "Organization",
            "@id": "https://dudit.com.br/#organization",
            name: "Dudit",
            url: "https://dudit.com.br",
            logo: absoluteAsset("/images/Icon.png"),
            description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios.",
            areaServed: {
                "@type": "Country",
                name: "Brasil",
            },
            sameAs: [
                "https://instagram.com/usedudit",
                "https://x.com/usedudit",
            ],
            contactPoint: {
                "@type": "ContactPoint",
                contactType: "customer support",
                email: "contato@dudit.com.br",
                url: "https://dudit.com.br/institucional/contato",
                availableLanguage: ["Portuguese"],
            },
        },
        {
            "@type": "WebSite",
            "@id": "https://dudit.com.br/#website",
            url: "https://dudit.com.br",
            name: "Dudit",
            description: "A Dudit é um marketplace com vitrine online e sistema de gestão para pequenos negócios.",
            publisher: {
                "@id": "https://dudit.com.br/#organization",
            },
            inLanguage: "pt-BR",
            potentialAction: {
                "@type": "SearchAction",
                target: {
                    "@type": "EntryPoint",
                    urlTemplate: "https://dudit.com.br/explorar?q={search_term_string}",
                },
                "query-input": "required name=search_term_string",
            },
        },
    ],
}

export const metadata: Metadata = {
    title: {
        absolute: "Dudit | Comprou, Vendeu, Resolveu!",
    },
    description: "Encontre lojas, produtos e serviços perto de você ou com entrega para todo o Brasil. Veja o que tem na sua cidade e fale direto com quem vende.",
    openGraph: {
        title: "Dudit | Comprou, Vendeu, Resolveu!",
        description: "Encontre lojas, produtos e serviços perto de você ou com entrega para todo o Brasil. Veja o que tem na sua cidade e fale direto com quem vende.",
        url: "https://dudit.com.br",
        siteName: "Dudit",
        images: [
            {
                url: "https://dudit.com.br/og-image.png",
                width: 1200,
                height: 630,
                alt: "Dudit - Comprou, Vendeu, Resolveu!",
            },
        ],
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        site: "@usedudit",
        creator: "@usedudit",
        title: "Dudit | Comprou, Vendeu, Resolveu!",
        description: "Encontre lojas, produtos e serviços perto de você ou com entrega para todo o Brasil. Veja o que tem na sua cidade e fale direto com quem vende.",
        images: ["https://dudit.com.br/og-image.png"],
    },
    alternates: {
        canonical: "https://dudit.com.br",
        languages: {
            "pt-BR": "https://dudit.com.br",
        },
    },
}

export default function HomePage({
    searchParams,
}: {
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>
}) {
    return (
        <MarketplaceHomePageServer
            activeVertical="all"
            searchParams={searchParams}
            srHeading="Dudit - Encontre lojas, produtos e serviços perto de você ou com entrega para todo o Brasil"
            jsonLdScript={safeJsonLdStringify(homeJsonLd)}
        />
    )
}
