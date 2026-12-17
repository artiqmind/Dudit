import { describe, expect, it } from "vitest"
import {
    buildExploreCategoryHref,
    getCanonicalCategorySlug,
    getCategoryImpliedTypeByName,
    getCategoryImpliedTypeBySlug,
} from "./explorar-constants"

describe("categoria implícita na URL do Explorar", () => {
    it("identifica o tipo pelo slug canônico", () => {
        expect(getCategoryImpliedTypeBySlug("alimentacao-e-bebidas")).toBe("produtos")
        expect(getCategoryImpliedTypeBySlug("servicos-automotivos")).toBe("servicos")
        expect(getCategoryImpliedTypeBySlug("moda-e-beleza")).toBe("vitrines")
    })

    it("trata categorias Outros como ambíguas", () => {
        expect(getCategoryImpliedTypeBySlug("outros")).toBeNull()
        expect(getCategoryImpliedTypeBySlug("outros-servicos")).toBeNull()
        expect(getCategoryImpliedTypeBySlug("outros-negocios")).toBeNull()
        expect(getCategoryImpliedTypeByName("Outros", "produtos")).toBeNull()
        expect(getCategoryImpliedTypeByName("Outros Serviços", "servicos")).toBeNull()
    })

    it("resolve o tipo pelo nome respeitando a dica de tipo", () => {
        expect(getCategoryImpliedTypeByName("Alimentação e Bebidas", "produtos")).toBe("produtos")
        expect(getCategoryImpliedTypeByName("Pets", "servicos")).toBe("servicos")
        expect(getCategoryImpliedTypeByName("Pets", "produtos")).toBe("produtos")
    })

    it("gera links canônicos sem ?type= para categorias normais", () => {
        expect(buildExploreCategoryHref("lucelia-sp", "Alimentação e Bebidas", "produtos"))
            .toBe("/explorar/lucelia-sp/alimentacao-e-bebidas")
        expect(buildExploreCategoryHref("lucelia-sp", "Casa, Móveis e Decoração", "produtos"))
            .toBe("/explorar/lucelia-sp/casa-e-decoracao")
        expect(buildExploreCategoryHref("lucelia-sp", "Serviços Automotivos", "servicos"))
            .toBe("/explorar/lucelia-sp/servicos-automotivos")
        expect(buildExploreCategoryHref("lucelia-sp", "Moda, Calçados e Beleza", "vitrines"))
            .toBe("/explorar/lucelia-sp/moda-e-beleza")
    })

    it("mantém ?type= apenas para categorias Outros", () => {
        expect(buildExploreCategoryHref("lucelia-sp", "Outros", "produtos"))
            .toBe("/explorar/lucelia-sp/outros?type=produtos")
        expect(buildExploreCategoryHref("lucelia-sp", "Outros Serviços", "servicos"))
            .toBe("/explorar/lucelia-sp/outros-servicos?type=servicos")
        expect(buildExploreCategoryHref("lucelia-sp", "Outros Negócios", "vitrines"))
            .toBe("/explorar/lucelia-sp/outros-negocios?type=vitrines")
    })

    it("resolve slugs canônicos que diferem do nome exibido", () => {
        expect(getCanonicalCategorySlug("Casa, Móveis e Decoração", "produtos")).toBe("casa-e-decoracao")
        expect(getCanonicalCategorySlug("Automotivo e Motos", "produtos")).toBe("automotivo")
        expect(getCanonicalCategorySlug("Pets", "servicos")).toBe("servicos-pet")
        expect(getCanonicalCategorySlug("Pets", "produtos")).toBe("pets")
        expect(getCanonicalCategorySlug("Salões, Barbearias e Estética", "vitrines")).toBe("saloes-e-barbearias")
    })
})
