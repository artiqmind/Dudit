import { describe, it, expect } from "vitest"
import { normalizeBusinessInfo, readTourState } from "@/lib/business-info"
import {
  computeTourPlan,
  mergeTourStates,
  toCanonicalTourMode,
} from "./tour-steps"

describe("ERP Tour Steps & Mode Delta", () => {
  it("normalizes showcase to quick canonical mode", () => {
    expect(toCanonicalTourMode("showcase")).toBe("quick")
    expect(toCanonicalTourMode("quick")).toBe("quick")
    expect(toCanonicalTourMode("desapego")).toBe("desapego")
    expect(toCanonicalTourMode("erp")).toBe("erp")
  })

  it("preserves tourState in normalizeBusinessInfo", () => {
    const normalized = normalizeBusinessInfo({
      mode: "quick",
      activeResources: ["orders", "products"],
      tourState: {
        seenStepIds: ["nav-inicio", "nav-produtos", "nav-inicio"],
        completedModes: ["desapego"],
        updatedAt: "2026-12-25T14:00:00.000Z",
      },
    })

    expect(normalized.tourState).toEqual({
      seenStepIds: ["nav-inicio", "nav-produtos"],
      completedModes: ["desapego"],
      updatedAt: "2026-12-25T14:00:00.000Z",
    })
  })

  it("shows initial full tour on first access in desapego mode", () => {
    const plan = computeTourPlan({
      mode: "desapego",
      availableTargetIds: ["nav-inicio", "nav-produtos", "nav-configuracoes"],
      tourState: { seenStepIds: [], completedModes: [] },
      isMobile: false,
    })

    expect(plan.isModeUpgradeTour).toBe(false)
    expect(plan.steps.map((s) => s.id)).toEqual([
      "nav-inicio",
      "nav-produtos",
      "nav-configuracoes",
    ])
  })

  it("shows only unseen items when upgrading from desapego to quick (Vitrine)", () => {
    const plan = computeTourPlan({
      mode: "quick",
      availableTargetIds: [
        "nav-inicio",
        "nav-vendas",
        "nav-produtos",
        "nav-clientes",
        "nav-marketing",
        "nav-configuracoes",
        "header-store",
      ],
      tourState: {
        seenStepIds: ["nav-inicio", "nav-produtos", "nav-configuracoes"],
        completedModes: ["desapego"],
      },
      isMobile: false,
    })

    expect(plan.isModeUpgradeTour).toBe(true)
    expect(plan.badgeLabel).toContain("Novidades")
    expect(plan.steps.map((s) => s.id)).toEqual([
      "nav-vendas",
      "nav-clientes",
      "nav-marketing",
      "header-store",
    ])
    expect(plan.steps.every((s) => s.isNewFeature)).toBe(true)
  })

  it("shows only unseen items plus ERP delta highlights when upgrading from quick to erp", () => {
    const plan = computeTourPlan({
      mode: "erp",
      availableTargetIds: [
        "nav-inicio",
        "nav-dashboard",
        "nav-vendas",
        "nav-desempenho",
        "nav-produtos",
        "nav-clientes",
        "nav-financeiro",
        "nav-marketing",
        "nav-configuracoes",
        "header-store",
      ],
      tourState: {
        seenStepIds: [
          "nav-inicio",
          "nav-vendas",
          "nav-produtos",
          "nav-clientes",
          "nav-marketing",
          "nav-configuracoes",
          "header-store",
        ],
        completedModes: ["desapego", "quick"],
      },
      isMobile: false,
    })

    expect(plan.isModeUpgradeTour).toBe(true)
    expect(plan.steps.map((s) => s.id)).toEqual([
      "nav-dashboard",
      "nav-desempenho",
      "nav-financeiro",
      "nav-vendas-erp-upgrade",
      "nav-produtos-erp-upgrade",
    ])
  })

  it("returns empty steps when downgrading to a mode where all items were already seen", () => {
    const plan = computeTourPlan({
      mode: "quick",
      availableTargetIds: [
        "nav-inicio",
        "nav-vendas",
        "nav-produtos",
        "nav-clientes",
        "nav-marketing",
        "nav-configuracoes",
      ],
      tourState: {
        seenStepIds: [
          "nav-inicio",
          "nav-dashboard",
          "nav-vendas",
          "nav-produtos",
          "nav-clientes",
          "nav-financeiro",
          "nav-marketing",
          "nav-configuracoes",
        ],
        completedModes: ["erp"],
      },
      isMobile: false,
    })

    expect(plan.steps).toEqual([])
  })

  it("respects mobile vs desktop step visibility", () => {
    const mobilePlan = computeTourPlan({
      mode: "quick",
      availableTargetIds: [
        "mobile-menu-trigger",
        "nav-inicio",
        "nav-vendas",
        "header-store",
      ],
      tourState: { seenStepIds: [], completedModes: [] },
      isMobile: true,
    })

    expect(mobilePlan.steps.map((s) => s.id)).toEqual([
      "mobile-menu",
      "nav-inicio",
      "nav-vendas",
    ])
  })

  it("shows full mode tour on manual replay even if already completed", () => {
    const plan = computeTourPlan({
      mode: "erp",
      availableTargetIds: ["nav-inicio", "nav-dashboard", "nav-financeiro"],
      tourState: {
        seenStepIds: ["nav-inicio", "nav-dashboard", "nav-financeiro"],
        completedModes: ["erp"],
      },
      isMobile: false,
      forceFull: true,
    })

    expect(plan.isModeUpgradeTour).toBe(false)
    expect(plan.steps.map((s) => s.id)).toEqual([
      "nav-inicio",
      "nav-dashboard",
      "nav-financeiro",
    ])
  })

  it("merges server and local tour states without duplicates", () => {
    const merged = mergeTourStates(
      readTourState({
        tourState: {
          seenStepIds: ["nav-inicio", "nav-produtos"],
          completedModes: ["desapego"],
          updatedAt: "2026-12-25T10:00:00.000Z",
        },
      }),
      {
        seenStepIds: ["nav-produtos", "nav-vendas"],
        completedModes: ["quick"],
        updatedAt: "2026-12-25T12:00:00.000Z",
      },
    )

    expect(merged.seenStepIds).toEqual(["nav-inicio", "nav-produtos", "nav-vendas"])
    expect(merged.completedModes).toEqual(["desapego", "quick"])
    expect(merged.updatedAt).toBe("2026-12-25T12:00:00.000Z")
  })
})
