import type { HelpArticleSummary, HelpCategorySummary } from "@/lib/help-types"

/**
 * Metadados de apresentação por categoria da Central de Ajuda.
 * Mantidos separados de `help-data.ts` para não mexer no conteúdo dos artigos.
 */
export interface HelpCategoryMeta {
    description: string
    emoji: string
    /** Categorias que merecem destaque na home / navegação. */
    highlight?: boolean
}

export const categoryMeta: Record<string, HelpCategoryMeta> = {
    "boas-vindas": {
        description: "O essencial para começar do jeito certo: primeiro acesso, tela inicial e primeiros passos no painel.",
        emoji: "🚀",
        highlight: true,
    },
    "login-registro": {
        description: "Como criar sua conta, entrar na plataforma e se cadastrar como parceiro (loja).",
        emoji: "🔐",
        highlight: true,
    },
    vendas: {
        description: "Pedidos, orçamentos, PDV, caixa, devoluções e entregas - o coração da sua operação.",
        emoji: "🛒",
        highlight: true,
    },
    "produtos-estoque": {
        description: "Cadastro, organização, variações, estoque, fornecedores e etiquetas do seu catálogo.",
        emoji: "📦",
        highlight: true,
    },
    "vitrine-online": {
        description: "Configure sua loja online, personalize a vitrine e entenda como os produtos aparecem.",
        emoji: "🛍️",
    },
    servicos: {
        description: "Cadastro de serviços, agendamentos e ordens de serviço do começo ao fim.",
        emoji: "🛠️",
    },
    clientes: {
        description: "Cadastre, organize e consulte o histórico da sua base de clientes.",
        emoji: "👥",
    },
    financeiro: {
        description: "Contas, lançamentos, caixa, contas a pagar e receber, DRE e relatórios financeiros.",
        emoji: "💰",
        highlight: true,
    },
    marketing: {
        description: "Cupons, campanhas, promoções e vídeos da comunidade para atrair mais clientes.",
        emoji: "📢",
    },
    entregas: {
        description: "Configure entregas, gerencie o portal do entregador e acompanhe cada pedido.",
        emoji: "🚚",
    },
    integracoes: {
        description: "Conecte ERPs, frete, WhatsApp Business e Mercado Pago à sua loja.",
        emoji: "🔌",
    },
    desempenho: {
        description: "Comissões, estatísticas e relatórios de desempenho da sua equipe.",
        emoji: "📊",
    },
    assinaturas: {
        description: "Planos recorrentes e assinaturas de clientes.",
        emoji: "🔁",
    },
    configuracoes: {
        description: "Dados do negócio, recursos, equipe, permissões, filiais e preferências.",
        emoji: "⚙️",
    },
    marketplace: {
        description: "Para quem compra: pedidos, favoritos, avaliações, segurança e assinaturas.",
        emoji: "🏬",
    },
    planos: {
        description: "Entenda os planos da Dudit, seus limites e como mudar de plano.",
        emoji: "💳",
    },
}

export function getCategoryMeta(id: string): HelpCategoryMeta {
    return categoryMeta[id] ?? {
        description: "Tutoriais e guias passo a passo para usar este recurso.",
    }
}

/**
 * Áreas amplas da Central de Ajuda. Separam claramente os domínios da
 * plataforma: o painel de gestão (ERP), o marketplace e o geral/conta.
 * Toda categoria deve pertencer a uma área.
 */
export interface HelpAreaDef {
    id: string
    title: string
    shortTitle: string
    description: string
    emoji: string
    categoryIds: string[]
}

export const helpAreas: HelpAreaDef[] = [
    {
        id: "comece-aqui",
        title: "Comece aqui",
        shortTitle: "Comece aqui",
        description: "Seus primeiros passos: boas-vindas, acesso e cadastro na plataforma.",
        emoji: "🚀",
        categoryIds: ["boas-vindas", "login-registro"],
    },
    {
        id: "operacao",
        title: "Operação da loja",
        shortTitle: "Operação da loja",
        description: "O dia a dia da loja: vendas, catálogo, vitrine, serviços, clientes e entregas.",
        emoji: "🛒",
        categoryIds: [
            "vendas",
            "produtos-estoque",
            "vitrine-online",
            "servicos",
            "clientes",
            "entregas",
        ],
    },
    {
        id: "gestao",
        title: "Gestão e crescimento",
        shortTitle: "Gestão e crescimento",
        description: "Gestão do negócio: financeiro, marketing, desempenho, assinaturas, integrações e configurações.",
        emoji: "📊",
        categoryIds: [
            "financeiro",
            "marketing",
            "desempenho",
            "assinaturas",
            "integracoes",
            "configuracoes",
        ],
    },
    {
        id: "comprando",
        title: "Comprando na Dudit",
        shortTitle: "Comprando na Dudit",
        description: "Para quem compra: pedidos, favoritos, avaliações, segurança e trocas.",
        emoji: "🛍️",
        categoryIds: ["marketplace"],
    },
    {
        id: "conta-planos",
        title: "Conta e Planos",
        shortTitle: "Conta e Planos",
        description: "Sua conta e assinatura: planos, limites e como mudar de plano.",
        emoji: "💳",
        categoryIds: ["planos"],
    },
]

