import { describe, expect, it } from "vitest"
import {
  buildAccentInsensitiveRegex,
  buildPostgrestImatchCondition,
  buildPostgrestImatchOr,
  buildPostgrestImatchParts,
  includesNormalized,
  matchesNormalizedSearch,
  normalizeText,
  quotePostgrestValue,
} from "./accent-insensitive"

describe("accent-insensitive search helpers", () => {
  it("normalizes Portuguese accents, cedilla, and casing", () => {
    expect(normalizeText("Lâmpada LED")).toBe("lampada led")
    expect(normalizeText("AÇÚCAR CRISTAL")).toBe("acucar cristal")
    expect(normalizeText("Serviço de Manutenção")).toBe("servico de manutencao")
    expect(normalizeText(null)).toBe("")
    expect(normalizeText(undefined)).toBe("")
  })

  it("matches substrings regardless of accents in either haystack or needle", () => {
    expect(includesNormalized("Lâmpada LED 10W", "lampada")).toBe(true)
    expect(includesNormalized("Lampada LED 10W", "lâmpada")).toBe(true)
    expect(includesNormalized("AÇÚCAR REFINADO", "acucar")).toBe(true)
    expect(includesNormalized("João Conceição", "joao conceicao")).toBe(true)
    expect(includesNormalized("Lâmpada LED", "tomada")).toBe(false)
    expect(includesNormalized("Lâmpada LED", "   ")).toBe(true)
  })

  it("matches across multiple fields", () => {
    expect(matchesNormalizedSearch("lampada", "SKU-123", "Lâmpada Bulbo")).toBe(true)
    expect(matchesNormalizedSearch("cabo", "SKU-123", "Lâmpada Bulbo")).toBe(false)
  })

  it("builds a valid accent-insensitive regex that matches accented and uppercase strings", () => {
    const pattern = buildAccentInsensitiveRegex("lampada")
    const re = new RegExp(pattern, "i")
    expect(re.test("Lâmpada LED")).toBe(true)
    expect(re.test("LÂMPADA LED")).toBe(true)
    expect(re.test("Lampada")).toBe(true)
    expect(re.test("lámpada")).toBe(true)
    expect(re.test("tomada")).toBe(false)

    const patternCedilla = buildAccentInsensitiveRegex("acucar")
    const reCedilla = new RegExp(patternCedilla, "i")
    expect(reCedilla.test("Açúcar Mascavo")).toBe(true)
    expect(reCedilla.test("AÇÚCAR")).toBe(true)
  })

  it("escapes regex metacharacters safely", () => {
    const pattern = buildAccentInsensitiveRegex("C++ (10W) [promo] R$ 5.00")
    const re = new RegExp(pattern, "i")
    expect(re.test("Produto C++ (10W) [Promo] R$ 5.00")).toBe(true)
    expect(re.test("Produto C (10W) [Promo] R$ 5X00")).toBe(false)
  })

  it("quotes PostgREST values and builds imatch conditions", () => {
    expect(quotePostgrestValue('a\\(b)"c"')).toBe('"a\\\\(b)\\"c\\""')

    const cond = buildPostgrestImatchCondition("name", "café")
    expect(cond).toBe('name.imatch."[cçÇ][aáàâãäåÁÀÂÃÄÅ]f[eéèêëÉÈÊË]"')

    const orExpr = buildPostgrestImatchOr(["name", "sku"], "café")
    expect(orExpr).toBe(
      'name.imatch."[cçÇ][aáàâãäåÁÀÂÃÄÅ]f[eéèêëÉÈÊË]",sku.imatch."[cçÇ][aáàâãäåÁÀÂÃÄÅ]f[eéèêëÉÈÊË]"'
    )

    const parts = buildPostgrestImatchParts(["title", "customer_snapshot->>name"], "joao")
    expect(parts).toHaveLength(2)
    expect(parts[0]).toMatch(/^title\.imatch\."/)
    expect(parts[1]).toMatch(/^customer_snapshot->>name\.imatch\."/)
  })
})
