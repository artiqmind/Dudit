import { describe, expect, it } from "vitest"
import {
  allocateExistingManualRefundsToLegs,
  extractOrderPaymentLegs,
  shouldCancelOrderAfterRefund,
  validateMultiLegRefundPlan,
  type AvailableOrderRefundLeg,
} from "./seller-order-refund"

describe("seller-order-refund multi-leg helpers", () => {
  it("extracts multiple Mercado Pago legs and manual legs from mixed payment_breakdown", () => {
    const legs = extractOrderPaymentLegs({
      mp_payment_id: "mp-2",
      paid_amount: 850,
      payment_breakdown: [
        {
          method: "Pix",
          provider: "Mercado Pago",
          mpPaymentId: "mp-1",
          mpPaymentMethodId: "pix",
          mpPaymentTypeId: "bank_transfer",
          amount: 200,
          amountReceived: 200,
        },
        {
          method: "Cartão de Crédito",
          provider: "Mercado Pago",
          mpPaymentId: "mp-2",
          mpPaymentMethodId: "visa",
          mpPaymentTypeId: "credit_card",
          amount: 400,
          amountReceived: 400,
        },
        {
          method: "Dinheiro",
          provider: "Manual",
          amount: 250,
          amountReceived: 250,
        },
      ],
    })

    expect(legs).toHaveLength(3)
    expect(legs[0]).toMatchObject({
      legKey: "mp:mp-1",
      kind: "mercadopago",
      mpPaymentId: "mp-1",
      paidAmount: 200,
    })
    expect(legs[1]).toMatchObject({
      legKey: "mp:mp-2",
      kind: "mercadopago",
      mpPaymentId: "mp-2",
      paidAmount: 400,
    })
    expect(legs[2]).toMatchObject({
      legKey: "manual:2",
      kind: "manual",
      mpPaymentId: null,
      paymentMethod: "Dinheiro",
      paidAmount: 250,
    })
  })

  it("allocates prior manual refunds to the exact manual leg without double-counting MP refunds", () => {
    const manualLegs = extractOrderPaymentLegs({
      paid_amount: 350,
      payment_breakdown: [
        { method: "Dinheiro", amount: 250, amountReceived: 250 },
        { method: "Pix Direto", amount: 100, amountReceived: 100 },
      ],
    })

    const map = allocateExistingManualRefundsToLegs(manualLegs, [
      {
        status: "MANUAL",
        amount: 100,
        mp_payment_id: null,
        payment_method: "Dinheiro",
        idempotency_key: "seller-manual-refund:ch-1:manual:0",
      },
      {
        status: "APPROVED",
        amount: 500,
        mp_payment_id: "mp-999",
        payment_method: "Mercado Pago",
      },
      {
        status: "FAILED",
        amount: 50,
        mp_payment_id: null,
        payment_method: "Pix Direto",
      },
      {
        status: "APPROVED",
        amount: 200,
        mp_payment_id: null,
        payment_method: "Mercado Pago",
      },
    ])

    expect(map.get("manual:0")).toBe(100)
    expect(map.get("manual:1")).toBe(0)
  })

  it("validates partial refund on Pix MP (300/500) while leaving Dinheiro untouched", () => {
    const availableLegs: AvailableOrderRefundLeg[] = [
      {
        legKey: "mp:500-pix",
        kind: "mercadopago",
        label: "Pix (Mercado Pago)",
        paymentMethod: "Pix",
        provider: "Mercado Pago",
        mpPaymentId: "500-pix",
        paidAmount: 500,
        alreadyRefundedAmount: 0,
        remainingRefundableAmount: 500,
        eligible: true,
        ineligibleReason: null,
        mpStatus: "approved",
        mpStatusDetail: "accredited",
        mpPaymentMethodId: "pix",
        mpPaymentTypeId: "bank_transfer",
        mpDateApproved: "2026-12-10T10:00:00.000Z",
        daysElapsed: 8,
        daysRemaining: 172,
        within180Days: true,
        financeAccountId: null,
      },
      {
        legKey: "manual:1",
        kind: "manual",
        label: "Dinheiro",
        paymentMethod: "Dinheiro",
        provider: "Manual",
        mpPaymentId: null,
        paidAmount: 250,
        alreadyRefundedAmount: 0,
        remainingRefundableAmount: 250,
        eligible: true,
        ineligibleReason: null,
        mpStatus: null,
        mpStatusDetail: null,
        mpPaymentMethodId: null,
        mpPaymentTypeId: null,
        mpDateApproved: null,
        daysElapsed: null,
        daysRemaining: null,
        within180Days: true,
        financeAccountId: null,
      },
    ]

    const res = validateMultiLegRefundPlan({
      requestedLegs: [
        { legKey: "mp:500-pix", amount: 300 },
        { legKey: "manual:1", amount: 0 },
      ],
      availableLegs,
    })

    expect(res.valid).toBe(true)
    expect(res.totalAmount).toBe(300)
    expect(res.totalMpAmount).toBe(300)
    expect(res.totalManualAmount).toBe(0)
    expect(res.hasMpLegs).toBe(true)
    expect(res.hasManualLegs).toBe(false)
    expect(res.overallRefundType).toBe("partial")
    expect(res.lockedLegs).toHaveLength(1)
    expect(res.lockedLegs[0].refundType).toBe("partial")
  })

  it("rejects amounts exceeding a leg's remaining balance or targeting unknown legs", () => {
    const availableLegs: AvailableOrderRefundLeg[] = [
      {
        legKey: "mp:500-pix",
        kind: "mercadopago",
        label: "Pix (Mercado Pago)",
        paymentMethod: "Pix",
        provider: "Mercado Pago",
        mpPaymentId: "500-pix",
        paidAmount: 500,
        alreadyRefundedAmount: 200,
        remainingRefundableAmount: 300,
        eligible: true,
        ineligibleReason: null,
        mpStatus: "approved",
        mpStatusDetail: "accredited",
        mpPaymentMethodId: "pix",
        mpPaymentTypeId: "bank_transfer",
        mpDateApproved: "2026-12-10T10:00:00.000Z",
        daysElapsed: 8,
        daysRemaining: 172,
        within180Days: true,
        financeAccountId: null,
      },
    ]

    const overRes = validateMultiLegRefundPlan({
      requestedLegs: [{ legKey: "mp:500-pix", amount: 350 }],
      availableLegs,
    })
    expect(overRes.valid).toBe(false)

    const unknownRes = validateMultiLegRefundPlan({
      requestedLegs: [{ legKey: "mp:fake", amount: 10 }],
      availableLegs,
    })
    expect(unknownRes.valid).toBe(false)
  })

  it("only cancels an order automatically when total refunded across ALL methods reaches 100% of total paid", () => {
    // Mixed order: R$ 500 MP + R$ 250 Dinheiro = R$ 750 paid.
    // Refunding 100% of MP (R$ 500) must NOT cancel the order!
    expect(
      shouldCancelOrderAfterRefund({
        totalOrderPaid: 750,
        totalRefundedAcrossOrderAfter: 500,
      }),
    ).toBe(false)

    // Refunding R$ 500 MP + R$ 200 Dinheiro = R$ 700 still leaves R$ 50 -> must NOT cancel
    expect(
      shouldCancelOrderAfterRefund({
        totalOrderPaid: 750,
        totalRefundedAcrossOrderAfter: 700,
      }),
    ).toBe(false)

    // Refunding R$ 500 MP + R$ 250 Dinheiro = R$ 750 -> MUST cancel
    expect(
      shouldCancelOrderAfterRefund({
        totalOrderPaid: 750,
        totalRefundedAcrossOrderAfter: 750,
      }),
    ).toBe(true)
  })
})
