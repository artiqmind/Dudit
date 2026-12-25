import type { BusinessMode, PartnerTourState } from "@/lib/business-info"

export type CanonicalTourMode = "desapego" | "quick" | "erp"

export type TourStepIconKey =
  | "menu"
  | "inicio"
  | "dashboard"
  | "vendas"
  | "desempenho"
  | "produtos"
  | "servicos"
  | "clientes"
  | "financeiro"
  | "marketing"
  | "assinaturas"
  | "configuracoes"
  | "store"

export interface ERPTourStep {
  /** ID estável gravado em `seenStepIds` */
  id: string
  /** ID do elemento alvo em `data-tour="<targetId>"` */
  targetId: string
  /** Título curto exibido no card */
  title: string
  /** Explicação rápida (1–2 frases) */
  description: string
  /** Pílulas opcionais com sub-áreas principais */
  highlights?: string[]
  /** Ícone exibido no cabeçalho do card e no preview mobile */
  icon: TourStepIconKey
  /** Posição preferencial do popover no desktop */
  placement?: "right" | "bottom" | "center"
  /** Se verdadeiro, este passo só aparece no mobile */
  mobileOnly?: boolean
  /** Se verdadeiro, este passo só aparece no desktop */
  desktopOnly?: boolean
  /** Marca visual de "Novo neste modo" */
  isNewFeature?: boolean
}

export interface TourPlan {
  /** Passos filtrados para exibir agora */
  steps: ERPTourStep[]
  /** Se é um tour diferencial após troca de modo (vs tour inicial ou replay) */
  isModeUpgradeTour: boolean
  /** Selo curto de contexto exibido no topo do card */
  badgeLabel: string
  /** Modo canônico atual */
  mode: CanonicalTourMode
}

/**
 * Mapeamento dos rótulos da `ERPSidebar` para o atributo `data-tour`.
 */
export const TOUR_ID_BY_NAV_LABEL: Record<string, string> = {
  "Início": "nav-inicio",
  "Dashboard": "nav-dashboard",
  "Vendas": "nav-vendas",
  "Desempenho": "nav-desempenho",
  "Produtos": "nav-produtos",
  "Serviços": "nav-servicos",
  "Clientes": "nav-clientes",
  "Financeiro": "nav-financeiro",
  "Marketing": "nav-marketing",
  "Assinaturas": "nav-assinaturas",
  "Configurações": "nav-configuracoes",
}

export function toCanonicalTourMode(mode?: BusinessMode | string | null): CanonicalTourMode {
  const normalized = String(mode || "erp").toLowerCase().trim()
  if (normalized === "desapego") return "desapego"
  if (normalized === "quick" || normalized === "showcase") return "quick"
  return "erp"
}

export function getTourModeLabel(mode: CanonicalTourMode): string {
  switch (mode) {
    case "desapego":
      return "Anúncio Rápido"
    case "quick":
      return "Vitrine Online"
    case "erp":
      return "Gestão Completa"
  }
}

/**
 * Monta o catálogo de passos possíveis para o modo atual, adaptando descrições
 * e destaques para refletir exatamente o que existe em cada modo.
 */
