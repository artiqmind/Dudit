import type { Metadata } from "next";
import { safeJsonLdStringify } from "@/lib/utils/safe-json-ld";

const LANCAMENTO_TITLE = "Anuncie e Gerencie seu Negócio com 0% de Comissão | Dudit";
const LANCAMENTO_DESCRIPTION =
    "Marketplace local e nacional + sistema de gestão com 0% de comissão. Receba pedidos direto no sistema ou no WhatsApp, com delivery local, envio Brasil e planos a partir de R$ 0.";
const LANCAMENTO_URL = "https://dudit.com.br/lancamento";

export const metadata: Metadata = {
    title: {
        absolute: LANCAMENTO_TITLE,
    },
    description: LANCAMENTO_DESCRIPTION,
    openGraph: {
        title: LANCAMENTO_TITLE,
        description: LANCAMENTO_DESCRIPTION,
        url: LANCAMENTO_URL,
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: LANCAMENTO_TITLE,
        description: LANCAMENTO_DESCRIPTION,
    },
    alternates: {
        canonical: LANCAMENTO_URL,
    },
};

const lancamentoJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "WebPage",
            "@id": `${LANCAMENTO_URL}#webpage`,
            url: LANCAMENTO_URL,
            name: LANCAMENTO_TITLE,
            description: LANCAMENTO_DESCRIPTION,
            inLanguage: "pt-BR",
            isPartOf: { "@id": "https://dudit.com.br/#website" },
            about: { "@id": "https://dudit.com.br/#organization" },
        },
        {
            "@type": "SoftwareApplication",
            name: "Dudit",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Web, Android, iOS",
            offers: {
                "@type": "AggregateOffer",
                lowPrice: "0.00",
                highPrice: "49.90",
                priceCurrency: "BRL",
            },
        },
    ],
};

export default function LancamentoLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(lancamentoJsonLd) }}
            />
            {children}
        </>
    );
}
