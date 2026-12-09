/**
 * Resolve o horário real de cada etapa da timeline do pedido.
 *
 * O `orders.updated_at` muda a cada edição do pedido (inclusive observações,
 * financeiro, etc.), então usá-lo para todas as etapas fazia todas as bolinhas
 * mostrarem o mesmo horário. Aqui priorizamos o evento real no histórico
 * (audit_logs) e, quando ele não existe, os campos dedicados do pedido.
 */

export type OrderTimelineStage =
  | "paid"
  | "preparing"
  | "sent"
  | "pickup"
  | "delivered"
  | "failed"
  | "cancelled";

export interface OrderStatusTimestamps {
  paid: string | null;
  preparing: string | null;
  sent: string | null;
  pickup: string | null;
  delivered: string | null;
  failed: string | null;
  cancelled: string | null;
}

const EMPTY_TIMESTAMPS: OrderStatusTimestamps = {
  paid: null,
  preparing: null,
  sent: null,
  pickup: null,
  delivered: null,
  failed: null,
  cancelled: null,
};

const normalizeToken = (value: unknown): string =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const toIso = (value: unknown): string | null => {
  if (!value || typeof value !== "string") return null;
  const timestamp = new Date(value).getTime();
  return Number.isFinite(timestamp) ? value : null;
};

const earliest = (...values: Array<string | null | undefined>): string | null => {
  const valid = values
    .map(toIso)
    .filter((value): value is string => Boolean(value));
  if (valid.length === 0) return null;
  return valid.reduce((current, candidate) =>
    new Date(candidate).getTime() < new Date(current).getTime()
      ? candidate
      : current,
  );
};

const getChangeLines = (entry: any): string =>
  (Array.isArray(entry?.change_lines) ? entry.change_lines : [])
    .map(normalizeToken)
    .join(" | ");

/**
 * Classifica uma entrada do histórico em uma etapa da timeline.
 * Retorna `null` quando o evento não representa uma mudança de etapa.
 */
export function classifyOrderTimelineEntry(
  entry: any,
): OrderTimelineStage | null {
  if (!entry) return null;

  const metadata = entry?.metadata || {};
  const entryType = normalizeToken(
    entry?.entry_type ?? entry?.action_type ?? entry?.actionType,
  );
  const statusScope = normalizeToken(
    metadata?.statusScope ?? metadata?.status_scope,
  );
  const rawStatus = normalizeToken(
    metadata?.newStatus ??
      metadata?.new_status ??
      metadata?.driver_status ??
      metadata?.status,
  );
  const lines = getChangeLines(entry);

  // Cancelamento (do pedido ou de pagamento/entrega) é terminal.
  if (
    entryType === "cancelled" ||
    entryType === "canceled" ||
    rawStatus.includes("cancelad") ||
    lines.includes("cancelou o pedido")
  ) {
    return "cancelled";
  }

  // Pagamento
  if (
    statusScope === "payment" ||
    entryType === "payment_status" ||
    entryType.includes("payment") ||
    entryType === "deposit_paid"
  ) {
    const isNegativePaidStatus =
      rawStatus.includes("aguardando") ||
      rawStatus.includes("pendente") ||
      rawStatus.includes("nao pago") ||
      rawStatus.includes("processando") ||
      rawStatus.includes("analise");

    if (
      (rawStatus.includes("pago") && !isNegativePaidStatus) ||
      lines.includes("pedido totalmente pago") ||
      lines.includes("pagamento aprovado") ||
      lines.includes("recebido r$")
    ) {
      return "paid";
    }
  }

  // Entrega / envio
  if (
    statusScope === "delivery" ||
    statusScope === "carrier" ||
    entryType === "delivery_status" ||
    entryType.startsWith("delivery_") ||
    entryType === "single_order_delivered"
  ) {
    if (
      rawStatus === "delivered" ||
      rawStatus === "entregue" ||
      rawStatus === "pedido entregue" ||
      rawStatus === "retirado" ||
      rawStatus === "pedido retirado" ||
      (rawStatus.includes("entregue") &&
        !rawStatus.includes("nao entregue") &&
        !rawStatus.includes("falha"))
    ) {
      return "delivered";
    }

    if (
      rawStatus === "failed" ||
      rawStatus === "delivery_failed" ||
      rawStatus.includes("falha") ||
      rawStatus.includes("nao entregue") ||
      entryType.includes("failed")
    ) {
      return "failed";
    }

    if (
      rawStatus === "pickup_available" ||
      rawStatus.includes("pronto para retirada") ||
      (rawStatus.includes("disponivel") && rawStatus.includes("retirada"))
    ) {
      return "pickup";
    }

    if (
      rawStatus === "sent" ||
      rawStatus === "out_for_delivery" ||
      rawStatus === "in_transit" ||
      rawStatus === "shipped" ||
      rawStatus.includes("saiu para entrega") ||
      rawStatus.includes("em rota de entrega") ||
      rawStatus.includes("transito") ||
      rawStatus.includes("enviado") ||
      rawStatus.includes("postado") ||
      entryType.includes("out_for_delivery")
    ) {
      return "sent";
    }

    if (
      rawStatus === "preparing" ||
      rawStatus === "accepted" ||
      rawStatus === "picked_up" ||
      rawStatus.includes("prepar") ||
      entryType.includes("picked_up") ||
      entryType.includes("accepted") ||
      entryType.includes("driver_assigned")
    ) {
      return "preparing";
    }
  }

  // Fallback pelas linhas já humanizadas (eventos antigos sem metadata).
  if (lines.includes("pedido entregue") || lines.includes("pedido retirado")) {
    return "delivered";
  }
  if (
    lines.includes("falha na entrega") ||
    lines.includes("tentativa de entrega nao realizada")
  ) {
    return "failed";
  }
  if (lines.includes("pronto para retirada")) return "pickup";
  if (
    lines.includes("saiu para entrega") ||
    lines.includes("pedido enviado para entrega")
  ) {
    return "sent";
  }
  if (
    lines.includes("pedido em preparacao") ||
    lines.includes("em preparo")
  ) {
    return "preparing";
  }

  return null;
}

