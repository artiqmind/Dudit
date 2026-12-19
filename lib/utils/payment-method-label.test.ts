import { describe, expect, it } from "vitest"
import {
  formatPaymentMethodLabel,
  resolveMpPaymentMethodLabel,
  isMercadoPagoWalletOrCreditMethod,
} from "./payment-method-label"

describe("formatPaymentMethodLabel - Mercado Pago wallet/credit methods", () => {
  it("preserves Mercado Parcelado without turning it into Cartão de Crédito", () => {
    expect(formatPaymentMethodLabel("Mercado Parcelado", null)).toBe("Mercado Parcelado")
    expect(formatPaymentMethodLabel("onboarding_credits", null)).toBe("Mercado Parcelado")
    expect(formatPaymentMethodLabel("consumer_credits", null)).toBe("Mercado Parcelado")
  })

  it("preserves Mercado Crédito without turning it into Cartão de Crédito", () => {
    expect(formatPaymentMethodLabel("Mercado Crédito", null)).toBe("Mercado Crédito")
    expect(formatPaymentMethodLabel("mercado_credito", null)).toBe("Mercado Crédito")
    expect(formatPaymentMethodLabel("digital_currency", null)).toBe("Mercado Crédito")
  })

  it("preserves Saldo Mercado Pago and Carteira Mercado Pago", () => {
    expect(formatPaymentMethodLabel("Saldo Mercado Pago", null)).toBe("Saldo Mercado Pago")
    expect(formatPaymentMethodLabel("account_money", null)).toBe("Saldo Mercado Pago")
    expect(formatPaymentMethodLabel("Carteira Mercado Pago", null)).toBe("Carteira Mercado Pago")
    expect(formatPaymentMethodLabel("wallet_purchase", null)).toBe("Carteira Mercado Pago")
  })

  it("keeps standard payment method labels working", () => {
    expect(formatPaymentMethodLabel("pix", null)).toBe("Pix")
    expect(formatPaymentMethodLabel("credit_card", null)).toBe("Cartão de Crédito")
    expect(formatPaymentMethodLabel("debit_card", null)).toBe("Cartão de Débito")
    expect(formatPaymentMethodLabel("Mercado Pago (Boleto)", null)).toBe("Boleto (Mercado Pago)")
    expect(formatPaymentMethodLabel("Mercado Parcelado (Mercado Pago)", null)).toBe("Mercado Parcelado (Mercado Pago)")
  })
})

describe("resolveMpPaymentMethodLabel", () => {
  it("resolves Mercado Parcelado for onboarding_credits and consumer_credits", () => {
    expect(
      resolveMpPaymentMethodLabel({
        selectedPaymentMethod: "onboarding_credits",
        paymentMethodId: "wallet_purchase",
        isWalletPurchase: true,
      }),
    ).toBe("Mercado Parcelado")
    expect(
      resolveMpPaymentMethodLabel({
        selectedPaymentMethod: "consumer_credits",
        isWalletPurchase: true,
      }),
    ).toBe("Mercado Parcelado")
    expect(
      resolveMpPaymentMethodLabel({
        paymentMethodId: "consumer_credits",
        paymentTypeId: "digital_currency",
      }),
    ).toBe("Mercado Parcelado")
  })

  it("resolves Saldo Mercado Pago for account_money", () => {
    expect(
      resolveMpPaymentMethodLabel({
        selectedPaymentMethod: "account_money",
        isWalletPurchase: true,
      }),
    ).toBe("Saldo Mercado Pago")
    expect(
      resolveMpPaymentMethodLabel({
        paymentMethodId: "account_money",
        paymentTypeId: "account_money",
      }),
    ).toBe("Saldo Mercado Pago")
  })

  it("resolves Carteira Mercado Pago for generic wallet_purchase", () => {
    expect(
      resolveMpPaymentMethodLabel({
        selectedPaymentMethod: "wallet_purchase",
        paymentMethodId: "wallet_purchase",
        isWalletPurchase: true,
      }),
    ).toBe("Carteira Mercado Pago")
  })

  it("resolves pix, boleto, debit and credit cards", () => {
    expect(resolveMpPaymentMethodLabel({ paymentMethodId: "pix", paymentTypeId: "bank_transfer" })).toBe("Pix")
    expect(resolveMpPaymentMethodLabel({ paymentMethodId: "bolbradesco", paymentTypeId: "ticket" })).toBe("Boleto")
    expect(resolveMpPaymentMethodLabel({ paymentMethodId: "maestro", paymentTypeId: "debit_card" })).toBe("Cartão de Débito")
    expect(resolveMpPaymentMethodLabel({ paymentMethodId: "visa", paymentTypeId: "credit_card" })).toBe("Cartão de Crédito")
  })

  it("detects wallet/credit methods accurately", () => {
    expect(isMercadoPagoWalletOrCreditMethod("Mercado Parcelado")).toBe(true)
    expect(isMercadoPagoWalletOrCreditMethod("Mercado Crédito")).toBe(true)
    expect(isMercadoPagoWalletOrCreditMethod("Saldo Mercado Pago")).toBe(true)
    expect(isMercadoPagoWalletOrCreditMethod("Cartão de Crédito")).toBe(false)
    expect(isMercadoPagoWalletOrCreditMethod("Pix")).toBe(false)
  })
})
