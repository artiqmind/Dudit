import type { Metadata } from "next";
import { SISTEMA_FAQ, getInstitutionalFaqJsonLd } from "@/lib/constants/institutional-faq";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

const SISTEMA_TITLE = "Sistema de Gestão Simples para Lojas e Serviços | Dudit";
const SISTEMA_DESCRIPTION =
    "Organize caixa, estoque, financeiro, agenda online, orçamentos em PDF e ordens de serviço no celular ou PC. Comece grátis com 0% de comissão.";
const SISTEMA_URL = "https://dudit.com.br/institucional/sistema";

export const metadata: Metadata = {
    title: {
        absolute: SISTEMA_TITLE,
    },
    description: SISTEMA_DESCRIPTION,
    openGraph: {
        title: SISTEMA_TITLE,
        description: SISTEMA_DESCRIPTION,
        url: SISTEMA_URL,
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: SISTEMA_TITLE,
        description: SISTEMA_DESCRIPTION,
    },
    alternates: {
        canonical: SISTEMA_URL,
    },
};

const sistemaJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "SoftwareApplication",
            "@id": `${SISTEMA_URL}#software`,
            name: "Sistema de Gestão Dudit",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web, Android, iOS",
            url: SISTEMA_URL,
            description: SISTEMA_DESCRIPTION,
            publisher: { "@id": "https://dudit.com.br/#organization" },
            featureList: [
                "Frente de caixa (PDV) no celular e computador",
                "Controle de estoque com grade de cores e tamanhos",
                "Etiquetas com código de barras",
                "Agendamento online 24 horas",
                "Orçamentos em PDF pelo WhatsApp",
                "Ordens de serviço (OS) com fotos e garantia",
                "Controle financeiro, fluxo de caixa e DRE",
                "Vitrine online integrada com 0% de comissão",
            ],
            offers: {
                "@type": "AggregateOffer",
                lowPrice: "0.00",
                highPrice: "49.90",
                priceCurrency: "BRL",
            },
        },
        {
            "@type": "BreadcrumbList",
            "@id": `${SISTEMA_URL}#breadcrumb`,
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
                    name: "Sistema de Gestão",
                    item: SISTEMA_URL,
                },
            ],
        },
        getInstitutionalFaqJsonLd(SISTEMA_FAQ, `${SISTEMA_URL}#faq`),
    ],
};

export default function InstitucionalSistemaLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(sistemaJsonLd) }}
            />
            {children}
        </>
    );
}
