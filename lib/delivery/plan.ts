export type DeliveryPlanCapability = {
  planSlug: string
  deliveryEnabled: boolean
  advancedEnabled: boolean
  /** Atendimento a domicílio de serviços (raio + taxa de deslocamento). */
  serviceAttendanceEnabled: boolean
  /** Frete nacional por transportadora (SuperFrete). */
  carrierEnabled: boolean
  /** Delivery liberado por add-on logístico (Pacote Venda Online / Frete Nacional). */
  addonUnlocked: boolean
}

export function resolveDeliveryPlanCapability(planSlug: string): DeliveryPlanCapability {
  const normalized = String(planSlug || "free").toLowerCase()
  if (normalized === "crescer") {
    return {
      planSlug: normalized,
      deliveryEnabled: true,
      advancedEnabled: false,
      serviceAttendanceEnabled: true,
      carrierEnabled: false,
      addonUnlocked: false,
    }
  }
  if (normalized === "escalar") {
    return {
      planSlug: normalized,
      deliveryEnabled: true,
      advancedEnabled: true,
      serviceAttendanceEnabled: true,
      carrierEnabled: true,
      addonUnlocked: false,
    }
  }
  // Default to free if unknown
  return {
    planSlug: "free",
    deliveryEnabled: false,
    advancedEnabled: false,
    serviceAttendanceEnabled: false,
    carrierEnabled: false,
    addonUnlocked: false,
  }
}

/**
 * Combina as capacidades do plano com o acesso a add-ons logísticos
 * (Pacote Venda Online no Começar e Frete Nacional no Crescer).
 *
 * O add-on libera delivery local, atendimento a domicílio de serviços e frete
 * por transportadora, mas NÃO libera os recursos exclusivos do Escalar
 * (km adicional, distância máxima e regras por horário).
 */
export function applyDeliveryAddonAccess(
  base: DeliveryPlanCapability,
  addonAccess: boolean,
): DeliveryPlanCapability {
  const carrierEnabled = base.carrierEnabled || addonAccess
  return {
    ...base,
    deliveryEnabled: base.deliveryEnabled || carrierEnabled,
    serviceAttendanceEnabled: base.serviceAttendanceEnabled || carrierEnabled,
    carrierEnabled,
    addonUnlocked: !base.deliveryEnabled && carrierEnabled,
  }
}
