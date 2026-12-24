import { describe, expect, it } from "vitest"
import { resolveTemplateSampleRows } from "./index"

describe("resolveTemplateSampleRows", () => {
  it("retorna vários exemplos padrão quando não há categoria definida", () => {
    const products = resolveTemplateSampleRows("products")
    const services = resolveTemplateSampleRows("services")

    expect(products.length).toBeGreaterThanOrEqual(5)
    expect(services.length).toBeGreaterThanOrEqual(5)
    expect(products.every((row) => row.name && row.price > 0)).toBe(true)
    expect(services.every((row) => row.name && row.price > 0)).toBe(true)
  })

  it("prioriza a subcategoria quando ela tem exemplos específicos", () => {
    const rows = resolveTemplateSampleRows("products", {
      categorySlug: "restaurantes-e-alimentacao",
      subcategorySlug: "pizzaria",
    })

    expect(rows.some((row) => /pizza/i.test(row.name))).toBe(true)
    expect(rows.some((row) => /cimento/i.test(row.name))).toBe(false)
  })

  it("usa a categoria principal quando a subcategoria não tem conjunto próprio", () => {
    const rows = resolveTemplateSampleRows("services", {
      categorySlug: "automotivo-e-oficinas",
      subcategorySlug: "autopecas",
    })

    expect(rows.some((row) => /óleo|revisão/i.test(row.name))).toBe(true)
  })

  it("resolve slugs antigos por alias", () => {
    const rows = resolveTemplateSampleRows("products", {
      categorySlug: "alimentacao",
    })

    expect(rows.some((row) => /marmita|pizza|hambúrguer/i.test(row.name))).toBe(true)
  })

  it("volta para o padrão quando a categoria é desconhecida", () => {
    const rows = resolveTemplateSampleRows("services", {
      categorySlug: "categoria-inexistente",
    })

    expect(rows.length).toBeGreaterThanOrEqual(5)
  })

  it("mantém os clientes sem exemplos específicos por categoria", () => {
    expect(resolveTemplateSampleRows("customers", { categorySlug: "padaria" })).toEqual([])
  })

  it("não repete SKUs dentro do mesmo conjunto", () => {
    const rows = resolveTemplateSampleRows("products", {
      categorySlug: "tecnologia-e-assistencia",
      subcategorySlug: "celulares",
    })
    const skus = rows.map((row) => row.sku)
    expect(new Set(skus).size).toBe(skus.length)
  })
})
