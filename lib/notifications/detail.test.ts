import { describe, expect, it } from "vitest"
import { getNotificationDetailKind } from "./detail"

const base = {
  type: "admin_announcement",
  entity_type: "announcement",
  entity_id: null,
  data: {},
}

describe("getNotificationDetailKind", () => {
  it("abre detalhe de denúncia", () => {
    expect(
      getNotificationDetailKind({ ...base, data: { report_id: "rep-1", url: "/" } }),
    ).toBe("report")
  })

  it("abre detalhe de ajuste de score de risco", () => {
    expect(
      getNotificationDetailKind({
        ...base,
        data: { old_score: 10, new_score: 15, url: "/perfil" },
      }),
    ).toBe("risk")
  })

  it("diferencia vitrine de suspensão pelo destino", () => {
    expect(
      getNotificationDetailKind({
        ...base,
        data: { case_id: "CAS-1", url: "/erp/configuracoes", href: "/erp/configuracoes" },
      }),
    ).toBe("showcase")

    expect(
      getNotificationDetailKind({
        ...base,
        data: { case_id: "CAS-1", url: "/select-erp", href: "/select-erp" },
      }),
    ).toBe("enforcement")
  })

  it("abre detalhe de vitrine reativada mesmo sem protocolo", () => {
    expect(
      getNotificationDetailKind({
        ...base,
        data: {
          store_id: "store-1",
          store_name: "Loja",
          url: "/erp/configuracoes",
          href: "/erp/configuracoes",
        },
      }),
    ).toBe("showcase")
  })

  it("abre detalhe de conta reativada", () => {
    expect(
      getNotificationDetailKind({
        ...base,
        data: { event: "account_reactivated", url: "/", href: "/" },
      }),
    ).toBe("enforcement")
  })

  it("abre detalhe de ordem de serviço", () => {
    expect(
      getNotificationDetailKind({
        ...base,
        type: "service_order_assigned",
        entity_type: "service_order",
      }),
    ).toBe("service_order")
  })

  it("abre detalhe de recurso registrado", () => {
    expect(getNotificationDetailKind({ ...base, type: "warning" })).toBe("appeal")
  })

  it("mantém navegação normal para pedidos e comunicados", () => {
    expect(
      getNotificationDetailKind({
        ...base,
        type: "order_paid",
        entity_type: "order",
        entity_id: "order-1",
        data: { url: "/" },
      }),
    ).toBeNull()

    expect(
      getNotificationDetailKind({
        ...base,
        data: { announcement_id: "ann-1", url: "/" },
      }),
    ).toBeNull()
  })
})
