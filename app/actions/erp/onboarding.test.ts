import { describe, it, expect, vi, beforeEach } from "vitest"

type UpdateCall = { table: string; payload: any; filters: Array<[string, any]> }

const state: {
  partnerBusinessInfo: any
  storeBusinessInfo: any
  paymentMethods: any[]
  updates: UpdateCall[]
} = {
  partnerBusinessInfo: {},
  storeBusinessInfo: {},
  paymentMethods: [],
  updates: [],
}

function makeAdmin() {
  return {
    from(table: string) {
      let op: "select" | "update" | "insert" = "select"
      let payload: any = null
      const filters: Array<[string, any]> = []

      const chain: any = {
        select: vi.fn(() => {
          op = "select"
          return chain
        }),
        update: vi.fn((p: any) => {
          op = "update"
          payload = p
          return chain
        }),
        insert: vi.fn((p: any) => {
          op = "insert"
          payload = p
          return chain
        }),
        eq: vi.fn((column: string, value: any) => {
          filters.push([column, value])
          return chain
        }),
        order: vi.fn(() => chain),
        limit: vi.fn(() => chain),
        single: vi.fn(() => {
          if (table === "partners") {
            return Promise.resolve({
              data: { id: "partner-1", business_info: state.partnerBusinessInfo },
              error: null,
            })
          }
          return Promise.resolve({ data: null, error: null })
        }),
        maybeSingle: vi.fn(() => {
          if (table === "stores") {
            return Promise.resolve({
              data: { id: "store-1", name: "Loja", business_info: state.storeBusinessInfo },
              error: null,
            })
          }
          return Promise.resolve({ data: null, error: null })
        }),
        then: (
          resolve: (value: any) => unknown,
          reject?: (reason: any) => unknown,
        ) => {
          try {
            if (op === "update" || op === "insert") {
              state.updates.push({ table, payload, filters: [...filters] })
              return Promise.resolve(resolve({ error: null }))
            }
            if (table === "payment_methods") {
              return Promise.resolve(resolve({ data: state.paymentMethods, error: null }))
            }
            return Promise.resolve(resolve({ data: null, error: null }))
          } catch (err) {
            return reject ? Promise.resolve(reject(err)) : Promise.reject(err)
          }
        },
      }

      return chain
    },
  }
}

vi.mock("@/lib/supabase/admin", () => ({
  getAdminClient: () => makeAdmin(),
}))

vi.mock("@/lib/auth/authorization", () => ({
  requireUser: vi.fn().mockResolvedValue({ id: "user-1" }),
  requirePermission: vi.fn().mockResolvedValue({ partnerId: "partner-1" }),
  requirePartnerAccessWithPermission: vi.fn().mockResolvedValue({ partnerId: "partner-1" }),
}))

vi.mock("next/cache", () => ({
  updateTag: vi.fn(),
}))

vi.mock("@/lib/utils/revalidation", () => ({
  safeRevalidateTag: vi.fn(),
  safeRevalidatePath: vi.fn(),
}))

vi.mock("@/lib/moderation/product-moderation", () => ({
  moderateProductContent: vi.fn().mockResolvedValue({ valid: true }),
}))

vi.mock("@/lib/utils/code-generators", () => ({
  generateSKUBase: vi.fn(() => "SKU"),
  generateSKUWithSuffix: vi.fn(() => "SKU-1"),
}))

vi.mock("@/lib/input-validator", () => ({
  sanitizeInput: vi.fn((v: string) => v),
}))

vi.mock("@/lib/security/rich-text-sanitizer", () => ({
  sanitizeRichText: vi.fn((v: string) => v),
}))

import { completeERPOnboardingWizardAction } from "@/app/actions/erp/onboarding"

const FULL_ERP_RESOURCES = [
  "orders",
  "quotes",
  "goals",
  "pos",
  "returns",
  "products",
  "stockMovements",
  "productCadastros",
  "services",
  "appointments",
  "serviceOrders",
  "serviceCadastros",
  "deliveries",
  "financial",
  "customers",
  "team",
  "reports",
  "coupons",
  "campaigns",
  "productivity",
  "communityVideos",
  "showcase",
]

const FULL_QUICK_RESOURCES = [
  "orders",
  "quotes",
  "returns",
  "products",
  "productCadastros",
  "services",
  "appointments",
  "serviceCadastros",
  "deliveries",
  "showcase",
  "customers",
  "coupons",
  "campaigns",
  "communityVideos",
]

const ERP_AVAILABLE_GOALS = [
  "pos",
  "stock_control",
  "financial_control",
  "appointments_team",
  "performance_reports",
]

const QUICK_AVAILABLE_GOALS = [
  "dudit_orders",
  "payment_methods",
  "coupons_promotions",
  "customers_management",
  "appointments",
]