export function getAreaForCategory(categoryId: string): HelpAreaDef | undefined {
    return helpAreas.find(area => area.categoryIds.includes(categoryId))
}

/** Retorna o slug da primeira categoria da área, útil para links de breadcrumb. */
export function getAreaPrimaryCategorySlug(area: HelpAreaDef): string | null {
    if (area.categoryIds.length === 1) return area.categoryIds[0]
    return null
}

/** Categorias reais de uma área, na ordem definida em `helpAreas`. */
export function getAreaCategories(area: HelpAreaDef, categories: HelpCategorySummary[]): HelpCategorySummary[] {
    return area.categoryIds
        .map(id => categories.find(category => category.id === id))
        .filter((category): category is HelpCategorySummary => Boolean(category))
}

/** Categorias que não estão em nenhuma área (fallback de segurança). */
export function getUncoveredCategories(categories: HelpCategorySummary[]): HelpCategorySummary[] {
    const covered = new Set(helpAreas.flatMap(area => area.categoryIds))
    return categories.filter(category => !covered.has(category.id))
}

/**
 * Agrupamentos internos de uma categoria. Ajuda a quebrar categorias grandes
 * (como Vendas e Financeiro) em blocos mais fáceis de escanear, sem mudar URL.
 */
export interface CategorySubGroupDef {
    title: string
    slugs: string[]
}

