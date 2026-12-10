import type { Metadata } from "next";
import { COMPRAR_FAQ, getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

const COMPRAR_TITLE = "Comprar e Agendar na Dudit: Lojas Perto de Você e no Brasil";
const COMPRAR_DESCRIPTION =
    "Descubra produtos e serviços na sua cidade ou com envio pro Brasil todo. Compre direto da loja sem preço inflado por comissão, peça delivery ou agende horários online.";
const COMPRAR_URL = "https://dudit.com.br/institucional/comprar";

export const metadata: Metadata = {
    title: {
        absolute: COMPRAR_TITLE,
    },
    description: COMPRAR_DESCRIPTION,
    openGraph: {
        title: COMPRAR_TITLE,
        description: COMPRAR_DESCRIPTION,
        url: COMPRAR_URL,
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: COMPRAR_TITLE,
        description: COMPRAR_DESCRIPTION,
    },
    alternates: {
        canonical: COMPRAR_URL,
    },
};

const comprarJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "WebPage",
            "@id": `${COMPRAR_URL}#webpage`,
            url: COMPRAR_URL,
            name: COMPRAR_TITLE,
            description: COMPRAR_DESCRIPTION,
            inLanguage: "pt-BR",
            isPartOf: { "@id": "https://dudit.com.br/#website" },
            about: { "@id": "https://dudit.com.br/#organization" },
        },
        {
            "@type": "Service",
            "@id": `${COMPRAR_URL}#service`,
            name: "Compras Locais, Nacionais e Agendamento de Serviços na Dudit",
            serviceType: "Marketplace local e nacional para consumidores",
            provider: { "@id": "https://dudit.com.br/#organization" },
            areaServed: {
                "@type": "Country",
                name: "Brasil",
            },
            offers: {
                "@type": "Offer",
                price: "0.00",
                priceCurrency: "BRL",
            },
            description: COMPRAR_DESCRIPTION,
        },
        {
            "@type": "BreadcrumbList",
            "@id": `${COMPRAR_URL}#breadcrumb`,
            itemListElement: [
                {
                    "@type": "ListItem",
                    position: 1,
                    name: "Início",
                    item: "https://dudit.com.br",
                },
                {
                    "@type": "ListItem",
                    position: 2,
                    name: "Para quem compra",
                    item: COMPRAR_URL,
                },
            ],
        },
        getInstitutionalFaqJsonLd(COMPRAR_FAQ, `${COMPRAR_URL}#faq`),
    ],
};

export default function InstitucionalComprarLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(comprarJsonLd) }}
            />
            {children}
        </>
    );
}
