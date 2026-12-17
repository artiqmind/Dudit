import { hasMinimumPlan } from "@/lib/subscription/plan-tier"

export type DuditOrderFlowBlockReason =
  | "plan_or_addon_required"
  | "mercadopago_required"

export interface DuditOrderFlowEligibility {
  eligible: boolean
  hasPaidPlanOrAddon: boolean
  hasMercadoPagoConnected: boolean
  missingReasons: DuditOrderFlowBlockReason[]
}

/**
 * Regra única de elegibilidade para usar o fluxo de pedidos pela Dudit (`order_flow = "dudit"`).
 *
 * Para evitar golpes e garantir rastreabilidade financeira das transações online,
 * a loja precisa atender simultaneamente aos dois requisitos:
 * 1. Ter um plano pago (`crescer` ou `escalar`) OU o add-on `national_selling_pack` (Pacote Venda Online).
 * 2. Ter uma conta do Mercado Pago conectada (`partner_integrations` com `status = "connected"`).
 */
export function evaluateDuditOrderFlowEligibility(params: {
  planSlug?: string | null
  hasSellingPackAddon?: boolean
  mpConnected?: boolean
}): DuditOrderFlowEligibility {
  const normalizedPlan = String(params.planSlug || "free").toLowerCase().trim()
  const hasPaidPlanOrAddon =
    hasMinimumPlan(normalizedPlan, "crescer") || Boolean(params.hasSellingPackAddon)
  const hasMercadoPagoConnected = Boolean(params.mpConnected)

  const missingReasons: DuditOrderFlowBlockReason[] = []
  if (!hasPaidPlanOrAddon) {
    missingReasons.push("plan_or_addon_required")
  }
  if (!hasMercadoPagoConnected) {
    missingReasons.push("mercadopago_required")
  }

  return {
    eligible: hasPaidPlanOrAddon && hasMercadoPagoConnected,
    hasPaidPlanOrAddon,
    hasMercadoPagoConnected,
    missingReasons,
  }
}

export function formatDuditOrderFlowBlockError(
  eligibility: DuditOrderFlowEligibility,
): string {
  if (!eligibility.hasPaidPlanOrAddon && !eligibility.hasMercadoPagoConnected) {
    return "Para usar o fluxo de pedidos pela Dudit, é necessário ter um plano pago (Crescer ou Escalar) ou o add-on Pacote Venda Online e conectar sua conta do Mercado Pago."
  }
  if (!eligibility.hasPaidPlanOrAddon) {
    return "Para usar o fluxo de pedidos pela Dudit, é necessário ter um plano pago (Crescer ou Escalar) ou ativar o add-on Pacote Venda Online."
  }
  if (!eligibility.hasMercadoPagoConnected) {
    return "Para usar o fluxo de pedidos pela Dudit, é necessário conectar sua conta do Mercado Pago em Configurações > Integrações."
  }
  return ""
}