export const categorySubGroups: Record<string, CategorySubGroupDef[]> = {
    vendas: [
        {
            title: "Pedidos e orçamentos",
            slugs: [
                "visao-geral-vendas",
                "criando-gerenciando-pedidos",
                "historico-cancelamento-pedidos",
                "criando-enviando-orcamentos",
                "acompanhando-convertendo-orcamentos",
            ],
        },
        {
            title: "PDV e caixa",
            slugs: ["abrindo-fechando-caixa", "vendendo-no-pdv", "pdv-funcionalidades-rapidas"],
        },
        {
            title: "Devoluções e trocas",
            slugs: ["solicitando-devolucao-troca", "processando-devolucoes"],
        },
        {
            title: "Entregas e metas",
            slugs: ["gerenciando-entregadores-rotas", "acompanhando-entregas", "metas-vendas"],
        },
        { title: "Dúvidas frequentes", slugs: ["perguntas-frequentes-vendas"] },
    ],
    "produtos-estoque": [
        {
            title: "Primeiros passos",
            slugs: ["visao-geral-produtos-estoque", "como-cadastrar-produto", "como-organizar-catalogo"],
        },
        {
            title: "Variações e estoque",
            slugs: ["como-trabalhar-com-variacoes", "como-controlar-estoque", "movimentacoes-de-estoque"],
        },
        {
            title: "Fornecedores e importação",
            slugs: ["fornecedores", "importacao-xml-nfe"],
        },
        {
            title: "Etiquetas e cadastros",
            slugs: ["como-gerar-etiquetas", "cadastros-auxiliares"],
        },
        { title: "Dúvidas frequentes", slugs: ["perguntas-frequentes-produtos-estoque"] },
    ],
    financeiro: [
        {
            title: "Primeiros passos",
            slugs: [
                "visao-geral-financeiro",
                "primeiros-passos-financeiro",
                "categorias-subcategorias-financeiras",
                "contas-financeiras",
                "contatos-financeiros",
            ],
        },
        {
            title: "Lançamentos",
            slugs: [
                "como-lancar-entrada-saida",
                "como-fazer-transferencia-entre-contas",
                "como-ajustar-saldo-conta",
                "como-registrar-reembolso-estorno",
            ],
        },
        {
            title: "Contas e recorrência",
            slugs: [
                "contas-a-pagar",
                "contas-a-receber",
                "parcelado-transacoes",
                "transacoes-recorrentes",
                "transacoes-automaticas",
            ],
        },
        {
            title: "Caixa e relatórios",
            slugs: [
                "caixa-pdv-abertura-sangria-reforco-fechamento",
                "detalhes-e-historico-transacao",
                "relatorios-financeiros",
                "exportar-transacoes",
                "dre-gerencial",
            ],
        },
        { title: "Dúvidas frequentes", slugs: ["perguntas-frequentes-financeiro"] },
    ],
    marketing: [
        {
            title: "Cupons",
            slugs: [
                "visao-geral-cupons",
                "como-criar-configurar-cupom",
                "regras-limites-validade-escopo-cupons",
                "cupons-automaticos-e-aplicacao-nas-vendas",
                "compartilhamento-e-uso-dos-cupons",
            ],
        },
        {
            title: "Campanhas e promoções",
            slugs: [
                "visao-geral-campanhas-promocoes",
                "como-criar-campanha",
                "tipos-de-promocao",
                "condicoes-prioridade-e-limites-promocoes",
                "combinacao-promocoes-e-cupons",
                "promocoes-na-vitrine-e-pdv",
                "edicao-em-massa-de-promocoes",
            ],
        },
        {
            title: "Vídeos e relatórios",
            slugs: [
                "visao-geral-videos-comunidade",
                "como-cadastrar-video",
                "status-e-moderecao-de-videos",
                "metricas-e-visibilidade-videos",
                "relatorio-marketing",
            ],
        },
    ],
    servicos: [
        {
            title: "Primeiros passos",
            slugs: ["visao-geral-servicos", "cadastro-organizacao-servicos"],
        },
        { title: "Agendamentos", slugs: ["agendamentos", "gerenciando-agendamentos"] },
        { title: "Ordens de serviço", slugs: ["ordens-de-servico", "acompanhando-finalizando-os"] },
        { title: "Dúvidas frequentes", slugs: ["perguntas-frequentes-servicos"] },
    ],
    clientes: [
        {
            title: "Primeiros passos",
            slugs: ["visao-geral-clientes", "como-cadastrar-editar-clientes"],
        },
        {
            title: "Gestão da base",
            slugs: [
                "como-organizar-gerenciar-base-clientes",
                "como-consultar-historico-cliente",
                "importar-exportar-clientes",
                "clientes-em-outros-modulos",
            ],
        },
        { title: "Dúvidas frequentes", slugs: ["perguntas-frequentes-clientes"] },
    ],
    configuracoes: [
        {
            title: "Negócio e equipe",
            slugs: [
                "visao-geral-configuracoes",
                "dados-do-negocio",
                "gerenciar-recursos",
                "equipe-e-permissoes",
                "lojas-e-filiais",
                "minha-assinatura",
            ],
        },
        {
            title: "Vendas e operação",
            slugs: [
                "configuracoes-gerais",
                "formas-de-pagamento",
                "trocas-e-devolucoes-config",
                "logistica-e-entrega",
                "recibos",
                "minha-vitrine",
            ],
        },
    ],
    entregas: [
        {
            title: "Configuração",
            slugs: ["visao-geral-entregas", "configurando-entregas-loja"],
        },
        {
            title: "Operação",
            slugs: [
                "portal-entregadores",
                "acompanhando-entrega-cliente",
                "regras-e-limites-entregas-dudit",
            ],
        },
    ],
    marketplace: [
        {
            title: "Como comprar",
            slugs: [
                "como-comprar-na-dudit",
                "acompanhando-seu-pedido",
                "favoritos-colecoes-avaliacoes",
                "como-comprar-com-seguranca",
            ],
        },
        {
            title: "Depois da compra",
            slugs: [
                "trocas-e-devolucoes-comprador",
                "minhas-assinaturas-comprador",
                "como-agendar-um-servico",
            ],
        },
    ],
}

export interface ResolvedSubGroup<T extends HelpArticleSummary = HelpArticleSummary> {
    title: string | null
    articles: T[]
}

/**
 * Resolve os subgrupos de uma categoria em artigos reais. Artigos que não
 * estão em nenhum grupo caem em "Mais artigos" para nunca sumirem.
 */
export function getCategorySubGroups<T extends HelpArticleSummary>(category: { id: string; articles: T[] }): ResolvedSubGroup<T>[] {
    const defs = categorySubGroups[category.id]
    if (!defs || defs.length === 0) {
        return [{ title: null, articles: category.articles }]
    }

    const bySlug = new Map(category.articles.map(article => [article.slug, article]))
    const used = new Set<string>()

    const groups: ResolvedSubGroup<T>[] = []
    for (const def of defs) {
        const articles = def.slugs
            .map(slug => bySlug.get(slug))
            .filter((article): article is T => Boolean(article))
        articles.forEach(article => used.add(article.slug))
        if (articles.length > 0) groups.push({ title: def.title, articles })
    }

    const rest = category.articles.filter(article => !used.has(article.slug))
    if (rest.length > 0) groups.push({ title: groups.length > 0 ? "Mais artigos" : null, articles: rest })

    return groups
}

