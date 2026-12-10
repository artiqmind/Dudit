import type { Metadata } from "next";
import { VENDER_FAQ, getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

const VENDER_TITLE = "Anunciar na Dudit: Marketplace Local e Nacional com 0% de Comissão";
const VENDER_DESCRIPTION =
    "A Dudit é um marketplace local e nacional com 0% de comissão. Anuncie produtos e serviços com retirada, delivery na sua cidade ou envio pelos Correios e transportadoras pro Brasil todo - sem precisar trocar de sistema.";
const VENDER_URL = "https://dudit.com.br/institucional/vender";

export const metadata: Metadata = {
    title: {
        absolute: VENDER_TITLE,
    },
    description: VENDER_DESCRIPTION,
    openGraph: {
        title: VENDER_TITLE,
        description: VENDER_DESCRIPTION,
        url: VENDER_URL,
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: VENDER_TITLE,
        description: VENDER_DESCRIPTION,
    },
    alternates: {
        canonical: VENDER_URL,
    },
};

const venderJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "WebPage",
            "@id": `${VENDER_URL}#webpage`,
            url: VENDER_URL,
            name: VENDER_TITLE,
            description: VENDER_DESCRIPTION,
            inLanguage: "pt-BR",
            isPartOf: { "@id": "https://dudit.com.br/#website" },
            about: { "@id": "https://dudit.com.br/#organization" },
        },
        {
            "@type": "Service",
            "@id": `${VENDER_URL}#service`,
            name: "Vitrine e Anúncios no Marketplace Dudit",
            serviceType: "Marketplace online com 0% de comissão",
            provider: { "@id": "https://dudit.com.br/#organization" },
            areaServed: {
                "@type": "Country",
                name: "Brasil",
            },
            offers: {
                "@type": "AggregateOffer",
                lowPrice: "0.00",
                highPrice: "49.90",
                priceCurrency: "BRL",
            },
            description: VENDER_DESCRIPTION,
        },
        {
            "@type": "BreadcrumbList",
            "@id": `${VENDER_URL}#breadcrumb`,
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
                    name: "Para quem vende",
                    item: VENDER_URL,
                },
            ],
        },
        getInstitutionalFaqJsonLd(VENDER_FAQ, `${VENDER_URL}#faq`),
    ],
};

export default function InstitucionalVenderLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(venderJsonLd) }}
            />
            {children}
        </>
    );
}