export function buildCatalogStepsForMode(mode: CanonicalTourMode): ERPTourStep[] {
  const isDesapego = mode === "desapego"
  const isQuick = mode === "quick"
  const isErp = mode === "erp"

  return [
    {
      id: "mobile-menu",
      targetId: "mobile-menu-trigger",
      title: "Menu do seu painel",
      description:
        "Toque aqui sempre que quiser navegar entre todas as áreas do seu negócio.",
      icon: "menu",
      placement: "bottom",
      mobileOnly: true,
    },
    {
      id: "nav-inicio",
      targetId: "nav-inicio",
      title: "Início",
      description: isDesapego
        ? "Sua central rápida: acompanhe seus anúncios ativos, atalhos e evolua de modo quando quiser."
        : isQuick
          ? "Resumo da sua vitrine com atalhos rápidos, pedidos recentes e link da loja."
          : "Seu ponto de partida diário com atalhos rápidos, guia de configuração e resumo da operação.",
      highlights: isDesapego
        ? ["Atalhos rápidos", "Evoluir modo"]
        : isQuick
          ? ["Link da vitrine", "Pedidos recentes"]
          : ["Atalhos do dia", "Resumo rápido"],
      icon: "inicio",
      placement: "right",
    },
    {
      id: "nav-dashboard",
      targetId: "nav-dashboard",
      title: "Dashboard",
      description:
        "Visão completa em tempo real de faturamento, vendas, ticket médio e indicadores do período.",
      highlights: ["Faturamento", "Gráficos", "Indicadores"],
      icon: "dashboard",
      placement: "right",
    },
    {
      id: "nav-vendas",
      targetId: "nav-vendas",
      title: "Vendas",
      description: isErp
        ? "Gerencie pedidos, orçamentos, frente de caixa (PDV), devoluções e entregas em um só lugar."
        : "Acompanhe os pedidos da sua vitrine, envie orçamentos e organize entregas e devoluções.",
      highlights: isErp
        ? ["Pedidos", "PDV", "Orçamentos", "Entregas"]
        : ["Pedidos", "Orçamentos", "Entregas"],
      icon: "vendas",
      placement: "right",
    },
    {
      id: "nav-desempenho",
      targetId: "nav-desempenho",
      title: "Desempenho",
      description: isErp
        ? "Acompanhe produtividade, metas da equipe, comissões, estatísticas e relatórios detalhados."
        : "Veja estatísticas de acesso, conversão e desempenho das suas vendas na vitrine.",
      highlights: isErp
        ? ["Metas", "Comissões", "Relatórios"]
        : ["Estatísticas"],
      icon: "desempenho",
      placement: "right",
    },
    {
      id: "nav-produtos",
      targetId: "nav-produtos",
      title: "Produtos",
      description: isDesapego
        ? "Cadastre e gerencie os itens que você quer anunciar com fotos, preço e descrição."
        : isQuick
          ? "Organize seu catálogo de produtos com fotos, variações, preços e categorias."
          : "Controle seu catálogo, movimentações de estoque, importação de XML (NF-e) e fornecedores.",
      highlights: isDesapego
        ? ["Meus anúncios"]
        : isQuick
          ? ["Catálogo", "Cadastros"]
          : ["Catálogo", "Estoque", "XML NF-e", "Fornecedores"],
      icon: "produtos",
      placement: "right",
    },
    {
      id: "nav-servicos",
      targetId: "nav-servicos",
      title: "Serviços",
      description: isDesapego
        ? "Publique os serviços que você oferece com valor e detalhes para os clientes."
        : isErp
          ? "Gerencie seu catálogo de serviços, agenda de atendimentos e ordens de serviço."
          : "Configure seus serviços e acompanhe agendamentos feitos pelos clientes.",
      highlights: isDesapego
        ? ["Meus serviços"]
        : isErp
          ? ["Catálogo", "Agendamentos", "Ordens de Serviço"]
          : ["Catálogo", "Agendamentos"],
      icon: "servicos",
      placement: "right",
    },
    {
      id: "nav-clientes",
      targetId: "nav-clientes",
      title: "Clientes",
      description:
        "Sua base de clientes organizada com contatos, endereços e histórico completo de compras.",
      highlights: ["Cadastro", "Histórico"],
      icon: "clientes",
      placement: "right",
    },
    {
      id: "nav-financeiro",
      targetId: "nav-financeiro",
      title: "Financeiro",
      description:
        "Controle entradas, saídas, contas a pagar e receber, fluxo de caixa e DRE gerencial.",
      highlights: ["Movimentações", "Contas a Pagar/Receber", "DRE"],
      icon: "financeiro",
      placement: "right",
    },
    {
      id: "nav-marketing",
      targetId: "nav-marketing",
      title: "Marketing",
      description:
        "Crie cupons de desconto, campanhas promocionais e vídeos da comunidade para vender mais.",
      highlights: ["Cupons", "Campanhas", "Vídeos"],
      icon: "marketing",
      placement: "right",
    },
    {
      id: "nav-assinaturas",
      targetId: "nav-assinaturas",
      title: "Assinaturas",
      description:
        "Monte planos recorrentes e acompanhe as assinaturas ativas dos seus clientes.",
      highlights: ["Planos Recorrentes", "Assinantes"],
      icon: "assinaturas",
      placement: "right",
    },
    {
      id: "nav-configuracoes",
      targetId: "nav-configuracoes",
      title: "Configurações",
      description: isDesapego
        ? "Ajuste seus dados, formas de contato e mude de modo quando quiser evoluir."
        : "Personalize sua vitrine, pagamentos, entregas, equipe, plano e modo de negócio.",
      highlights: isDesapego
        ? ["Dados", "Modo de negócio"]
        : ["Vitrine", "Pagamentos", "Equipe", "Plano"],
      icon: "configuracoes",
      placement: "right",
    },
    {
      id: "header-store",
      targetId: "header-store",
      title: "Sua loja e filiais",
      description:
        "Alterne rapidamente entre sua matriz e filiais por aqui sempre que precisar.",
      icon: "store",
      placement: "bottom",
      desktopOnly: true,
    },
  ]
}

