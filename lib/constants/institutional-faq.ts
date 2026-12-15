export interface InstitutionalFaqItem {
    question: string;
    answer: string;
}

export const COMPRAR_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Por que os preços na Dudit costumam ser mais justos?",
        answer: "Porque a Dudit cobra 0% de comissão de quem vende. Em aplicativos e marketplaces grandes, a loja paga taxas altas e acaba jogando isso no preço do produto. Aqui você compra direto da loja, sem essa gordura no meio.",
    },
    {
        question: "Consigo comprar só na minha cidade ou de lojas de outros estados?",
        answer: "Os dois. Quando você busca algo, a Dudit mostra primeiro lojas perto de você (pra retirar ou receber por delivery/entrega local) e também opções de todo o Brasil que enviam pelos Correios e transportadoras.",
    },
    {
        question: "Como funciona pra agendar um serviço ou pedir orçamento?",
        answer: "Nos prestadores com agenda aberta, você vê os horários livres na hora e já marca direto pelo celular - sem precisar ficar esperando resposta no WhatsApp. Pra serviços sob medida (como oficina, assistência ou reformas), você pede o orçamento e acompanha tudo certinho na sua conta.",
    },
    {
        question: "Pago alguma taxa extra pra comprar ou agendar na Dudit?",
        answer: "Não. Criar conta, buscar lojas, comprar produtos, agendar horários e pedir orçamentos na Dudit é 100% gratuito pro comprador.",
    },
    {
        question: "Se eu tiver uma dúvida sobre o produto ou serviço, falo com quem?",
        answer: "Direto com a loja ou o prestador de serviço, sem robô nem intermediário escondendo o contato. Você pode chamar no WhatsApp da loja ou acompanhar tudo pelo seu pedido.",
    },
];

export const VENDER_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Já uso outro sistema (ou não quero usar sistema nenhum). Posso só anunciar?",
        answer: "Pode sim! Você não precisa trocar de sistema nem mexer em controle de estoque ou caixa se não quiser. Dá pra usar a Dudit apenas como vitrine e canal de vendas na sua cidade e no Brasil - e se usar Tiny ou Bling, ainda dá pra integrar.",
    },
    {
        question: "A Dudit cobra comissão sobre o que eu vender?",
        answer: "Não. É 0% de comissão da Dudit em qualquer venda. Você começa no plano Começar ou paga apenas uma mensalidade fixa se precisar de mais espaço ou envio nacional. Se ativar pagamento online pelo Mercado Pago, entra só a taxa normal do próprio meio de pagamento.",
    },
    {
        question: "Consigo vender só na minha cidade ou pro Brasil inteiro?",
        answer: "Você escolhe. Dá pra atender só por retirada, fazer entregas na sua cidade, ou ativar envio pelos Correios e transportadoras pro Brasil todo - inclusive os dois ao mesmo tempo.",
    },
    {
        question: "Preciso ter CNPJ ou cartão de crédito para começar?",
        answer: "Não precisa. Autônomos, MEIs e lojas podem criar a vitrine de graça, sem cadastrar cartão e sem contrato de fidelidade.",
    },
    {
        question: "Como os clientes chegam até a minha vitrine?",
        answer: "De dois jeitos: pelo link da sua loja (pra colocar na bio do Instagram e mandar no WhatsApp) e pelas buscas dentro do marketplace da Dudit, onde clientes procuram produtos e serviços perto deles ou com envio nacional.",
    },
];

export const SISTEMA_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Serve tanto para loja física quanto para quem presta serviço?",
        answer: "Sim. Quem tem loja usa caixa no celular, estoque com cores e tamanhos, etiquetas, financeiro e trocas. Quem presta serviço usa agenda online, orçamentos em PDF pelo WhatsApp e ordem de serviço com fotos e garantia. E se você faz os dois, funciona tudo junto.",
    },
    {
        question: "Preciso de computador ou funciona direto no celular?",
        answer: "Funciona no celular, tablet ou computador. Você consegue passar venda no balcão, ler código de barras pela câmera, abrir ordem de serviço ou conferir sua agenda de onde estiver.",
    },
    {
        question: "Sou obrigado a anunciar no marketplace se eu só quiser o sistema?",
        answer: "Não. Você decide o que fica visível na sua vitrine online e o que fica só no controle interno. Mas, quando quiser vender online também, seus produtos e serviços já estarão cadastrados - sem retrabalho.",
    },
    {
        question: "Tem custo pra começar ou contrato de fidelidade?",
        answer: "Você pode começar no plano Começar sem cartão de crédito. Se depois quiser subir para o Crescer ou Escalar, é mensalidade fixa, 0% de comissão e cancelamento quando quiser, sem multa.",
    },
    {
        question: "Perco meus dados se mudar de plano ou cancelar?",
        answer: "Não. Seus clientes, produtos, histórico de vendas, ordens de serviço e agendamentos continuam salvos na sua conta.",
    },
];

export const HOME_FAQ: InstitutionalFaqItem[] = VENDER_FAQ;

export const SOBRE_FAQ: InstitutionalFaqItem[] = [
    {
        question: "A Dudit é um marketplace ou um sistema de gestão?",
        answer: "Os dois - mas você usa só o que fizer sentido pro seu momento. Pode entrar apenas para anunciar seus produtos ou serviços na cidade e no Brasil, ou usar o sistema de gestão pra organizar caixa, estoque, agenda e ordens de serviço.",
    },
    {
        question: "Funciona em qualquer cidade do Brasil?",
        answer: "Sim. Lojas e prestadores de qualquer cidade podem criar sua vitrine, atender clientes da região ou enviar para o país inteiro.",
    },
    {
        question: "Como falo com a equipe da Dudit?",
        answer: "Pela página de contato ou pelo e-mail contato@dudit.com.br. Se quiser resolver algo rápido passo a passo, a Central de Ajuda também está sempre aberta.",
    },
];