function lastPartnerUpdate() {
  return state.updates.filter((u) => u.table === "partners").at(-1)!
}

function lastStoreUpdate() {
  return state.updates.filter((u) => u.table === "stores").at(-1)!
}

describe("completeERPOnboardingWizardAction - objetivos do guia têm efeito real", () => {
  beforeEach(() => {
    state.updates = []
    state.partnerBusinessInfo = {
      mode: "erp",
      activeResources: [...FULL_ERP_RESOURCES],
      resourcesVersion: 9,
    }
    state.storeBusinessInfo = { onboardingCompleted: false }
    state.paymentMethods = [
      { id: "pm-1", is_active: true, type: "cash", payment_type: "dinheiro", is_default: true },
    ]
  })

  it("persiste o horário comercial padrão na loja quando não configurado", async () => {
    const result = await completeERPOnboardingWizardAction({
      partnerId: "partner-1",
      goals: ["pos", "stock_control", "financial_control", "appointments_team", "performance_reports"],
      availableGoals: ERP_AVAILABLE_GOALS,
    })

    expect(result.success).toBe(true)
    expect(lastStoreUpdate().payload.opening_hours).toEqual({
      monday: { enabled: true, from: "09:00", to: "18:00" },
      tuesday: { enabled: true, from: "09:00", to: "18:00" },
      wednesday: { enabled: true, from: "09:00", to: "18:00" },
      thursday: { enabled: true, from: "09:00", to: "18:00" },
      friday: { enabled: true, from: "09:00", to: "18:00" },
      saturday: { enabled: false, from: "09:00", to: "13:00" },
      sunday: { enabled: false, from: "09:00", to: "13:00" },
    })
  })

  it("desativar 'Fluxo de caixa e gestão financeira' remove o recurso financial", async () => {
    const result = await completeERPOnboardingWizardAction({
      partnerId: "partner-1",
      goals: ["pos", "stock_control", "performance_reports"],
      availableGoals: ERP_AVAILABLE_GOALS,
    })

    expect(result.success).toBe(true)
    const update = lastPartnerUpdate()
    const activeResources = update.payload.business_info.activeResources
    expect(activeResources).not.toContain("financial")
    expect(activeResources).toContain("pos")
    expect(activeResources).toContain("stockMovements")
    expect(activeResources).toContain("reports")
    expect(activeResources).toContain("productivity")
    expect(activeResources).toContain("goals")
    // Recursos fora do guia são preservados
    expect(activeResources).toContain("products")
    expect(activeResources).toContain("orders")
    expect(update.payload.business_info.resourcesVersion).toBe(10)
    expect(update.payload.business_info.onboardingCompleted).toBe(true)
    expect(update.payload.order_flow).toBe("dudit")
    // Espelha os recursos na loja
    expect(lastStoreUpdate().payload.business_info.activeResources).toEqual(activeResources)
  })

  it("desativar 'Agenda da equipe e profissionais' remove appointments e team", async () => {
    const result = await completeERPOnboardingWizardAction({
      partnerId: "partner-1",
      goals: ["pos", "stock_control", "financial_control", "performance_reports"],
      availableGoals: ERP_AVAILABLE_GOALS,
    })

    expect(result.success).toBe(true)
    const activeResources = lastPartnerUpdate().payload.business_info.activeResources
    expect(activeResources).not.toContain("appointments")
    expect(activeResources).not.toContain("team")
    expect(activeResources).toContain("financial")
  })

  it("desativar 'Desempenho e relatórios' remove reports, productivity e goals", async () => {
    const result = await completeERPOnboardingWizardAction({
      partnerId: "partner-1",
      goals: ["pos", "stock_control", "financial_control", "appointments_team"],
      availableGoals: ERP_AVAILABLE_GOALS,
    })

    expect(result.success).toBe(true)
    const activeResources = lastPartnerUpdate().payload.business_info.activeResources
    expect(activeResources).not.toContain("reports")
    expect(activeResources).not.toContain("productivity")
    expect(activeResources).not.toContain("goals")
    expect(activeResources).toContain("appointments")
    expect(activeResources).toContain("team")
  })

  it("não mexe em objetivos que não foram exibidos no guia (availableGoals)", async () => {
    const result = await completeERPOnboardingWizardAction({
      partnerId: "partner-1",
      // Loja só de serviços: stock_control não aparece no guia
      goals: ["pos", "financial_control", "appointments_team", "performance_reports"],
      availableGoals: ["pos", "financial_control", "appointments_team", "performance_reports"],
    })

    expect(result.success).toBe(true)
    const activeResources = lastPartnerUpdate().payload.business_info.activeResources
    // Apesar de ausente dos goals, não foi exibido => preservado
    expect(activeResources).toContain("stockMovements")
  })

  describe("modo Vitrine (quick/showcase)", () => {
    beforeEach(() => {
      state.partnerBusinessInfo = {
        mode: "quick",
        activeResources: [...FULL_QUICK_RESOURCES],
        resourcesVersion: 10,
      }
    })

    it("desmarcar 'Receber pedidos pela Dudit' troca order_flow para whatsapp e remove orders", async () => {
      const result = await completeERPOnboardingWizardAction({
        partnerId: "partner-1",
        goals: ["payment_methods", "coupons_promotions", "customers_management", "appointments"],
        availableGoals: QUICK_AVAILABLE_GOALS,
      })

      expect(result.success).toBe(true)
      const update = lastPartnerUpdate()
      expect(update.payload.order_flow).toBe("whatsapp")
      const activeResources = update.payload.business_info.activeResources
      expect(activeResources).not.toContain("orders")
      expect(activeResources).toContain("coupons")
      expect(activeResources).toContain("campaigns")
      expect(activeResources).toContain("customers")
      expect(activeResources).toContain("appointments")
    })

    it("marcar 'Receber pedidos pela Dudit' ativa orders e order_flow dudit", async () => {
      state.partnerBusinessInfo.activeResources = ["products", "showcase", "customers", "coupons", "campaigns"]

      const result = await completeERPOnboardingWizardAction({
        partnerId: "partner-1",
        goals: ["dudit_orders", "payment_methods", "coupons_promotions", "customers_management"],
        availableGoals: QUICK_AVAILABLE_GOALS,
      })

      expect(result.success).toBe(true)
      const update = lastPartnerUpdate()
      expect(update.payload.order_flow).toBe("dudit")
      expect(update.payload.business_info.activeResources).toContain("orders")
    })

    it("desmarcar 'Gerenciar cupons e promoções' remove coupons e campaigns", async () => {
      const result = await completeERPOnboardingWizardAction({
        partnerId: "partner-1",
        goals: ["dudit_orders", "payment_methods", "customers_management"],
        availableGoals: QUICK_AVAILABLE_GOALS,
      })

      expect(result.success).toBe(true)
      const activeResources = lastPartnerUpdate().payload.business_info.activeResources
      expect(activeResources).not.toContain("coupons")
      expect(activeResources).not.toContain("campaigns")
      expect(activeResources).toContain("customers")
    })

    it("desmarcar 'Gerenciar clientes' remove customers", async () => {
      const result = await completeERPOnboardingWizardAction({
        partnerId: "partner-1",
        goals: ["dudit_orders", "payment_methods", "coupons_promotions"],
        availableGoals: QUICK_AVAILABLE_GOALS,
      })

      expect(result.success).toBe(true)
      const activeResources = lastPartnerUpdate().payload.business_info.activeResources
      expect(activeResources).not.toContain("customers")
    })

    it("desmarcar 'Configurar formas de pagamento' desativa os métodos ativos", async () => {
      const result = await completeERPOnboardingWizardAction({
        partnerId: "partner-1",
        goals: ["dudit_orders", "coupons_promotions", "customers_management", "appointments"],
        availableGoals: QUICK_AVAILABLE_GOALS,
      })

      expect(result.success).toBe(true)
      const pmUpdate = state.updates.find((u) => u.table === "payment_methods" && u.payload.is_active === false)
      expect(pmUpdate).toBeTruthy()
    })

    it("marcar 'Configurar formas de pagamento' com métodos todos inativos reativa o método padrão", async () => {
      state.paymentMethods = [
        { id: "pm-1", is_active: false, type: "cash", payment_type: "dinheiro", is_default: true },
      ]

      const result = await completeERPOnboardingWizardAction({
        partnerId: "partner-1",
        goals: ["dudit_orders", "payment_methods", "coupons_promotions", "customers_management"],
        availableGoals: QUICK_AVAILABLE_GOALS,
      })

      expect(result.success).toBe(true)
      const pmUpdate = state.updates.find(
        (u) => u.table === "payment_methods" && u.payload.is_active === true,
      )
      expect(pmUpdate).toBeTruthy()
    })
  })

  it("modo Desapego mantém showcase + tipos escolhidos", async () => {
    state.partnerBusinessInfo = {
      mode: "desapego",
      activeResources: ["showcase", "products", "services"],
    }

    const result = await completeERPOnboardingWizardAction({
      partnerId: "partner-1",
      goals: ["products"],
      availableGoals: ["products", "services"],
    })

    expect(result.success).toBe(true)
    const activeResources = lastPartnerUpdate().payload.business_info.activeResources
    expect(activeResources).toEqual(["showcase", "products"])
  })
})
