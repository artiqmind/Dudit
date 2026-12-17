import { describe, expect, it } from "vitest"
import {
  evaluateDuditOrderFlowEligibility,
  formatDuditOrderFlowBlockError,
} from "./order-flow-eligibility"

describe("evaluateDuditOrderFlowEligibility", () => {
  it("bloqueia plano free sem add-on e sem Mercado Pago", () => {
    const res = evaluateDuditOrderFlowEligibility({
      planSlug: "free",
      hasSellingPackAddon: false,
      mpConnected: false,
    })

    expect(res.eligible).toBe(false)
    expect(res.hasPaidPlanOrAddon).toBe(false)
    expect(res.hasMercadoPagoConnected).toBe(false)
    expect(res.missingReasons).toEqual(["plan_or_addon_required", "mercadopago_required"])
    expect(formatDuditOrderFlowBlockError(res)).toContain("Pacote Venda Online")
    expect(formatDuditOrderFlowBlockError(res)).toContain("Mercado Pago")
  })

  it("bloqueia plano free mesmo com Mercado Pago conectado se não tiver Pacote Venda Online", () => {
    const res = evaluateDuditOrderFlowEligibility({
      planSlug: "free",
      hasSellingPackAddon: false,
      mpConnected: true,
    })

    expect(res.eligible).toBe(false)
    expect(res.hasPaidPlanOrAddon).toBe(false)
    expect(res.hasMercadoPagoConnected).toBe(true)
    expect(res.missingReasons).toEqual(["plan_or_addon_required"])
    expect(formatDuditOrderFlowBlockError(res)).toContain("Pacote Venda Online")
  })

  it("bloqueia plano free com Pacote Venda Online se Mercado Pago não estiver conectado", () => {
    const res = evaluateDuditOrderFlowEligibility({
      planSlug: "free",
      hasSellingPackAddon: true,
      mpConnected: false,
    })

    expect(res.eligible).toBe(false)
    expect(res.hasPaidPlanOrAddon).toBe(true)
    expect(res.hasMercadoPagoConnected).toBe(false)
    expect(res.missingReasons).toEqual(["mercadopago_required"])
    expect(formatDuditOrderFlowBlockError(res)).toContain("Mercado Pago")
  })

  it("libera plano free com Pacote Venda Online + Mercado Pago conectado", () => {
    const res = evaluateDuditOrderFlowEligibility({
      planSlug: "free",
      hasSellingPackAddon: true,
      mpConnected: true,
    })

    expect(res.eligible).toBe(true)
    expect(res.hasPaidPlanOrAddon).toBe(true)
    expect(res.hasMercadoPagoConnected).toBe(true)
    expect(res.missingReasons).toEqual([])
    expect(formatDuditOrderFlowBlockError(res)).toBe("")
  })

  it("bloqueia plano crescer sem Mercado Pago conectado", () => {
    const res = evaluateDuditOrderFlowEligibility({
      planSlug: "crescer",
      hasSellingPackAddon: false,
      mpConnected: false,
    })

    expect(res.eligible).toBe(false)
    expect(res.hasPaidPlanOrAddon).toBe(true)
    expect(res.hasMercadoPagoConnected).toBe(false)
    expect(res.missingReasons).toEqual(["mercadopago_required"])
  })

  it("libera plano crescer com Mercado Pago conectado (sem precisar do add-on)", () => {
    const res = evaluateDuditOrderFlowEligibility({
      planSlug: "crescer",
      hasSellingPackAddon: false,
      mpConnected: true,
    })

    expect(res.eligible).toBe(true)
    expect(res.missingReasons).toEqual([])
  })

  it("libera plano escalar com Mercado Pago conectado", () => {
    const res = evaluateDuditOrderFlowEligibility({
      planSlug: "escalar",
      hasSellingPackAddon: false,
      mpConnected: true,
    })

    expect(res.eligible).toBe(true)
    expect(res.missingReasons).toEqual([])
  })
})
