/** Human-readable labels for `plans.features_json` keys (shared by settings + upgrade modal). */
export const FEATURE_LABELS: Record<string, string> = {
  public_storefront: "Vitrine online para seus clientes",
  customer_management: "Clientes organizados em um só lugar",
  product_management: "Cadastro rápido de produtos",
  service_management: "Cadastro rápido de serviços",
  category_management: "Categorias de produtos e serviços",
  basic_inventory: "Controle de estoque sem planilhas",
  appointments: "Agenda com agendamentos online",
  quotes: "Orçamentos simples e profissionais",
  pdv_basic: "PDV para vendas presenciais",
  whatsapp_orders: "Pedidos via WhatsApp",
  whatsapp_bookings: "Agendamentos via WhatsApp",
  mercado_pago_checkout: "Pagamentos online com Mercado Pago",
  system_orders: "Receba pedidos direto pelo sistema",
  system_bookings: "Agendamentos pelo sistema",
  product_variants: "Variações de produtos (cor, tamanho e mais)",
  product_complements: "Complementos e adicionais",
  promotions_and_coupons: "Cupons para vender mais",
  local_shipping_config: "Configuração simples de entregas",
  supplier_management: "Gestão organizada de fornecedores",
  financial_categories: "Categorias financeiras",
  xml_import: "Importação XML (NF-e)",
  basic_financial: "Controle financeiro com visão do lucro",
  basic_reports: "Relatórios do negócio",
  national_shipping: "Entrega nacional (Superfrete)",
  full_shipping_management: "Controle de expedição e entregas",
  advanced_financial: "Financeiro completo com fluxo de caixa e DRE",
  cash_flow: "Fluxo de caixa",
  dre_report: "DRE gerencial",
  service_orders: "Ordens de serviço em um só lugar",
  returns_and_exchanges: "Gestão de trocas e devoluções",
  subscriptions_recurring: "Assinaturas recorrentes",
  multistore: "Multilojas",
  invoice_integration: "Importação de XML (NF-e)",
  promotions_campaigns: "Campanhas promocionais",
  goals_management: "Metas e desempenho da equipe",
  reminders: "Lembretes e envios automáticos via WhatsApp",
}

export const TIER_SLUGS_ORDERED = ["free", "crescer", "escalar"] as const

export function buildFeaturesDisplay(features: string[], tierSlug: string, allPlans: { slug: string; name: string; features_json?: string[] }[]): string[] {
  const tierIndex = TIER_SLUGS_ORDERED.indexOf(tierSlug as (typeof TIER_SLUGS_ORDERED)[number])

  if (tierIndex <= 0) {
    return features.map((f) => FEATURE_LABELS[f] || f).slice(0, 10)
  }

  const prevTier = allPlans.find((p) => p.slug === TIER_SLUGS_ORDERED[tierIndex - 1])
  const prevFeatures = new Set<string>(prevTier?.features_json || [])
  const newFeatures = features.filter((f) => !prevFeatures.has(f))

  const prevName = prevTier?.name || "anterior"
  return [`Tudo do ${prevName} +`, ...newFeatures.map((f) => FEATURE_LABELS[f] || f)]
}

export const HARDCODED_PLANS: Record<string, { name: string; objective: string; features: string[]; limits: string[] }> = {
  free: {
    name: "Começar",
    objective: "Pra colocar sua vitrine no ar, organizar suas vendas e começar a vender.",
    features: [
      "Vitrine no marketplace com 0% de comissão",
      "Pedidos e agendamentos pelo WhatsApp",
      "Link para compartilhar sua loja na bio",
      "PDV para vendas presenciais",
      "Registro fácil de pedidos e vendas",
      "Agenda online para organizar seus horários",
      "Orçamentos em PDF, simples e profissionais",
      "Cadastro de produtos, serviços e clientes",
    ],
    limits: [
      "Até 15 itens no catálogo (5 fotos por item)",
      "Até 25 pedidos por mês",
      "Até 30 agendamentos por mês",
      "1 usuário",
    ],
  },
  crescer: {
    name: "Crescer",
    objective: "Pra quem vende todo dia e quer organizar melhor a rotina do negócio.",
    features: [
      "Tudo do plano Começar +",
      "Receba pedidos diretamente pelo sistema",
      "Pagamentos online com Mercado Pago",
      "Entregas locais, cupons e variações de produtos",
      "Complementos e adicionais para seus produtos",
      "Integração com Tiny e Bling para quem já usa ERP",
      "Controle financeiro com visão do lucro",
      "Gestão de trocas, devoluções e ordens de serviço",
      "Relatórios para acompanhar seu negócio",
      "Gestão de fornecedores",
      "Importação de notas fiscais (XML/NF-e)",
    ],
    limits: [
      "Até 200 itens no catálogo (8 fotos por item)",
      "Até 150 pedidos por mês",
      "Até 150 agendamentos por mês",
      "Até 20 importações XML por mês",
      "Até 3 usuários",
    ],
  },
  escalar: {
    name: "Escalar",
    objective: "Pra vender pro Brasil inteiro e gerenciar seu negócio sem limites.",
    features: [
      "Tudo do plano Crescer +",
      "Financeiro completo com fluxo de caixa e DRE",
      "Frete nacional automático com Correios e transportadoras",
      "Campanhas promocionais para vender mais",
      "Metas e acompanhamento do desempenho da equipe",
      "Lembretes e mensagens automáticas via WhatsApp",
      "Importação de notas fiscais (XML/NF-e)",
      "Planos e assinaturas recorrentes",
      "Todos os aplicativos de vendas e logística inclusos",
    ],
    limits: [
      "Itens e pedidos ilimitados",
      "Ordens de serviço e agendamentos ilimitados",
      "Importações XML ilimitadas",
      "Planos e assinaturas recorrentes ilimitados",
      "Até 15 imagens por item",
      "Até 10 usuários",
    ],
  },
}

export function getHardcodedPlan(slug: string) {
  return HARDCODED_PLANS[slug] || HARDCODED_PLANS.free
}