/**
 * Passos diferenciais extras quando o parceiro evolui para o modo Gestão (`erp`)
 * e já havia visto `nav-vendas` ou `nav-produtos` no modo anterior (Desapego/Vitrine),
 * destacando os novos sub-recursos liberados naqueles mesmos menus.
 */
function buildErpUpgradeDeltaSteps(
  availableTargetIds: Set<string>,
  seenSet: Set<string>,
): ERPTourStep[] {
  const extras: ERPTourStep[] = []

  if (
    availableTargetIds.has("nav-vendas") &&
    seenSet.has("nav-vendas") &&
    !seenSet.has("nav-vendas-erp-upgrade")
  ) {
    extras.push({
      id: "nav-vendas-erp-upgrade",
      targetId: "nav-vendas",
      title: "Novidades em Vendas",
      description:
        "No modo Gestão, Vendas ganhou Frente de Caixa (PDV) para vendas presenciais rápidas com controle de caixa.",
      highlights: ["PDV (Frente de Caixa)", "Controle de Caixa"],
      icon: "vendas",
      placement: "right",
      isNewFeature: true,
    })
  }

  if (
    availableTargetIds.has("nav-produtos") &&
    seenSet.has("nav-produtos") &&
    !seenSet.has("nav-produtos-erp-upgrade")
  ) {
    extras.push({
      id: "nav-produtos-erp-upgrade",
      targetId: "nav-produtos",
      title: "Novidades em Produtos",
      description:
        "Agora você também conta com movimentação de estoque, importação de XML (NF-e) e cadastro de fornecedores.",
      highlights: ["Estoque", "Importar XML", "Fornecedores"],
      icon: "produtos",
      placement: "right",
      isNewFeature: true,
    })
  }

  return extras
}

export interface ComputeTourPlanInput {
  mode: BusinessMode | string | null | undefined
  /** IDs de `data-tour` atualmente disponíveis na tela/sidebar para este parceiro */
  availableTargetIds: Iterable<string>
  /** Estado já persistido do parceiro */
  tourState: PartnerTourState
  /** Viewport atual é mobile (< 768px) */
  isMobile: boolean
  /** Se true, ignora histórico e monta o tour completo do modo atual (replay manual) */
  forceFull?: boolean
}

