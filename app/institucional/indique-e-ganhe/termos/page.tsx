import Link from "next/link";
import type { Metadata } from "next";
import { Footer, Navbar } from "@/components/InstitucionalShared";

const termsUrl = "https://dudit.com.br/institucional/indique-e-ganhe/termos";

export const metadata: Metadata = {
    title: { absolute: "Termos do programa Indique e Ganhe | Dudit" },
    description: "Consulte as regras de participação, indicação, carência, comissão, repasse via Pix e antifraude do programa Indique e Ganhe da Dudit.",
    alternates: { canonical: termsUrl },
    openGraph: {
        title: "Termos do programa Indique e Ganhe | Dudit",
        description: "Regras de participação, carência de 15 dias, comissão de 20% e repasse mensal do programa de indicação da Dudit.",
        url: termsUrl,
        siteName: "Dudit",
        locale: "pt_BR",
        type: "website",
    },
    twitter: {
        card: "summary_large_image",
        title: "Termos do programa Indique e Ganhe | Dudit",
        description: "Regras de participação, carência de 15 dias, comissão de 20% e repasse mensal do programa de indicação da Dudit.",
    },
};

const sections = [
    {
        title: "1. Quem pode participar e natureza do programa",
        paragraphs: [
            "Pode participar do programa Indique e Ganhe qualquer pessoa física maior de 18 anos ou pessoa jurídica regularmente constituída que possua uma conta Dudit ativa e em conformidade com os Termos de Uso da plataforma. Para receber repasses, o participante deve manter seus dados atualizados e cadastrar uma chave Pix válida de sua própria titularidade (mesmo CPF ou CNPJ).",
            "O Indique e Ganhe é um programa de indicação e afiliados de nível único (single-tier): o participante recebe comissão exclusivamente pelas assinaturas pagas dos negócios que indicar diretamente. Não há remuneração sobre indicações de terceiros, nem qualquer estrutura de marketing multinível.",
            "A participação não cria vínculo empregatício, societário, de representação comercial, mandato ou agência entre o participante e a Dudit. O participante atua de forma totalmente independente e não pode assumir obrigações nem falar em nome da empresa.",
        ],
    },
    {
        title: "2. Registro e atribuição da indicação",
        paragraphs: [
            "Cada participante recebe um link exclusivo no painel da Dudit. Quando um visitante acessa a plataforma por esse link, o sistema grava um identificador técnico (cookie) válido por 30 (trinta) dias corridos, seguindo o critério de primeiro clique válido (first-touch): um link posterior não sobrescreve um código válido já ativo no navegador.",
            "Para que a indicação seja registrada, o novo parceiro deve criar sua conta utilizando o link ou vincular-se em até 7 (sete) dias corridos após a criação de uma conta gratuita, sempre antes de concluir qualquer compra paga de assinatura na Dudit. Contas criadas há mais de 7 dias ou que já tenham concluído alguma assinatura paga não são elegíveis a vínculo retroativo.",
            "A atribuição depende de o sistema conseguir identificar tecnicamente o código válido no momento do cadastro ou contratação elegível. Não é possível solicitar atribuição manual posterior caso o indicado tenha se cadastrado sem o código ou fora das janelas acima.",
        ],
    },
    {
        title: "3. Condutas proibidas e prevenção a fraudes",
        paragraphs: [
            "São estritamente proibidas e não geram direito a comissão ou benefício: (a) autoindicações, inclusive por meio de contas secundárias ou de terceiros ligados ao mesmo negócio; (b) indicações entre contas que compartilhem CPF, CNPJ, e-mail normalizado, chave Pix ou dados de pagador no meio de pagamento; (c) indicações circulares ou cruzadas (por exemplo, conta A indica conta B e conta B indica conta A); (d) contas duplicadas, múltiplas lojas criadas pelo mesmo usuário para reutilizar o período grátis ou cadastros fictícios.",
            "A Dudit utiliza verificações automatizadas e manuais de integridade no momento do cadastro e de cada cobrança. Caso sejam detectados indícios razoáveis de fraude, abuso ou violação destes termos, a Dudit poderá reter comissões para análise, cancelar comissões pendentes, revogar permanentemente o vínculo da indicação e suspender ou encerrar a participação da conta no programa.",
        ],
    },
    {
        title: "4. Benefício para o novo parceiro (15 dias grátis)",
        paragraphs: [
            "O parceiro indicado recebe 15 (quinze) dias grátis uma única vez por usuário e por negócio, aplicados à sua primeira assinatura paga elegível. O benefício exige que o vínculo de indicação esteja ativo e regular e que o usuário nunca tenha concluído uma assinatura paga nem usufruído anteriormente do período grátis de indicação na Dudit.",
            "O benefício só é consumido quando a primeira assinatura paga elegível é efetivamente ativada no fluxo de pagamento. O período grátis não é conversível em dinheiro, não pode ser transferido nem acumulado com outras promoções, salvo indicação expressa da Dudit. Após o término dos 15 dias, a assinatura segue a cobrança regular do plano escolhido, podendo ser cancelada a qualquer momento conforme os Termos de Uso.",
        ],
    },
    {
        title: "5. Comissão recorrente, vigência e alterações futuras",
        paragraphs: [
            "A comissão vigente é de 20% (vinte por cento) sobre o valor efetivamente pago em cada cobrança mensal de assinatura elegível concluída pelo parceiro indicado. Não geram comissão períodos de teste grátis, cobranças pendentes, recusadas, falhas, canceladas, estornadas, objeto de contestação (chargeback) ou cobranças de teste interno.",
            "Atualmente, a comissão é recorrente sem limite fixo de meses enquanto a assinatura paga do indicado permanecer ativa, o vínculo de indicação estiver regular e a conta do participante permanecer ativa no programa.",
            "A Dudit reserva-se o direito de, a qualquer momento, ajustar o percentual de comissão ou instituir um teto temporal (limite máximo de meses ou ciclos de comissão por indicado) para novas indicações ou para ciclos futuros, mediante aviso prévio mínimo de 30 (trinta) dias corridos, comunicado pelo e-mail cadastrado da conta, exibido no painel do programa e publicado nesta página. Comissões já registradas até a data de vigência da mudança permanecem sujeitas às regras válidas no momento da respectiva cobrança.",
        ],
    },
    {
        title: "6. Carência de 15 dias, valor mínimo e calendário de repasse",
        paragraphs: [
            "Toda comissão gerada passa por um período obrigatório de carência e validação de 15 (quinze) dias corridos a contar da confirmação do pagamento do indicado. Esse prazo existe para cobrir o direito legal de arrependimento (Código de Defesa do Consumidor), eventuais estornos, contestações de pagamento e conferência antifraude.",
            "Após a carência de 15 dias, e não havendo pendência de revisão, o valor passa ao estado de saldo disponível para repasse. O valor mínimo acumulado para liberação do repasse é de R$ 25,00 (vinte e cinco reais). Caso o saldo disponível seja inferior a R$ 25,00 na data de corte, o valor não expira e permanece acumulado automaticamente para o próximo ciclo mensal.",
            "Os repasses do saldo disponível igual ou superior a R$ 25,00 são realizados por Pix todo dia 10 (dez) de cada mês, ou no próximo dia útil bancário caso o dia 10 caia em sábado, domingo ou feriado nacional, para a chave Pix válida cadastrada pelo participante no painel. É responsabilidade exclusiva do participante manter a chave Pix correta e de sua titularidade; dados incorretos ou ausentes adiam o repasse para o ciclo seguinte após a regularização.",
        ],
    },
    {
        title: "7. Estornos, chargebacks e compensação (clawback)",
        paragraphs: [
            "Se uma cobrança do indicado for cancelada, estornada ou sofrer chargeback enquanto a comissão correspondente ainda estiver pendente ou em carência, a comissão será cancelada automaticamente.",
            "Caso o estorno, chargeback ou comprovação de fraude ocorra após o repasse já ter sido pago ao participante, a Dudit registrará o evento de estorno pós-pago e poderá compensar (deduzir) o valor correspondente de comissões futuras do participante ou buscar a restituição pelos meios cabíveis em lei, mediante notificação.",
        ],
    },
    {
        title: "8. Obrigações fiscais e divulgação responsável",
        paragraphs: [
            "O participante é integralmente responsável por declarar os valores recebidos e cumprir todas as obrigações fiscais, tributárias e previdenciárias aplicáveis ao seu enquadramento (pessoa física ou pessoa jurídica), bem como pela emissão de documento fiscal caso solicitado ou exigido por lei.",
            "A divulgação do link deve ser honesta, transparente e respeitosa, deixando claro que se trata de uma indicação/link de afiliado. É expressamente proibido: (a) contratar anúncios pagos (Google Ads, Meta Ads ou similares) utilizando a marca Dudit, variações ortográficas ou o domínio oficial como palavra-chave (brand bidding); (b) enviar spam ou mensagens em massa sem consentimento; (c) utilizar identidade visual, contas sociais ou anúncios que se passem por canais oficiais da Dudit; (d) prometer descontos, cupons, funcionalidades ou resultados não descritos nos canais oficiais.",
        ],
    },
    {
        title: "9. Privacidade e proteção de dados (LGPD)",
        paragraphs: [
            "Para operar o programa, atribuir indicações, calcular comissões, realizar pagamentos via Pix, cumprir obrigações legais e prevenir fraudes, a Dudit trata dados cadastrais, fiscais (CPF/CNPJ), chave Pix, registros de cobrança e sinais técnicos de validação, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018) e com a Política de Privacidade da Dudit.",
            "O participante não deve fornecer à Dudit dados pessoais de terceiros sem base legal adequada, devendo limitar-se a compartilhar seu próprio link exclusivo.",
        ],
    },
    {
        title: "10. Alterações, encerramento e disposições gerais",
        paragraphs: [
            "A Dudit poderá atualizar estes termos para refletir melhorias operacionais, medidas de segurança ou exigências legais. Alterações materiais nas regras financeiras (percentual, teto de recorrência, carência, valor mínimo, data de repasse ou encerramento do programa) serão comunicadas com antecedência mínima de 30 (trinta) dias corridos por e-mail cadastrado, aviso no painel da plataforma e atualização da data nesta página.",
            "O participante pode deixar de divulgar seu link a qualquer momento. Em caso de encerramento definitivo do programa pela Dudit, todas as comissões legítimas já registradas até a data de encerramento seguirão normalmente o prazo de carência de 15 dias e serão quitadas no ciclo seguinte, independentemente do valor mínimo de R$ 25,00, ressalvados os casos de fraude ou estorno.",
            "Estes termos complementam os Termos de Uso e a Política de Privacidade da Dudit e são regidos pelas leis da República Federativa do Brasil. Em caso de dúvidas sobre uma indicação, análise ou repasse, entre em contato com o suporte oficial pela plataforma.",
        ],
    },
];

