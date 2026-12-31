import { createDuditOgImage, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/seo/og-image";

export const alt = "Comprar e agendar na Dudit - Lojas perto de você e no Brasil inteiro";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
    return createDuditOgImage({
        eyebrow: "PARA QUEM COMPRA",
        title: "Compre perto ou do Brasil todo",
        highlight: "sem preço inflado",
        subtitle: "Descubra lojas, peça delivery e agende serviços direto com quem faz.",
        pills: ["100% grátis pra comprar", "Delivery e envio nacional", "Agendamento online"],
        urlPath: "dudit.com.br/institucional/comprar",
        mascot: "Funcionarios.png",
        ctaLabel: "Descobrir",
    });
}
