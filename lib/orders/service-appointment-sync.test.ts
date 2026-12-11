import { describe, it, expect } from "vitest"
import {
  deriveServiceOrderDeliveryStatus,
  isServiceOnlyOrderItems,
} from "@/lib/orders/service-appointment-sync"
import { getOrderStageInfo } from "@/lib/orders/status"
import { canRequestOrderCancellation } from "@/lib/returns/calculations"

describe("isServiceOnlyOrderItems", () => {
  it("returns true when order has only service items", () => {
    expect(
      isServiceOnlyOrderItems([
        { service_id: "svc-1", product_id: null, line_type: "service_booking" },
      ]),
    ).toBe(true)
    expect(
      isServiceOnlyOrderItems([
        { service_id: "svc-1", product_id: null, line_type: null },
        { service_id: null, product_id: null, line_type: "service_booking" },
      ]),
    ).toBe(true)
  })

  it("returns false for mixed orders even when product line_type is null", () => {
    expect(
      isServiceOnlyOrderItems([
        { service_id: "svc-1", product_id: null, line_type: "service_booking" },
        { service_id: null, product_id: "prod-1", line_type: null },
      ]),
    ).toBe(false)
  })

  it("returns false for product-only or empty orders", () => {
    expect(isServiceOnlyOrderItems([])).toBe(false)
    expect(
      isServiceOnlyOrderItems([
        { service_id: null, product_id: "prod-1", line_type: "product" },
      ]),
    ).toBe(false)
  })
})

describe("deriveServiceOrderDeliveryStatus", () => {
  it("maps single completed appointment to delivered", () => {
    expect(
      deriveServiceOrderDeliveryStatus([{ status: "Concluído", source: "appointment" }]),
    ).toBe("delivered")
  })

  it("maps in-progress appointment to preparing", () => {
    expect(
      deriveServiceOrderDeliveryStatus([{ status: "Em andamento", source: "appointment" }]),
    ).toBe("preparing")
    expect(
      deriveServiceOrderDeliveryStatus([{ status: "Iniciado", source: "appointment" }]),
    ).toBe("preparing")
  })

  it("keeps multi-appointment orders in preparing until all active appointments complete", () => {
    expect(
      deriveServiceOrderDeliveryStatus([
        { status: "Concluído", source: "appointment" },
        { status: "Confirmado", source: "appointment" },
      ]),
    ).toBe("preparing")

    expect(
      deriveServiceOrderDeliveryStatus([
        { status: "Concluído", source: "appointment" },
        { status: "Em andamento", source: "appointment" },
      ]),
    ).toBe("preparing")

    expect(
      deriveServiceOrderDeliveryStatus([
        { status: "Concluído", source: "appointment" },
        { status: "Concluído", source: "appointment" },
      ]),
    ).toBe("delivered")
  })

  it("ignores cancelled and unavailable slots when computing order status", () => {
    expect(
      deriveServiceOrderDeliveryStatus([
        { status: "Concluído", source: "appointment" },
        { status: "Cancelado", source: "appointment" },
        { status: "Indisponível", source: "unavailable" },
      ]),
    ).toBe("delivered")

    expect(
      deriveServiceOrderDeliveryStatus([
        { status: "Cancelado", source: "appointment" },
      ]),
    ).toBeNull()
  })

  it("reverts to not_sent when appointments move back to pre-start statuses", () => {
    expect(
      deriveServiceOrderDeliveryStatus([
        { status: "Confirmado", source: "appointment" },
        { status: "Reservado", source: "appointment" },
      ]),
    ).toBe("not_sent")
  })

  it("integrates with order stage and marketplace cancellation rules", () => {
    const serviceItems = [{ service_id: "svc-1", product_id: null, line_type: "service_booking" }]

    const inProgressStatus = deriveServiceOrderDeliveryStatus([{ status: "Em andamento" }])
    expect(inProgressStatus).toBe("preparing")
    expect(
      getOrderStageInfo({
        situation: "paid",
        delivery_status: inProgressStatus,
        order_items: serviceItems,
      }),
    ).toEqual({ label: "Em andamento", tone: "orange" })

    const completedStatus = deriveServiceOrderDeliveryStatus([{ status: "Concluído" }])
    expect(completedStatus).toBe("delivered")
    expect(
      getOrderStageInfo({
        situation: "paid",
        delivery_status: completedStatus,
        order_items: serviceItems,
      }),
    ).toEqual({ label: "Concluído", tone: "green" })
    expect(
      canRequestOrderCancellation({
        situation: "paid",
        delivery_status: completedStatus,
      }),
    ).toBe(false)
  })
})