/**
 * Trilhas guiadas: sequências lógicas de artigos para um objetivo.
 * Ajudam quem chegou perdido a saber "por onde começar".
 */
export interface HelpTrackStep {
    categoryId: string
    slug: string
    label: string
}

export interface HelpTrack {
    id: string
    title: string
    description: string
    emoji: string
    steps: HelpTrackStep[]
}

export const helpTracks: HelpTrack[] = [
    {
        id: "primeiros-passos",
        title: "Primeiros passos",
        description: "Do primeiro acesso à vitrine no ar.",
        emoji: "🚀",
        steps: [
            { categoryId: "boas-vindas", slug: "acessando-sistema", label: "Acesse o sistema" },
            { categoryId: "login-registro", slug: "cadastro-parceiro", label: "Crie sua loja" },
            { categoryId: "produtos-estoque", slug: "como-cadastrar-produto", label: "Cadastre um produto" },
            { categoryId: "vitrine-online", slug: "visao-geral-vitrine-online", label: "Configure a vitrine" },
        ],
    },
    {
        id: "vender-balcao",
        title: "Vender no balcão",
        description: "Caixa, PDV e pedidos para o dia a dia presencial.",
        emoji: "🛒",
        steps: [
            { categoryId: "vendas", slug: "abrindo-fechando-caixa", label: "Abra o caixa" },
            { categoryId: "vendas", slug: "vendendo-no-pdv", label: "Venda no PDV" },
            { categoryId: "vendas", slug: "pdv-funcionalidades-rapidas", label: "Atalhos do PDV" },
            { categoryId: "vendas", slug: "criando-gerenciando-pedidos", label: "Gerencie pedidos" },
        ],
    },
    {
        id: "vender-online",
        title: "Vender online",
        description: "Vitrine, cupons, pedidos e entregas.",
        emoji: "🛍️",
        steps: [
            { categoryId: "vitrine-online", slug: "visao-geral-vitrine-online", label: "Configure a vitrine" },
            { categoryId: "marketing", slug: "como-criar-configurar-cupom", label: "Crie um cupom" },
            { categoryId: "vendas", slug: "criando-gerenciando-pedidos", label: "Acompanhe pedidos" },
            { categoryId: "entregas", slug: "configurando-entregas-loja", label: "Configure entregas" },
        ],
    },
    {
        id: "financeiro",
        title: "Organizar o financeiro",
        description: "Contas, lançamentos e relatórios do negócio.",
        emoji: "💰",
        steps: [
            { categoryId: "financeiro", slug: "primeiros-passos-financeiro", label: "Comece no Financeiro" },
            { categoryId: "financeiro", slug: "como-lancar-entrada-saida", label: "Lance entradas e saídas" },
            { categoryId: "financeiro", slug: "contas-a-pagar", label: "Contas a pagar" },
            { categoryId: "desempenho", slug: "relatorios", label: "Veja relatórios" },
        ],
    },
    {
        id: "servicos",
        title: "Atender com serviços",
        description: "Do cadastro ao agendamento e ordem de serviço.",
        emoji: "🛠️",
        steps: [
            { categoryId: "servicos", slug: "visao-geral-servicos", label: "Visão geral" },
            { categoryId: "servicos", slug: "cadastro-organizacao-servicos", label: "Cadastre serviços" },
            { categoryId: "servicos", slug: "agendamentos", label: "Crie agendamentos" },
            { categoryId: "servicos", slug: "ordens-de-servico", label: "Ordens de serviço" },
        ],
    },
    {
        id: "comprando",
        title: "Primeira compra",
        description: "Do primeiro pedido ao pós-compra com segurança.",
        emoji: "🛍️",
        steps: [
            { categoryId: "marketplace", slug: "como-comprar-na-dudit", label: "Como comprar" },
            { categoryId: "marketplace", slug: "acompanhando-seu-pedido", label: "Acompanhe seu pedido" },
            { categoryId: "marketplace", slug: "como-comprar-com-seguranca", label: "Compre com segurança" },
            { categoryId: "marketplace", slug: "trocas-e-devolucoes-comprador", label: "Trocas e devoluções" },
        ],
    },
]