export default function ReferralTermsPage() {
    return (
        <div className="min-h-screen bg-white dark:bg-dark-surface">
            <Navbar />
            <main className="px-4 pb-24 pt-32 sm:px-6">
                <header className="mx-auto mb-12 max-w-4xl">
                    <Link href="/institucional/indique-e-ganhe" className="mb-6 inline-flex text-sm font-semibold text-brand-green hover:underline">← Voltar para Indique e Ganhe</Link>
                    <p className="mb-4 text-xs font-bold uppercase tracking-widest text-brand-inactive-text">Dudit · Programa de indicação</p>
                    <h1 className="mb-5 text-4xl font-bold leading-tight text-brand-dark dark:text-dark-heading md:text-5xl">Termos do programa Indique e Ganhe</h1>
                    <p className="text-brand-inactive-text">Última atualização: 9 de dezembro de 2026</p>
                    <p className="mt-6 rounded-r-xl border-l-4 border-brand-green bg-brand-gray px-5 py-4 leading-relaxed text-brand-dark dark:bg-dark-border/40 dark:text-dark-heading">
                        Estes termos regulam a participação no programa Indique e Ganhe da Dudit, incluindo atribuição de indicações, carência de 15 dias, cálculo de comissão de 20%, repasse mensal via Pix (mínimo de R$ 25,00 todo dia 10) e regras antifraude. Ao compartilhar seu link ou cadastrar sua chave Pix, você concorda com estas condições.
                    </p>
                </header>

                <div className="mx-auto max-w-4xl space-y-10">
                    {sections.map((section) => (
                        <section key={section.title} className="border-b border-brand-border pb-8 last:border-b-0 dark:border-dark-border">
                            <h2 className="mb-4 text-2xl font-bold text-brand-dark dark:text-dark-heading">{section.title}</h2>
                            <div className="space-y-4 text-base leading-relaxed text-brand-inactive-text">
                                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                            </div>
                        </section>
                    ))}
                    <div className="rounded-2xl border border-brand-border bg-brand-gray p-6 text-sm leading-relaxed text-brand-inactive-text dark:border-dark-border dark:bg-dark-border/30">
                        Consulte também os <Link href="/institucional/termos" className="font-semibold text-brand-green underline underline-offset-2">Termos de Uso</Link> e a <Link href="/institucional/privacidade" className="font-semibold text-brand-green underline underline-offset-2">Política de Privacidade</Link> da Dudit.
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
}
