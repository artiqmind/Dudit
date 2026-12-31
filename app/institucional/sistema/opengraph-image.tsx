import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Sistema de Gestão Dudit para lojas e prestadores de serviço";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "SISTEMA DE GESTÃO",
        title: "Organize sua loja ou serviço",
        highlight: "direto no celular",
        subtitle: "Caixa, estoque, agenda online, orçamentos em PDF e ordens de serviço sem complicação.",
        pills: ["Para lojas e serviços", "Comece grátis", "0% de comissão"],
        urlPath: "dudit.com.br/institucional/sistema",
        mascot: "GestaoCompleta.png",
        ctaLabel: "Conhecer sistema",
    });
}
