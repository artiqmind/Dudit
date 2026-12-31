import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Anunciar na Dudit - Marketplace na sua cidade e no Brasil com 0% de comissão";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "ANUNCIAR NA DUDIT",
        title: "Sua vitrine no marketplace",
        highlight: "com 0% de comissão",
        subtitle: "Venda na sua cidade e pro Brasil inteiro sem precisar trocar de sistema.",
        pills: ["0% de comissão", "Local e Brasil inteiro", "Comece grátis"],
        urlPath: "dudit.com.br/institucional/vender",
        mascot: "Vendas.png",
        ctaLabel: "Anunciar agora",
    });
}