export const PLANOS_FAQ: InstitutionalFaqItem[] = [
    {
        question: "A Dudit pega alguma porcentagem das minhas vendas?",
        answer: "Não. 0% de comissão em todos os planos - do Começar ao Escalar. Se você ativar pagamento online pelo Mercado Pago, paga apenas a taxa normal da operadora.",
    },
    {
        question: "Qual a diferença entre receber pedido no WhatsApp e receber direto no sistema?",
        answer: "No plano Começar o cliente escolhe tudo na sua vitrine e envia o pedido montado no seu WhatsApp. A partir do Crescer (ou ativando o Pacote Venda Online no Começar), os pedidos também caem direto no painel da Dudit com pagamento online (Pix, cartão e boleto), acompanhamento de status, entrega local ou frete nacional e baixa automática de estoque.",
    },
    {
        question: "Posso usar só como vitrine ou só como sistema?",
        answer: "Sim! Você usa só o que fizer sentido pro seu negócio. Quem já tem outro sistema não precisa trocar nada: pode entrar no Começar e ativar apenas o Pacote Venda Online (R$ 19,90/mês) para receber online, fazer delivery na cidade e enviar pro Brasil todo — ou integrar Tiny/Bling a partir do Crescer.",
    },
    {
        question: "Em qual plano entra entrega na cidade e envio pro Brasil?",
        answer: "No Começar você combina a entrega pelo WhatsApp — ou ativa o Pacote Venda Online (R$ 19,90/mês) pra liberar Mercado Pago, delivery local na cidade e envio nacional via SuperFrete sem precisar de ERP. No Crescer (R$ 29,90/mês) delivery local e pagamento online já vêm inclusos, e você pode somar só o SuperFrete por R$ 9,90/mês. No Escalar (R$ 49,90/mês) tudo já vem incluso e ilimitado, incluindo cobrança por km adicional e regras por horário.",
    },
    {
        question: "Tem fidelidade ou multa se eu cancelar?",
        answer: "Nenhuma. Você sobe, desce ou cancela de plano quando quiser, direto pelo painel, sem perder seus cadastros.",
    },
];

export const SEGMENTOS_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Posso vender produtos e prestar serviços na mesma conta?",
        answer: "Sim. Você pode cadastrar produtos, serviços ou os dois juntos na mesma vitrine e controlar tudo no mesmo painel.",
    },
    {
        question: "Funciona no celular ou precisa de computador?",
        answer: "Funciona nos dois. Você pode acompanhar pedidos, enviar orçamentos, gerenciar sua agenda e usar o caixa direto pelo celular, tablet ou computador.",
    },
    {
        question: "A Dudit cobra comissão em algum segmento?",
        answer: "Não. Em todos os segmentos a Dudit cobra 0% de comissão sobre vendas e serviços. Se você ativar pagamento online, aplicam-se apenas as taxas do meio de pagamento.",
    },
    {
        question: "Posso começar só com a vitrine e usar a gestão depois?",
        answer: "Sim. Você coloca seus produtos ou serviços no ar primeiro e ativa caixa, estoque, agenda ou ordens de serviço quando precisar.",
    },
];

export const REFERRAL_FAQ: InstitutionalFaqItem[] = [
    {
        question: "Como funciona o programa de afiliados e indicação da Dudit?",
        answer: "Você compartilha seu link exclusivo com lojistas e prestadores de serviço. Quando um novo parceiro cria a conta pelo link e paga uma assinatura elegível, você recebe 20% de comissão sobre a cobrança concluída. A pessoa indicada ganha 15 dias grátis na primeira assinatura paga elegível.",
    },
    {
        question: "Quem pode participar do programa Indique e Ganhe?",
        answer: "Quem tem uma conta Dudit pode acessar o programa e compartilhar seu link. Para receber comissões, é preciso manter a participação regular e cadastrar uma chave Pix válida de sua titularidade.",
    },
    {
        question: "Quando a pessoa indicada recebe os 15 dias grátis?",
        answer: "O benefício é aplicado uma única vez, na primeira assinatura paga elegível da nova conta. A indicação precisa estar registrada antes de o parceiro concluir a primeira compra paga de assinatura na Dudit.",
    },
    {
        question: "Como é calculada a comissão de afiliado da Dudit?",
        answer: "A comissão atual é de 20% sobre cada cobrança de assinatura elegível efetivamente concluída pelo parceiro indicado. Testes grátis, cobranças não concluídas e valores estornados ou cancelados não geram comissão válida.",
    },
    {
        question: "Como e quando a comissão é paga?",
        answer: "Cada comissão passa por um prazo de carência de 15 dias após a confirmação do pagamento do indicado. Quando seu saldo disponível atingir o mínimo de R$ 25,00, o pagamento é enviado via Pix todo dia 10 do mês (ou próximo dia útil). Saldos abaixo de R$ 25,00 acumulam automaticamente para o ciclo seguinte.",
    },
    {
        question: "Posso indicar minha própria loja ou criar outra conta?",
        answer: "Não. Autoindicações, contas duplicadas e cadastros feitos para gerar comissão ou benefício artificial não são elegíveis. A Dudit pode revisar indicações com sinais de fraude ou abuso.",
    },
];

export const INSTITUTIONAL_FAQ: InstitutionalFaqItem[] = VENDER_FAQ;

export function getInstitutionalFaqJsonLd(
    items: InstitutionalFaqItem[] = VENDER_FAQ,
    id?: string
) {
    return {
        "@type": "FAQPage",
        ...(id ? { "@id": id } : {}),
        mainEntity: items.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: {
                "@type": "Answer",
                text: item.answer,
            },
        })),
    };
}
