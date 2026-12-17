import type { SystemResourceId } from "@/lib/system-resources"

/**
 * Mapeamento entre os objetivos (checkboxes) do passo 1 do "Guia de
 * Configuração" e os recursos de sistema (`business_info.activeResources`).
 *
 * Cada opção do guia precisa ter efeito real ao salvar: marcar ativa os
 * recursos mapeados e desmarcar desativa os mesmos recursos.
 */
export const ERP_ONBOARDING_GOAL_RESOURCES: Record<string, SystemResourceId[]> = {
  pos: ["pos"],
  stock_control: ["stockMovements"],
  financial_control: ["financial"],
  appointments_team: ["appointments", "team"],
  performance_reports: ["reports", "productivity", "goals"],
}

export const QUICK_ONBOARDING_GOAL_RESOURCES: Record<string, SystemResourceId[]> = {
  dudit_orders: ["orders"],
  coupons_promotions: ["coupons", "campaigns"],
  customers_management: ["customers"],
  appointments: ["appointments"],
}

export function getOnboardingGoalResourceMap(mode?: string): Record<string, SystemResourceId[]> {
  const normalizedMode = String(mode || "erp").toLowerCase().trim()
  if (normalizedMode === "quick" || normalizedMode === "showcase") {
    return QUICK_ONBOARDING_GOAL_RESOURCES
  }
  if (normalizedMode === "desapego") {
    return {}
  }
  return ERP_ONBOARDING_GOAL_RESOURCES
}

/**
 * Aplica a seleção de objetivos do guia sobre a lista atual de recursos.
 *
 * - Recursos não mapeados por nenhum objetivo disponível são preservados.
 * - Se `availableGoals` for informado, objetivos que não aparecem no guia
 *   daquele modo (ex.: `stock_control` quando a loja não vende produtos)
 *   não são tocados.
 * - No modo Desapego o conjunto é redefinido para `showcase` + os tipos
 *   escolhidos (`products`/`services`), mantendo o comportamento anterior.
 */
export function applyOnboardingGoalResources(params: {
  mode?: string
  currentResources: SystemResourceId[]
  goals: string[]
  availableGoals?: string[]
}): SystemResourceId[] {
  const normalizedMode = String(params.mode || "erp").toLowerCase().trim()
  const goalSet = new Set(params.goals.filter((goal): goal is string => typeof goal === "string"))
  const availableGoalSet = Array.isArray(params.availableGoals)
    ? new Set(params.availableGoals.filter((goal): goal is string => typeof goal === "string"))
    : null

  if (normalizedMode === "desapego") {
    const desired = new Set<SystemResourceId>(["showcase"])
    if (goalSet.has("products") || goalSet.has("product")) desired.add("products")
    if (goalSet.has("services") || goalSet.has("service")) desired.add("services")
    return Array.from(desired)
  }

  const map = getOnboardingGoalResourceMap(normalizedMode)
  const desired = new Set<SystemResourceId>(params.currentResources)

  for (const [goalId, resources] of Object.entries(map)) {
    if (availableGoalSet && !availableGoalSet.has(goalId)) continue
    const isSelected = goalSet.has(goalId)
    for (const resourceId of resources) {
      if (isSelected) desired.add(resourceId)
      else desired.delete(resourceId)
    }
  }

  return Array.from(desired)
}

/**
 * Deriva quais checkboxes devem iniciar marcadas a partir dos recursos
 * atualmente ativos do parceiro (usado ao reabrir o guia).
 */
export function isOnboardingGoalActiveFromResources(params: {
  mode?: string
  goalId: string
  activeResources: string[]
}): boolean {
  const normalizedMode = String(params.mode || "erp").toLowerCase().trim()
  const active = new Set(params.activeResources)

  if (normalizedMode === "desapego") {
    if (params.goalId === "products" || params.goalId === "product") return active.has("products")
    if (params.goalId === "services" || params.goalId === "service") return active.has("services")
    return true
  }

  const map = getOnboardingGoalResourceMap(normalizedMode)
  const mapped = map[params.goalId]
  if (!mapped || mapped.length === 0) return true
  return mapped.some((resourceId) => active.has(resourceId))
}
