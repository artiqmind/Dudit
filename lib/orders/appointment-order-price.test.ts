import { describe, it, expect } from "vitest"
import {
  getServiceOrderItemPrice,
  resolveAppointmentServicePriceFromOrderItems,
} from "@/lib/orders/appointment-order-price"

describe("getServiceOrderItemPrice", () => {
  it("prefers subtotal and falls back to unit price times quantity", () => {
    expect(getServiceOrderItemPrice({ subtotal: 150, product_price: 999 })).toBe(150)
    expect(getServiceOrderItemPrice({ subtotal: 0, product_price: 75, quantity: 2 })).toBe(150)
  })
})

describe("resolveAppointmentServicePriceFromOrderItems", () => {
  it("uses the edited order service price for a stale appointment", () => {
    const price = resolveAppointmentServicePriceFromOrderItems({
      appointment: {
        service_name: "Formatação e Instalação de Sistema Operacional",
        order_item_id: "item-1",
      },
      orderItems: [
        {
          id: "item-1",
          product_id: null,
          product_name: "Formatação e Instalação de Sistema Operacional",
          service_id: "svc-1",
          line_type: "service_booking",
          product_price: 150,
          subtotal: 150,
          quantity: 1,
          is_gift: false,
        },
      ],
    })

    expect(price).toBe(150)
  })

  it("sums all service items of a combined appointment", () => {
    const price = resolveAppointmentServicePriceFromOrderItems({
      appointment: {
        service_name: "Corte, Barba",
        order_item_id: null,
      },
      orderItems: [
        {
          id: "item-1",
          product_name: "Corte",
          line_type: "service_booking",
          product_price: 50,
          subtotal: 50,
          quantity: 1,
        },
        {
          id: "item-2",
          product_name: "Barba",
          line_type: "service_booking",
          product_price: 70,
          subtotal: 70,
          quantity: 1,
        },
      ],
    })

    expect(price).toBe(120)
  })

  it("uses the payload services ids to match order items", () => {
    const price = resolveAppointmentServicePriceFromOrderItems({
      appointment: { service_name: "Serviço renomeado" },
      services: [{ id: "svc-2", name: "Serviço renomeado", price: 90 }],
      orderItems: [
        {
          id: "item-1",
          product_name: "Serviço A",
          service_id: "svc-1",
          line_type: "service_booking",
          product_price: 40,
          subtotal: 40,
        },
        {
          id: "item-2",
          product_name: "Serviço B",
          service_id: "svc-2",
          line_type: "service_booking",
          product_price: 90,
          subtotal: 90,
        },
      ],
    })

    expect(price).toBe(90)
  })

  it("ignores gift items and physical products", () => {
    const price = resolveAppointmentServicePriceFromOrderItems({
      appointment: { service_name: "Corte" },
      orderItems: [
        {
          id: "item-1",
          product_name: "Corte",
          line_type: "service_booking",
          product_price: 60,
          subtotal: 60,
        },
        {
          id: "gift-1",
          product_name: "Corte",
          line_type: "service_booking",
          product_price: 0,
          subtotal: 0,
          is_gift: true,
        },
        {
          id: "prod-1",
          product_id: "prod-1",
          product_name: "Shampoo",
          line_type: "product",
          product_price: 30,
          subtotal: 30,
        },
      ],
    })

    expect(price).toBe(60)
  })

  it("falls back to a single service item when the linked order has only one", () => {
    const price = resolveAppointmentServicePriceFromOrderItems({
      appointment: { service_name: "Nome antigo" },
      orderItems: [
        {
          id: "item-1",
          product_name: "Nome novo",
          line_type: "service_booking",
          product_price: 150,
          subtotal: 150,
        },
      ],
    })

    expect(price).toBe(150)
  })

  it("returns null when multiple service items do not match the appointment", () => {
    const price = resolveAppointmentServicePriceFromOrderItems({
      appointment: { service_name: "Serviço desconhecido" },
      orderItems: [
        {
          id: "item-1",
          product_name: "Corte",
          line_type: "service_booking",
          product_price: 50,
          subtotal: 50,
        },
        {
          id: "item-2",
          product_name: "Barba",
          line_type: "service_booking",
          product_price: 70,
          subtotal: 70,
        },
      ],
    })

    expect(price).toBeNull()
  })
})
