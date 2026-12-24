import { sid, j } from "./config.mjs"
import { upsert } from "./db.mjs"
import { SERVICES, videoForService } from "./data-services.mjs"

export async function seedServices(client, ctx) {
  const { partnerIds, serviceCatId, storeIds, productCatId, productIdBySku } = ctx
  const serviceIdBySku = {}
  const serviceRows = {}

  for (let idx = 0; idx < SERVICES.length; idx++) {
    const s = SERVICES[idx]
    const partnerId = partnerIds[s.partner]
    const storeId = storeIds[s.store]
    if (!storeId) throw new Error(`Loja não encontrada para serviço ${s.sku}: ${s.store}`)
    const id = sid(`service:${s.sku}`)
    serviceIdBySku[s.sku] = id
    serviceRows[s.sku] = { id, partnerId, storeId, name: s.name, price: s.price }

    const video = videoForService(s, idx)
    const t = s.travel || {}

    const row = {
      id,
      partner_id: partnerId,
      store_id: storeId,
      name: s.name,
      description: s.desc,
      price: s.price,
      promotional_price: s.promo ?? null,
      cost_price: s.cost,
      sku: s.sku,
      unit: "Serviço",
      duration_minutes: s.duration,
      buffer_minutes: s.buffer ?? 0,
      price_type: s.price_type,
      billing_unit: s.billing_unit,
      category_id: serviceCatId[`${s.partner}:${s.scat}`],
      marketplace_category_id: s.mcat,
      status: "ativo",
      show_in_marketplace: true,
      show_price_in_store: true,
      moderation_status: "approved",
      fulfillment_modes: s.modes,
      payment_requirement: s.payment,
      tags: j(s.tags),
      images: j(s.images),
      technical_details: j(s.specs || {}),
      recurrence_interval_value: s.recurrence?.value ?? null,
      recurrence_interval_unit: s.recurrence?.unit ?? "Meses",
      service_max_km: t.max_km ?? null,
      service_travel_fee_mode: t.mode ?? "free",
      service_free_travel_km: t.free_km ?? 0,
      service_travel_flat_fee: t.flat ?? 0,
      service_travel_per_km: t.per_km ?? 0,
      service_enforce_area: Boolean(t.enforce),
      ...video,
    }

    await upsert(client, "services", row, ["id"])

    if (idx % 3 === 0) {
      await upsert(
        client,
        "service_fiscal_profiles",
        {
          service_id: id,
          c_trib_nac: "010701",
          iss_rate: 5,
          cst_ibs_cbs: "000",
        },
        ["service_id"]
      )
    }
  }

  return { serviceIdBySku, serviceRows }
}