/**
 * Decide quais passos mostrar agora:
 * - Replay manual (`forceFull`): todos os passos disponíveis do modo atual.
 * - Primeira vez (nenhum modo concluído ainda): tour inicial completo do modo atual.
 * - Mudou de modo (`completedModes` não contém o modo atual): apenas passos que
 *   estão disponíveis agora e ainda NÃO estão em `seenStepIds` (+ destaques de
 *   novidades quando evolui para Gestão).
 * - Modo já concluído: lista vazia (não incomoda o usuário).
 */
export function computeTourPlan(input: ComputeTourPlanInput): TourPlan {
  const canonicalMode = toCanonicalTourMode(input.mode)
  const availableSet = new Set(input.availableTargetIds)
  const seenSet = new Set(input.tourState.seenStepIds || [])
  const completedCanonicalModes = new Set(
    (input.tourState.completedModes || []).map((m) => toCanonicalTourMode(m)),
  )

  const filterForViewportAndAvailability = (step: ERPTourStep): boolean => {
    if (input.isMobile && step.desktopOnly) return false
    if (!input.isMobile && step.mobileOnly) return false
    return availableSet.has(step.targetId)
  }

  const catalog = buildCatalogStepsForMode(canonicalMode).filter(filterForViewportAndAvailability)

  if (input.forceFull) {
    return {
      steps: catalog,
      isModeUpgradeTour: false,
      badgeLabel: `Tour · ${getTourModeLabel(canonicalMode)}`,
      mode: canonicalMode,
    }
  }

  // Já concluiu/pulou este modo
  if (completedCanonicalModes.has(canonicalMode)) {
    return {
      steps: [],
      isModeUpgradeTour: false,
      badgeLabel: getTourModeLabel(canonicalMode),
      mode: canonicalMode,
    }
  }

  const hasPreviousCompletedMode = completedCanonicalModes.size > 0

  // Primeira vez no painel (acabou de criar)
  if (!hasPreviousCompletedMode) {
    const unseenSteps = catalog.filter((step) => !seenSet.has(step.id))
    return {
      steps: unseenSteps,
      isModeUpgradeTour: false,
      badgeLabel: `Tour inicial · ${getTourModeLabel(canonicalMode)}`,
      mode: canonicalMode,
    }
  }

  // Mudou de modo! Mostra apenas o que é novo (não visto no modo anterior)
  const newModuleSteps = catalog
    .filter((step) => step.id !== "mobile-menu" && !seenSet.has(step.id))
    .map((step) => ({ ...step, isNewFeature: true }))

  const deltaSteps =
    canonicalMode === "erp"
      ? buildErpUpgradeDeltaSteps(availableSet, seenSet).filter(filterForViewportAndAvailability)
      : []

  const combined = [...newModuleSteps, ...deltaSteps]

  return {
    steps: combined,
    isModeUpgradeTour: true,
    badgeLabel: `Novidades · ${getTourModeLabel(canonicalMode)}`,
    mode: canonicalMode,
  }
}

/**
 * Faz o merge determinístico entre o estado salvo no servidor (`business_info`)
 * e o estado salvo localmente (`localStorage`).
 */
export function mergeTourStates(
  a?: PartnerTourState | null,
  b?: PartnerTourState | null,
): PartnerTourState {
  const seenStepIds = Array.from(
    new Set([...(a?.seenStepIds || []), ...(b?.seenStepIds || [])]),
  )
  const completedModes = Array.from(
    new Set([...(a?.completedModes || []), ...(b?.completedModes || [])]),
  )
  const updatedAt =
    a?.updatedAt && b?.updatedAt
      ? a.updatedAt > b.updatedAt
        ? a.updatedAt
        : b.updatedAt
      : a?.updatedAt || b?.updatedAt

  return {
    seenStepIds,
    completedModes,
    ...(updatedAt ? { updatedAt } : {}),
  }
}

export function getTourStorageKey(partnerId: string): string {
  return `dudit_erp_tour_v1_${partnerId}`
}
