import { describe, it, expect } from "vitest"
import {
  applyDeliveryAddonAccess,
  resolveDeliveryPlanCapability,
} from "./plan"

describe("Delivery plan capability", () => {
  it("keeps delivery locked on free plan without add-on", () => {
    const cap = applyDeliveryAddonAccess(resolveDeliveryPlanCapability("free"), false)
    expect(cap.deliveryEnabled).toBe(false)
    expect(cap.serviceAttendanceEnabled).toBe(false)
    expect(cap.carrierEnabled).toBe(false)
    expect(cap.advancedEnabled).toBe(false)
    expect(cap.addonUnlocked).toBe(false)
  })

  it("unlocks delivery, service attendance and carrier with the online sales pack on free plan", () => {
    const cap = applyDeliveryAddonAccess(resolveDeliveryPlanCapability("free"), true)
    expect(cap.deliveryEnabled).toBe(true)
    expect(cap.serviceAttendanceEnabled).toBe(true)
    expect(cap.carrierEnabled).toBe(true)
    expect(cap.addonUnlocked).toBe(true)
    // Recursos exclusivos do Escalar continuam bloqueados.
    expect(cap.advancedEnabled).toBe(false)
  })

  it("unlocks only carrier shipping on crescer with the national shipping add-on", () => {
    const base = resolveDeliveryPlanCapability("crescer")
    expect(base.deliveryEnabled).toBe(true)
    expect(base.serviceAttendanceEnabled).toBe(true)
    expect(base.advancedEnabled).toBe(false)
    expect(base.carrierEnabled).toBe(false)

    const cap = applyDeliveryAddonAccess(base, true)
    expect(cap.carrierEnabled).toBe(true)
    expect(cap.deliveryEnabled).toBe(true)
    expect(cap.advancedEnabled).toBe(false)
    expect(cap.addonUnlocked).toBe(false)
  })

  it("keeps advanced features enabled on escalar", () => {
    const cap = applyDeliveryAddonAccess(resolveDeliveryPlanCapability("escalar"), true)
    expect(cap.deliveryEnabled).toBe(true)
    expect(cap.serviceAttendanceEnabled).toBe(true)
    expect(cap.carrierEnabled).toBe(true)
    expect(cap.advancedEnabled).toBe(true)
    expect(cap.addonUnlocked).toBe(false)
  })
})
