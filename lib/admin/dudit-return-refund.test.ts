import { describe, expect, it } from "vitest"
import {
  buildMercadoPagoRefundPayload,
  evaluateMercadoPagoRefundWindow,
  generateSixDigitOtp,
  hashRefundOtpCode,
  humanizeMercadoPagoRefundError,
  maskEmailForDisplay,
  MP_REFUND_WINDOW_DAYS,
  validateSuperAdminRefundAmount,
  verifyRefundOtpCode,
} from "./dudit-return-refund"
import {
  getPartnerDuditRefundEmailHtml,
  getPartnerDuditRefundEmailText,
  getSuperAdminRefundOtpEmailHtml,
  getSuperAdminRefundOtpEmailText,
} from "@/lib/services/email-templates/dudit-return-refund.template"

describe("dudit-return-refund security & financial helpers", () => {
  describe("OTP generation, binding & constant-time verification", () => {
    it("generates a 6-digit numeric OTP", () => {
      for (let i = 0; i < 20; i++) {
        const otp = generateSixDigitOtp()
        expect(otp).toMatch(/^\d{6}$/)
      }
    })

    it("binds the hash strictly to challengeId so codes cannot be replayed across challenges", () => {
      const code = "482915"
      const hashA = hashRefundOtpCode("challenge-a", code)
      const hashB = hashRefundOtpCode("challenge-b", code)

      expect(hashA).not.toBe(hashB)
      expect(verifyRefundOtpCode("challenge-a", code, hashA)).toBe(true)
      expect(verifyRefundOtpCode("challenge-b", code, hashA)).toBe(false)
      expect(verifyRefundOtpCode("challenge-a", "482916", hashA)).toBe(false)
      expect(verifyRefundOtpCode("challenge-a", "not-6d", hashA)).toBe(false)
      expect(verifyRefundOtpCode("challenge-a", "", hashA)).toBe(false)
    })
  })

  describe("180-day Mercado Pago refund window", () => {
    it("allows payments within 180 days", () => {
      const now = Date.UTC(2026, 11, 17, 12, 0, 0)
      const approved10DaysAgo = new Date(now - 10 * 24 * 60 * 60 * 1000).toISOString()

      const res = evaluateMercadoPagoRefundWindow(approved10DaysAgo, now)
      expect(res.withinWindow).toBe(true)
      expect(res.daysElapsed).toBe(10)
      expect(res.daysRemaining).toBe(MP_REFUND_WINDOW_DAYS - 10)
    })

    it("blocks payments older than 180 days", () => {
      const now = Date.UTC(2026, 11, 17, 12, 0, 0)
      const approved181DaysAgo = new Date(now - 181 * 24 * 60 * 60 * 1000).toISOString()

      const res = evaluateMercadoPagoRefundWindow(approved181DaysAgo, now)
      expect(res.withinWindow).toBe(false)
      expect(res.daysElapsed).toBe(181)
      expect(res.daysRemaining).toBe(0)
    })
  })

  describe("refund amount validation", () => {
    it("forces full refund to exact remaining refundable balance", () => {
      const res = validateSuperAdminRefundAmount({
        refundType: "full",
        requestedAmount: 50,
        remainingRefundableAmount: 149.9,
      })
      expect(res.valid).toBe(true)
      expect(res.normalizedAmount).toBe(149.9)
    })

    it("accepts valid partial refund within remaining balance", () => {
      const res = validateSuperAdminRefundAmount({
        refundType: "partial",
        requestedAmount: 35.5,
        remainingRefundableAmount: 100,
      })
      expect(res.valid).toBe(true)
      expect(res.normalizedAmount).toBe(35.5)
    })

    it("rejects partial refund exceeding remaining refundable balance", () => {
      const res = validateSuperAdminRefundAmount({
        refundType: "partial",
        requestedAmount: 101,
        remainingRefundableAmount: 100,
      })
      expect(res.valid).toBe(false)
      expect(res.error).toContain("excede")
    })

    it("rejects zero or negative remaining balance", () => {
      const res = validateSuperAdminRefundAmount({
        refundType: "full",
        requestedAmount: 10,
        remainingRefundableAmount: 0,
      })
      expect(res.valid).toBe(false)
      expect(res.error).toContain("totalmente reembolsado")
    })
  })

  describe("Mercado Pago API payload builder", () => {
    it("sends empty body {} for pure full refund on unrefunded payment", () => {
      expect(
        buildMercadoPagoRefundPayload({
          refundType: "full",
          amount: 120.5,
          mpTransactionAmount: 120.5,
          mpAlreadyRefundedAmount: 0,
        }),
      ).toEqual({})
    })

    it("sends { amount } for partial refund", () => {
      expect(
        buildMercadoPagoRefundPayload({
          refundType: "partial",
          amount: 45.25,
          mpTransactionAmount: 120.5,
          mpAlreadyRefundedAmount: 0,
        }),
      ).toEqual({ amount: 45.25 })
    })

    it("sends { amount } when refunding remaining balance after an earlier partial refund", () => {
      expect(
        buildMercadoPagoRefundPayload({
          refundType: "full",
          amount: 70.5,
          mpTransactionAmount: 120.5,
          mpAlreadyRefundedAmount: 50,
        }),
      ).toEqual({ amount: 70.5 })
    })
  })

  describe("error humanization & email masking", () => {
    it("humanizes insufficient seller balance error", () => {
      const msg = humanizeMercadoPagoRefundError(400, {
        message: "Insufficient balance in collector account",
      })
      expect(msg).toContain("Saldo insuficiente")
    })

    it("humanizes revoked OAuth token error", () => {
      const msg = humanizeMercadoPagoRefundError(401, { message: "unauthorized" })
      expect(msg).toContain("OAuth")
    })

    it("masks emails safely", () => {
      expect(maskEmailForDisplay("usedudit@gmail.com")).toBe("us***@gmail.com")
      expect(maskEmailForDisplay("a@dudit.com.br")).toBe("a***@dudit.com.br")
    })
  })

  describe("email templates HTML escaping", () => {
    it("escapes user-supplied reason and store name in OTP and partner templates", () => {
      const otpHtml = getSuperAdminRefundOtpEmailHtml({
        code: "123456",
        expirationMinutes: 10,
        returnCode: "DVL-ABC123",
        orderNumber: "1042",
        storeName: 'Loja <script>alert("xss")</script>',
        customerName: "João",
        mpPaymentId: "999888777",
        refundType: "partial",
        amount: 89.9,
        reason: 'Produto com defeito <img src=x onerror=alert(1)>',
        adminEmail: "admin@dudit.com.br",
        ipAddress: "127.0.0.1",
      })

      expect(otpHtml).toContain("123456")
      expect(otpHtml).not.toContain("<script>")
      expect(otpHtml).not.toContain("<img src=x")
      expect(otpHtml).toContain("&lt;script&gt;")

      const otpText = getSuperAdminRefundOtpEmailText({
        code: "123456",
        expirationMinutes: 10,
        returnCode: "DVL-ABC123",
        orderNumber: "1042",
        storeName: "Loja Teste",
        customerName: "João",
        mpPaymentId: "999888777",
        refundType: "full",
        amount: 89.9,
        reason: "Defeito comprovado em vídeo",
        adminEmail: "admin@dudit.com.br",
        ipAddress: "127.0.0.1",
      })
      expect(otpText).toContain("123456")
      expect(otpText).toContain("DVL-ABC123")

      const partnerHtml = getPartnerDuditRefundEmailHtml({
        recipientName: "Maria Silva",
        storeName: "<b>Loja X</b>",
        returnCode: "DVL-ABC123",
        orderNumber: "1042",
        customerName: "João",
        refundType: "full",
        amount: 199.9,
        reason: "Vendedor recusou mesmo com provas reais.",
        mpPaymentId: "999888777",
        mpRefundId: "555444333",
        mpStatus: "approved",
        executedAt: "2026-12-17T15:00:00.000Z",
        returnUrl: "https://dudit.com.br/erp/devolucoes?view=123",
      })
      expect(partnerHtml).not.toContain("<b>Loja X</b>")
      expect(partnerHtml).toContain("555444333")
      expect(partnerHtml).toContain("DVL-ABC123")

      const partnerText = getPartnerDuditRefundEmailText({
        recipientName: "Maria Silva",
        storeName: "Loja X",
        returnCode: "DVL-ABC123",
        orderNumber: "1042",
        customerName: "João",
        refundType: "partial",
        amount: 50,
        reason: "Item faltante comprovado.",
        mpPaymentId: "999888777",
        mpRefundId: "555444333",
        mpStatus: "in_process",
        executedAt: "2026-12-17T15:00:00.000Z",
        returnUrl: "https://dudit.com.br/erp/devolucoes?view=123",
      })
      expect(partnerText).toContain("555444333")
      expect(partnerText).toContain("Pix/Banco Central")
    })
  })
})
