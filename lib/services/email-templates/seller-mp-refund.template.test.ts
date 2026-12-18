import { describe, expect, it } from "vitest"
import {
  getSellerRefundOtpEmailHtml,
  getSellerRefundOtpEmailText,
  getCustomerSellerRefundEmailHtml,
  getCustomerSellerRefundEmailText,
} from "./seller-mp-refund.template"

describe("seller-mp-refund SMTP2GO email templates", () => {
  it("renders seller OTP HTML/text with escaped user-supplied fields", () => {
    const params = {
      code: "847291",
      expirationMinutes: 10,
      orderNumber: "PED-1042",
      returnCode: "DVL-ABC123",
      storeName: 'Loja <script>alert("x")</script>',
      customerName: "Maria & João",
      mpPaymentId: "9988776655",
      refundType: "partial" as const,
      amount: 125.5,
      reason: 'Cliente solicitou <img src=x onerror=alert(1)> devolução parcial',
      sellerName: "Carlos Silva",
      sellerEmail: "carlos@loja.com.br",
      ipAddress: "203.0.113.10",
    }

    const html = getSellerRefundOtpEmailHtml(params)
    const text = getSellerRefundOtpEmailText(params)

    expect(html).toContain("847291")
    expect(html).toContain("PED-1042")
    expect(html).toContain("DVL-ABC123")
    expect(html).toContain("Parcial")
    expect(html).not.toContain("<script>")
    expect(html).not.toContain("<img src=x")
    expect(html).toContain("&lt;script&gt;")
    expect(html).toContain("Maria &amp; João")

    expect(text).toContain("847291")
    expect(text).toContain("9988776655")
    expect(text).toContain("203.0.113.10")
  })

  it("renders customer refund email for approved and Pix in_process statuses with HTML escaping", () => {
    const approvedHtml = getCustomerSellerRefundEmailHtml({
      customerName: "Ana Paula",
      storeName: "Loja <b>Teste</b>",
      orderNumber: "PED-2001",
      refundType: "full",
      amount: 250,
      reason: "Produto fora de estoque <script>bad()</script>",
      paymentMethodLabel: "Cartão de crédito (visa)",
      mpPaymentId: "11223344",
      mpRefundId: "55667788",
      mpStatus: "approved",
      executedAt: "2026-12-18T14:30:00.000Z",
      orderUrl: "https://dudit.com.br/pedidos?view=order-1",
    })

    expect(approvedHtml).toContain("Aprovado e estornado via Mercado Pago")
    expect(approvedHtml).toContain("55667788")
    expect(approvedHtml).toContain("PED-2001")
    expect(approvedHtml).not.toContain("<script>")
    expect(approvedHtml).toContain("&lt;b&gt;Teste&lt;/b&gt;")

    const pixInProcessText = getCustomerSellerRefundEmailText({
      customerName: "Ana Paula",
      storeName: "Loja Teste",
      orderNumber: "PED-2002",
      refundType: "partial",
      amount: 50,
      reason: "Estorno parcial combinado",
      paymentMethodLabel: "Pix (Mercado Pago)",
      mpPaymentId: "11223399",
      mpRefundId: "99887711",
      mpStatus: "in_process",
      executedAt: "2026-12-18T14:35:00.000Z",
      orderUrl: "https://dudit.com.br/pedidos?view=order-2",
    })

    expect(pixInProcessText).toContain("Em processamento no Mercado Pago (Pix / Banco Central)")
    expect(pixInProcessText).toContain("99887711")
    expect(pixInProcessText).toContain("https://dudit.com.br/pedidos?view=order-2")
  })
})
