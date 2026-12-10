import { describe, it, expect } from "vitest"
import {
    buildVariantImageLabels,
    resolveVariantImageAttributeKey,
    normalizeVariantImage,
} from "./variant-image-attribute"

const IMG_AZUL = "variants/azul.webp"
const IMG_BRANCO = "variants/branco.webp"

/** Cor (2 valores) x Tamanho (2 valores): imagens pertencem à Cor. */
const colorSizeVariants = [
    { attributes: { Cor: "Azul", Tamanho: "P" }, image: IMG_AZUL },
    { attributes: { Cor: "Azul", Tamanho: "G" }, image: IMG_AZUL },
    { attributes: { Cor: "Branco", Tamanho: "P" }, image: IMG_BRANCO },
    { attributes: { Cor: "Branco", Tamanho: "G" }, image: IMG_BRANCO },
]

describe("resolveVariantImageAttributeKey", () => {
    it("identifica a cor como dona das imagens e ignora o tamanho", () => {
        expect(resolveVariantImageAttributeKey(colorSizeVariants)).toBe("Cor")
    })

    it("respeita o tipo salvo pelo ERP", () => {
        expect(resolveVariantImageAttributeKey(colorSizeVariants, "Tamanho")).toBe("Tamanho")
    })

    it("ignora preferência que não existe nas variações", () => {
        expect(resolveVariantImageAttributeKey(colorSizeVariants, "Material")).toBe("Cor")
    })

    it("retorna null quando nenhuma variante tem imagem", () => {
        const variants = colorSizeVariants.map((v) => ({ ...v, image: null }))
        expect(resolveVariantImageAttributeKey(variants)).toBeNull()
    })

    it("prefere o tipo com mais valores quando os dois são consistentes", () => {
        const variants = [
            { attributes: { Cor: "Azul", Tamanho: "P" }, image: IMG_AZUL },
            { attributes: { Cor: "Branco", Tamanho: "P" }, image: IMG_BRANCO },
        ]
        expect(resolveVariantImageAttributeKey(variants)).toBe("Cor")
    })

    it("usa o primeiro tipo com imagem como fallback legado", () => {
        const variants = [
            { attributes: { Cor: "Azul", Tamanho: "P" }, image: "variants/1.webp" },
            { attributes: { Cor: "Azul", Tamanho: "G" }, image: "variants/2.webp" },
            { attributes: { Cor: "Branco", Tamanho: "P" }, image: "variants/3.webp" },
            { attributes: { Cor: "Branco", Tamanho: "G" }, image: "variants/4.webp" },
        ]
        expect(resolveVariantImageAttributeKey(variants)).toBe("Cor")
    })

    it("lida com variações de apenas um valor", () => {
        const variants = [
            { attributes: { Cor: "Azul", Tamanho: "P" }, image: IMG_AZUL },
            { attributes: { Cor: "Azul", Tamanho: "M" }, image: IMG_AZUL },
            { attributes: { Cor: "Azul", Tamanho: "G" }, image: IMG_AZUL },
        ]
        expect(resolveVariantImageAttributeKey(variants)).toBe("Cor")
    })
})

describe("buildVariantImageLabels", () => {
    it("mostra apenas o atributo de imagem", () => {
        expect(buildVariantImageLabels(colorSizeVariants, "Cor")).toEqual({
            [IMG_AZUL]: "Cor: Azul",
            [IMG_BRANCO]: "Cor: Branco",
        })
    })

    it("mostra todos os atributos quando o tipo é desconhecido", () => {
        expect(buildVariantImageLabels([colorSizeVariants[0]], null)).toEqual({
            [IMG_AZUL]: "Cor: Azul · Tamanho: P",
        })
    })
})

describe("normalizeVariantImage", () => {
    it("descarta valores vazios ou muito curtos", () => {
        expect(normalizeVariantImage(null)).toBeNull()
        expect(normalizeVariantImage("  ")).toBeNull()
        expect(normalizeVariantImage("abc")).toBeNull()
        expect(normalizeVariantImage("  variants/x.webp  ")).toBe("variants/x.webp")
    })
})
