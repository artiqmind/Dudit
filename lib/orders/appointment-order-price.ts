export type AppointmentOrderPriceAppointment = {
  order_item_id?: string | null
  service_id?: string | null
  service_name?: string | null
}

export type AppointmentOrderPriceService = {
  id?: string | null
  name?: string | null
  price?: number | null
}

export type AppointmentOrderPriceOrderItem = {
  id?: string | null
  product_id?: string | null
  product_name?: string | null
  service_id?: string | null
  line_type?: string | null
  product_price?: number | null
  subtotal?: number | null
  quantity?: number | null
  is_gift?: boolean | null
  sort_order?: number | null
}

type ServiceRef = {
  id?: string | null
  name?: string | null
}

function roundMoney(value: number): number {
  return Math.round(Number(value || 0) * 100) / 100
}

function normalizeText(value: unknown): string {
  return String(value ?? "").trim().toLowerCase()
}

function splitServiceNames(value?: string | null): string[] {
  return String(value ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean)
}

function isServiceOrderItem(item: AppointmentOrderPriceOrderItem): boolean {
  if (!item || item.is_gift === true) return false
  if (item.product_id) return false
  const lineType = normalizeText(item.line_type)
  if (lineType === "product" || lineType === "subscription") return false
  return (
    lineType === "service_booking" ||
    lineType === "service" ||
    Boolean(item.service_id) ||
    !lineType
  )
}

function getServiceRefs(
  appointment: AppointmentOrderPriceAppointment,
  services?: AppointmentOrderPriceService[] | null,
): ServiceRef[] {
  if (Array.isArray(services) && services.length > 0) {
    return services
      .map((service) => ({
        id: service?.id ?? null,
        name: service?.name ?? null,
      }))
      .filter((service) => service.id || service.name)
  }
  return splitServiceNames(appointment?.service_name).map((name) => ({
    id: null,
    name,
  }))
}

function itemMatchesRef(
  item: AppointmentOrderPriceOrderItem,
  ref: ServiceRef,
): boolean {
  if (ref.id && item.service_id && String(item.service_id) === String(ref.id)) {
    return true
  }
  const refName = normalizeText(ref.name)
  if (!refName) return false
  return normalizeText(item.product_name) === refName
}

function matchRefsToItems(
  refs: ServiceRef[],
  candidates: AppointmentOrderPriceOrderItem[],
): AppointmentOrderPriceOrderItem[] | null {
  const remaining = [...candidates]
  const matched: AppointmentOrderPriceOrderItem[] = []

  for (const ref of refs) {
    let matchIndex = -1
    if (ref.id) {
      matchIndex = remaining.findIndex(
        (item) =>
          Boolean(item.service_id) &&
          String(item.service_id) === String(ref.id),
      )
    }
    if (matchIndex < 0) {
      const refName = normalizeText(ref.name)
      matchIndex = refName
        ? remaining.findIndex(
            (item) => normalizeText(item.product_name) === refName,
          )
        : -1
    }
    if (matchIndex < 0) return null
    matched.push(...remaining.splice(matchIndex, 1))
  }

  return matched
}

export function getServiceOrderItemPrice(
  item: AppointmentOrderPriceOrderItem | null | undefined,
): number {
  if (!item) return 0
  const subtotal = Number(item.subtotal)
  if (Number.isFinite(subtotal) && subtotal > 0) {
    return roundMoney(subtotal)
  }
  const quantity = Math.max(1, Number(item.quantity || 1))
  return roundMoney(Number(item.product_price || 0) * quantity)
}

/**
 * Resolve the current service price for an appointment from the service items
 * of its linked order. Used to keep `appointments.price` in sync when an order
 * service price is edited and to allow non-price edits on paid orders whose
 * appointment row still holds an outdated price.
 */
export function resolveAppointmentServicePriceFromOrderItems(params: {
  appointment: AppointmentOrderPriceAppointment
  services?: AppointmentOrderPriceService[] | null
  orderItems?: AppointmentOrderPriceOrderItem[] | null
  allowSingleItemFallback?: boolean
}): number | null {
  const candidates = (params.orderItems || []).filter(isServiceOrderItem)
  if (candidates.length === 0) return null

  const appointment = params.appointment || {}
  const refs = getServiceRefs(appointment, params.services)

  if (appointment.order_item_id) {
    const direct = candidates.find(
      (item) =>
        Boolean(item.id) &&
        String(item.id) === String(appointment.order_item_id),
    )
    if (direct) {
      if (refs.length > 1) {
        const matched = matchRefsToItems(refs, candidates)
        if (matched && matched.length > 1) {
          return roundMoney(
            matched.reduce((sum, item) => sum + getServiceOrderItemPrice(item), 0),
          )
        }
      }
      return getServiceOrderItemPrice(direct)
    }
  }

  if (refs.length > 0) {
    const matched = matchRefsToItems(refs, candidates)
    if (matched) {
      return roundMoney(
        matched.reduce((sum, item) => sum + getServiceOrderItemPrice(item), 0),
      )
    }
  }

  if (
    (params.allowSingleItemFallback ?? true) &&
    candidates.length === 1
  ) {
    return getServiceOrderItemPrice(candidates[0])
  }

  return null
}