/**
 * Monta o mapa de horários por etapa usando o histórico do pedido e os
 * campos de data dedicados do próprio pedido como fallback.
 */
export function resolveOrderStatusTimestamps(
  order: any,
  historyEntries: any[] = [],
): OrderStatusTimestamps {
  const timestamps: OrderStatusTimestamps = { ...EMPTY_TIMESTAMPS };

  for (const entry of historyEntries || []) {
    const stage = classifyOrderTimelineEntry(entry);
    if (!stage) continue;
    const createdAt = toIso(entry?.created_at ?? entry?.createdAt);
    if (!createdAt) continue;
    timestamps[stage] = earliest(timestamps[stage], createdAt);
  }

  const shipments = Array.isArray(order?.order_shipments)
    ? order.order_shipments.filter(
        (shipment: any) => shipment && shipment.kind !== "return",
      )
    : [];
  const outboundShipment = shipments[0] || null;

  timestamps.paid = earliest(
    timestamps.paid,
    toIso(order?.paid_at),
    toIso(order?.mp_date_approved),
  );

  timestamps.sent = earliest(
    timestamps.sent,
    toIso(order?.delivery_departure_at),
    toIso(outboundShipment?.paid_at),
  );

  timestamps.delivered = earliest(
    timestamps.delivered,
    toIso(order?.delivery_completed_at),
    toIso(order?.buyer_confirmed_delivery_at),
    toIso(order?.driver_confirmed_delivery_at),
    toIso(outboundShipment?.delivered_at),
  );

  timestamps.cancelled = earliest(
    timestamps.cancelled,
    toIso(order?.cancelled_at),
    order?.situation === "cancelled" ? toIso(order?.updated_at) : null,
  );

  // Último recurso para pedidos antigos sem histórico: usa o updated_at apenas
  // para a etapa ATUAL. Assim não repetimos o mesmo horário em todas as etapas.
  const currentDeliveryStatus = normalizeToken(order?.delivery_status);
  const currentStageFallback = toIso(order?.updated_at);
  if (currentStageFallback) {
    if (currentDeliveryStatus === "preparing" && !timestamps.preparing) {
      timestamps.preparing = currentStageFallback;
    }
    if (currentDeliveryStatus === "sent" && !timestamps.sent) {
      timestamps.sent = currentStageFallback;
    }
    if (currentDeliveryStatus === "pickup_available" && !timestamps.pickup) {
      timestamps.pickup = currentStageFallback;
    }
    if (currentDeliveryStatus === "delivered" && !timestamps.delivered) {
      timestamps.delivered = currentStageFallback;
    }
    if (currentDeliveryStatus === "delivery_failed" && !timestamps.failed) {
      timestamps.failed = currentStageFallback;
    }
  }

  return timestamps;
}
