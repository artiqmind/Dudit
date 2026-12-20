import { describe, expect, it } from "vitest"
import { computeEffectiveMpRefundedAmount } from "./sync-external-refunds"

describe("computeEffectiveMpRefundedAmount", () => {
  it("counts in_process Pix refunds from /refunds even when transaction_amount_refunded is still 0", () => {
    const refunded = computeEffectiveMpRefundedAmount({
      transactionAmountRefunded: 0,
      transactionAmount: 500,
      mpRefunds: [
        {
          id: "ref-1",
          amount: 300,
          status: "in_process",
          date_created: "2026-12-20T14:00:00.000Z",
          source: "collector",
        },
      ],
    })
    expect(refunded).toBe(300)
  })

  it("ignores rejected/cancelled refunds and sums approved + in_process", () => {
    const refunded = computeEffectiveMpRefundedAmount({
      transactionAmountRefunded: 100,
      transactionAmount: 500,
      mpRefunds: [
        { id: "r1", amount: 100, status: "approved", date_created: null, source: null },
        { id: "r2", amount: 150, status: "in_process", date_created: null, source: null },
        { id: "r3", amount: 200, status: "rejected", date_created: null, source: null },
      ],
    })
    expect(refunded).toBe(250)
  })

  it("never exceeds the original transaction amount and falls back to transaction_amount_refunded", () => {
    expect(
      computeEffectiveMpRefundedAmount({
        transactionAmountRefunded: 400,
        transactionAmount: 500,
        mpRefunds: [],
      }),
    ).toBe(400)

    expect(
      computeEffectiveMpRefundedAmount({
        transactionAmountRefunded: 500,
        transactionAmount: 500,
        mpRefunds: [
          { id: "r1", amount: 500, status: "approved", date_created: null, source: null },
          { id: "r2", amount: 50, status: "approved", date_created: null, source: null },
        ],
      }),
    ).toBe(500)
  })
})
