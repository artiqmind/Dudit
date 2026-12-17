import { describe, expect, it } from "vitest"
import {
  formatMpDisconnectBlockedReason,
  getMercadoPagoDisconnectLockStatus,
} from "./mercadopago-disconnect-guard"

function createMockSupabase(options: {
  returnsResult: { data: any; error: any }
  reportsResult?: { data: any; error: any }
}) {
  return {
    from(table: string) {
      if (table === "return_requests") {
        const chain: any = {
          select: () => chain,
          eq: () => chain,
          is: () => chain,
          or: () => chain,
          order: () => chain,
          limit: () => Promise.resolve(options.returnsResult),
        }
        return chain
      }
      if (table === "reports") {
        const chain: any = {
          select: () => chain,
          in: () => Promise.resolve(options.reportsResult || { data: [], error: null }),
        }
        return chain
      }
      throw new Error(`Unexpected table: ${table}`)
    },
  } as any
}

describe("mercadopago-disconnect-guard", () => {
  it("allows disconnect when there are no active reported/escalated disputes", async () => {
    const supabase = createMockSupabase({
      returnsResult: { data: [], error: null },
    })
    const status = await getMercadoPagoDisconnectLockStatus(supabase, "partner-1")

    expect(status.blocked).toBe(false)
    expect(status.count).toBe(0)
    expect(status.disputes).toEqual([])
    expect(status.reason).toBeNull()
  })

  it("blocks disconnect when seller REJECTED a return and buyer's Dudit report is still pending", async () => {
    const supabase = createMockSupabase({
      returnsResult: {
        data: [
          {
            id: "abcdef12-3456-7890-abcd-ef1234567890",
            order_number_snapshot: "1055",
            status: "REJECTED",
            reported_to_dudit_at: "2026-12-17T10:00:00.000Z",
            dudit_report_id: "rep-1",
            created_at: "2026-12-16T10:00:00.000Z",
          },
        ],
        error: null,
      },
      reportsResult: {
        data: [{ id: "rep-1", status: "pending" }],
        error: null,
      },
    })

    const status = await getMercadoPagoDisconnectLockStatus(supabase, "partner-1")
    expect(status.blocked).toBe(true)
    expect(status.count).toBe(1)
    expect(status.disputes[0].returnCode).toBe("DVL-ABCDEF")
    expect(status.reason).toContain("DVL-ABCDEF")
    expect(status.reason).toContain("Cláusula 6.3.3")
  })

  it("unlocks disconnect when the linked Dudit report was dismissed/closed", async () => {
    const supabase = createMockSupabase({
      returnsResult: {
        data: [
          {
            id: "abcdef12-3456-7890-abcd-ef1234567890",
            order_number_snapshot: "1055",
            status: "REJECTED",
            reported_to_dudit_at: "2026-12-17T10:00:00.000Z",
            dudit_report_id: "rep-1",
            created_at: "2026-12-16T10:00:00.000Z",
          },
        ],
        error: null,
      },
      reportsResult: {
        data: [{ id: "rep-1", status: "dismissed" }],
        error: null,
      },
    })

    const status = await getMercadoPagoDisconnectLockStatus(supabase, "partner-1")
    expect(status.blocked).toBe(false)
    expect(status.count).toBe(0)
  })

  it("blocks disconnect when status is ESCALATED even without a report row", async () => {
    const supabase = createMockSupabase({
      returnsResult: {
        data: [
          {
            id: "12345678-3456-7890-abcd-ef1234567890",
            order_number_snapshot: "2099",
            status: "ESCALATED",
            reported_to_dudit_at: null,
            dudit_report_id: null,
            created_at: "2026-12-16T10:00:00.000Z",
          },
        ],
        error: null,
      },
    })

    const status = await getMercadoPagoDisconnectLockStatus(supabase, "partner-1")
    expect(status.blocked).toBe(true)
    expect(status.count).toBe(1)
    expect(status.disputes[0].returnCode).toBe("DVL-123456")
  })

  it("fails closed when the database check errors", async () => {
    const supabase = createMockSupabase({
      returnsResult: { data: null, error: { message: "connection timeout" } },
    })

    const status = await getMercadoPagoDisconnectLockStatus(supabase, "partner-1")
    expect(status.blocked).toBe(true)
    expect(status.reason).toContain("Não foi possível verificar")
  })

  it("formats plural message with overflow count when more than 3 disputes exist", () => {
    const msg = formatMpDisconnectBlockedReason(5, [
      { returnCode: "DVL-111111" },
      { returnCode: "DVL-222222" },
      { returnCode: "DVL-333333" },
      { returnCode: "DVL-444444" },
    ])
    expect(msg).toContain("5 solicitações")
    expect(msg).toContain("DVL-111111, DVL-222222, DVL-333333 e mais 2")
  })
})
