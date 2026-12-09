import { describe, expect, it } from "vitest";
import {
  classifyOrderTimelineEntry,
  resolveOrderStatusTimestamps,
} from "./order-status-timestamps";

describe("classifyOrderTimelineEntry", () => {
  it("classifies payment status entries", () => {
    expect(
      classifyOrderTimelineEntry({
        entry_type: "payment_status",
        metadata: { statusScope: "payment", newStatus: "Pago" },
      }),
    ).toBe("paid");
    expect(
      classifyOrderTimelineEntry({
        entry_type: "payment_status",
        metadata: { statusScope: "payment", newStatus: "Aguardando pagamento" },
      }),
    ).toBeNull();
  });

  it("classifies delivery status entries", () => {
    expect(
      classifyOrderTimelineEntry({
        entry_type: "delivery_status",
        metadata: { statusScope: "delivery", newStatus: "Em preparação" },
      }),
    ).toBe("preparing");
    expect(
      classifyOrderTimelineEntry({
        entry_type: "delivery_status",
        metadata: { statusScope: "delivery", newStatus: "Enviado" },
      }),
    ).toBe("sent");
    expect(
      classifyOrderTimelineEntry({
        entry_type: "delivery_status",
        metadata: { statusScope: "delivery", newStatus: "Pedido entregue" },
      }),
    ).toBe("delivered");
    expect(
      classifyOrderTimelineEntry({
        entry_type: "delivery_status",
        metadata: { statusScope: "delivery", newStatus: "Falha na entrega" },
      }),
    ).toBe("failed");
  });

  it("classifies driver app entries by raw status", () => {
    expect(
      classifyOrderTimelineEntry({
        entry_type: "delivery_status_changed",
        metadata: { driver_status: "out_for_delivery" },
      }),
    ).toBe("sent");
    expect(
      classifyOrderTimelineEntry({
        entry_type: "delivery_status_changed",
        metadata: { driver_status: "delivered" },
      }),
    ).toBe("delivered");
  });

  it("does not treat store pickup as customer delivery", () => {
    expect(
      classifyOrderTimelineEntry({
        entry_type: "delivery_status_changed",
        metadata: { driver_status: "picked_up" },
      }),
    ).toBe("preparing");
    expect(
      classifyOrderTimelineEntry({
        entry_type: "updated",
        change_lines: ["Retirou o pedido na loja."],
        metadata: {},
      }),
    ).toBeNull();
  });
});

describe("resolveOrderStatusTimestamps", () => {
  it("uses the earliest real event for each stage instead of order.updated_at", () => {
    const order = {
      created_at: "2026-12-09T08:46:00.000Z",
      updated_at: "2026-12-09T11:09:00.000Z",
      situation: "paid",
      delivery_status: "delivered",
    };

    const result = resolveOrderStatusTimestamps(order, [
      {
        entry_type: "payment_status",
        metadata: { statusScope: "payment", newStatus: "Pago" },
        created_at: "2026-12-09T08:50:00.000Z",
      },
      {
        entry_type: "delivery_status",
        metadata: { statusScope: "delivery", newStatus: "Em preparação" },
        created_at: "2026-12-09T08:55:00.000Z",
      },
      {
        entry_type: "delivery_status",
        metadata: { statusScope: "delivery", newStatus: "Enviado" },
        created_at: "2026-12-09T09:10:00.000Z",
      },
      {
        entry_type: "delivery_status",
        metadata: { statusScope: "delivery", newStatus: "Pedido entregue" },
        created_at: "2026-12-09T10:30:00.000Z",
      },
      {
        entry_type: "updated",
        metadata: { source: "erp" },
        created_at: "2026-12-09T11:09:00.000Z",
      },
    ]);

    expect(result.paid).toBe("2026-12-09T08:50:00.000Z");
    expect(result.preparing).toBe("2026-12-09T08:55:00.000Z");
    expect(result.sent).toBe("2026-12-09T09:10:00.000Z");
    expect(result.delivered).toBe("2026-12-09T10:30:00.000Z");
  });

  it("falls back to dedicated order fields and never uses updated_at for progress stages", () => {
    const result = resolveOrderStatusTimestamps({
      updated_at: "2026-12-09T11:09:00.000Z",
      paid_at: "2026-12-09T09:00:00.000Z",
      delivery_departure_at: "2026-12-09T09:30:00.000Z",
      delivery_completed_at: "2026-12-09T10:00:00.000Z",
    });

    expect(result.paid).toBe("2026-12-09T09:00:00.000Z");
    expect(result.preparing).toBeNull();
    expect(result.sent).toBe("2026-12-09T09:30:00.000Z");
    expect(result.delivered).toBe("2026-12-09T10:00:00.000Z");
  });

  it("uses updated_at only for the current stage when there is no history", () => {
    const result = resolveOrderStatusTimestamps({
      updated_at: "2026-12-09T11:09:00.000Z",
      delivery_status: "delivered",
    });

    expect(result.delivered).toBe("2026-12-09T11:09:00.000Z");
    expect(result.preparing).toBeNull();
    expect(result.sent).toBeNull();
  });

  it("uses the cancellation timestamp for cancelled orders", () => {
    const result = resolveOrderStatusTimestamps({
      situation: "cancelled",
      cancelled_at: "2026-12-09T12:00:00.000Z",
      updated_at: "2026-12-09T13:00:00.000Z",
    });

    expect(result.cancelled).toBe("2026-12-09T12:00:00.000Z");
  });
});
