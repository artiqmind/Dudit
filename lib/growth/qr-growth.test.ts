import { describe, it, expect } from "vitest"
import {
  appendQrSourceToUrl,
  isValidQrSource,
  parseQrSourceCookie,
  serializeQrSourceCookie,
} from "./qr-growth"

describe("qr-growth helpers", () => {
  it("appends the right ?src=qr_... parameter per plaque template", () => {
    expect(appendQrSourceToUrl("https://dudit.com.br/loja/minha-loja", "placa-porta")).toBe(
      "https://dudit.com.br/loja/minha-loja?src=qr_placa"
    )
    expect(appendQrSourceToUrl("https://dudit.com.br/loja/minha-loja", "display-acrilico")).toBe(
      "https://dudit.com.br/loja/minha-loja?src=qr_display"
    )
    expect(appendQrSourceToUrl("https://dudit.com.br/loja/minha-loja", "cartao-pedido")).toBe(
      "https://dudit.com.br/loja/minha-loja?src=qr_cartao"
    )
  })

  it("preserves existing query params when appending QR source", () => {
    expect(
      appendQrSourceToUrl("https://dudit.com.br/loja/minha-loja?ref=abc", "cartao-pedido")
    ).toBe("https://dudit.com.br/loja/minha-loja?ref=abc&src=qr_cartao")
  })

  it("scopes QR attribution cookies strictly to the matching partnerId", () => {
    const cookieVal = serializeQrSourceCookie("qr_placa", "partner-123")
    expect(parseQrSourceCookie(cookieVal, "partner-123")).toBe("qr_placa")
    expect(parseQrSourceCookie(encodeURIComponent(cookieVal), "partner-123")).toBe("qr_placa")
    expect(parseQrSourceCookie(cookieVal, "partner-999")).toBeNull()
    expect(parseQrSourceCookie("invalid_src:partner-123", "partner-123")).toBeNull()
  })

  it("validates allowed QR sources", () => {
    expect(isValidQrSource("qr_placa")).toBe(true)
    expect(isValidQrSource("qr_display")).toBe(true)
    expect(isValidQrSource("qr_cartao")).toBe(true)
    expect(isValidQrSource("manual")).toBe(false)
    expect(isValidQrSource(null)).toBe(false)
  })
})
