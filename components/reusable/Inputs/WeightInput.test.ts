import { describe, it, expect } from "vitest"
import { formatWeightKg, parseWeightDigits } from "./WeightInput"

describe("parseWeightDigits", () => {
    it("interprets digits right-to-left as grams into kg", () => {
        expect(parseWeightDigits("8")).toBe(0.008)
        expect(parseWeightDigits("80")).toBe(0.08)
        expect(parseWeightDigits("0,0080")).toBe(0.08)
        expect(parseWeightDigits("500")).toBe(0.5)
        expect(parseWeightDigits("1250")).toBe(1.25)
        expect(parseWeightDigits("1.250,0")).toBe(12.5)
    })

    it("returns 0 for empty or zero-only input", () => {
        expect(parseWeightDigits("")).toBe(0)
        expect(parseWeightDigits("0,00")).toBe(0)
        expect(parseWeightDigits("abc")).toBe(0)
    })

    it("respects max cap", () => {
        expect(parseWeightDigits("50000", 30)).toBe(30)
    })
})

describe("formatWeightKg", () => {
    it("formats positive kg values with 3 decimal places in pt-BR", () => {
        expect(formatWeightKg(0.008)).toBe("0,008")
        expect(formatWeightKg(0.08)).toBe("0,080")
        expect(formatWeightKg(0.5)).toBe("0,500")
        expect(formatWeightKg(1.25)).toBe("1,250")
    })

    it("renders zero or non-positive values as empty string", () => {
        expect(formatWeightKg(0)).toBe("")
        expect(formatWeightKg(-1)).toBe("")
        expect(formatWeightKg(Number.NaN)).toBe("")
    })
})
