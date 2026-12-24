import { sid, j } from "./config.mjs"
import { upsert } from "./db.mjs"
import { IMG } from "./config.mjs"

const PLANS = [
  {
    key: "dudit-casa",
    partner: "dudit",
    store: "dudit",
    name: "Clube Casa Prática",
    description: "Receba mensalmente itens essenciais para casa com condições exclusivas de assinante.",
    frequency: "monthly", interval: 1, shipping_mode: "flat", shipping_flat_amount: 15,
    credit_policy: "end_of_cycle", credit_days: null,
    fulfillment: ["delivery", "pickup", "shipping"],
    images: [IMG.produto("Casa-e-utilidades")],
    items: [
      { type: "product", sku: "CSA-005", qty: 2 },
      { type: "product", sku: "CSA-004", qty: 1 },
      { type: "service", sku: "SRV-DUD-004", qty: 1, duration: 120 },
    ],
  },
  {
    key: "dudit-moda",
    partner: "dudit",
    store: "dudit-outlet",
    name: "Clube Dudit Wear",
    description: "Moda esportiva e consultoria de estilo todo mês no Clube Dudit Wear.",
    frequency: "monthly", interval: 1, shipping_mode: "included", shipping_flat_amount: 0,
    credit_policy: "fixed_days", credit_days: 30,
    fulfillment: ["delivery", "pickup"],
    images: [IMG.produto("Moda-e-beleza")],
    items: [
      { type: "product", sku: "DUD-MODA-001", variantSku: "DUD-MODA-001-M", qty: 1 },
      { type: "service", sku: "SRV-DUD-006", qty: 1, duration: 60 },
    ],
  },
  {
    key: "dudit-aulas",
    partner: "dudit",
    store: "dudit",
    name: "Aulas de Pintura Semanal",
    description: "Duas aulas de pintura em tecido por semana, turma reduzida.",
    frequency: "weekly", interval: 1, weekdays: [2, 4], shipping_mode: "included", shipping_flat_amount: 0,
    credit_policy: "end_of_cycle", credit_days: null,
    fulfillment: ["pickup"],
    images: [IMG.servico("Aulas-e-treinamentos")],
    items: [{ type: "service", sku: "SRV-DUD-003", qty: 1, duration: 60, preferred_time: "19:00" }],
  },
  {
    key: "jonas-tech",
    partner: "jonas",
    store: "jonas",
    name: "TechCare Mensal",
    description: "Manutenção preventiva do seu notebook e acessórios selecionados todo mês.",
    frequency: "monthly", interval: 1, shipping_mode: "quote", shipping_flat_amount: 0,
    credit_policy: "end_of_cycle", credit_days: null,
    fulfillment: ["delivery", "pickup", "shipping"],
    images: [IMG.servico("Tecnologia")],
    items: [
      { type: "service", sku: "SRV-JNS-001", qty: 1, duration: 90 },
      { type: "product", sku: "JNS-TECH-003", qty: 1 },
    ],
  },
  {
    key: "jonas-auto",
    partner: "jonas",
    store: "jonas-auto",
    name: "Clube Auto Center",
    description: "Revisão trimestral e instalação de acessórios com prioridade no agendamento.",
    frequency: "monthly", interval: 3, shipping_mode: "flat", shipping_flat_amount: 25,
    credit_policy: "never", credit_days: null,
    fulfillment: ["delivery", "pickup"],
    images: [IMG.produto("Auto-e-moto")],
    items: [
      { type: "service", sku: "SRV-JNS-003", qty: 1, duration: 120 },
      { type: "service", sku: "SRV-JNS-004", qty: 1, duration: 90 },
    ],
  },
  {
    key: "aroma-ritual",
    partner: "aroma",
    store: "aroma",
    name: "Ritual Aroma Mensal",
    description: "Um ritual completo de bem-estar com velas, óleos e massagem relaxante.",
    frequency: "monthly", interval: 1, shipping_mode: "flat", shipping_flat_amount: 12.9,
    credit_policy: "fixed_days", credit_days: 45,
    fulfillment: ["delivery", "pickup", "shipping"],
    images: [IMG.servico("Beleza-e-estetica")],
    items: [
      { type: "product", sku: "ARO-003", variantSku: "ARO-003-LAV", qty: 2 },
      { type: "product", sku: "ARO-002", qty: 1 },
      { type: "service", sku: "SRV-ARO-001", qty: 1, duration: 60 },
    ],
  },
  {
    key: "techfix-care",
    partner: "techfix",
    store: "techfix",
    name: "TechFix Proteção",
    description: "Suporte de rede e carregador turbo com desconto de assinante.",
    frequency: "monthly", interval: 1, shipping_mode: "included", shipping_flat_amount: 0,
    credit_policy: "end_of_cycle", credit_days: null,
    fulfillment: ["delivery", "pickup"],
    images: [IMG.servico("Assitencia-tecnica")],
    items: [
      { type: "service", sku: "SRV-TFX-002", qty: 1, duration: 120 },
      { type: "product", sku: "TFX-002", qty: 1 },
    ],
  },
  {
    key: "atelier-clube",
    partner: "atelier",
    store: "atelier",
    name: "Clube Atelier Bella",
    description: "Acessórios autorais e ajustes de costura todo mês para assinantes.",
    frequency: "monthly", interval: 1, shipping_mode: "included", shipping_flat_amount: 0,
    credit_policy: "fixed_days", credit_days: 60,
    fulfillment: ["delivery", "pickup"],
    images: [IMG.produto("Moda-e-beleza")],
    items: [
      { type: "product", sku: "ATL-003", qty: 1 },
      { type: "service", sku: "SRV-ATL-001", qty: 1, duration: 45 },
    ],
  },
]

const SUBS = [
  { key: "dudit-casa-ana", partner: "dudit", store: "dudit", buyer: "ana", plan: "dudit-casa", status: "active", delivery: "delivery", source: "flat", shipping: 15, next: "2027-01-10T15:00:00Z", started: "2026-10-10T12:00:00Z", channel: "online_storefront" },
  { key: "dudit-moda-bruno", partner: "dudit", store: "dudit-outlet", buyer: "bruno", plan: "dudit-moda", status: "active", delivery: "pickup", source: "pickup", shipping: 0, next: "2027-01-05T14:00:00Z", started: "2026-11-05T12:00:00Z", channel: "online_storefront" },
  { key: "dudit-aulas-carla", partner: "dudit", store: "dudit", buyer: "carla", plan: "dudit-aulas", status: "paused", delivery: "pickup", source: "pickup", shipping: 0, next: "2027-01-14T22:00:00Z", started: "2026-09-14T12:00:00Z", paused_at: "2026-12-01T12:00:00Z", channel: "booking" },
  { key: "dudit-casa-diego", partner: "dudit", store: "dudit", buyer: "diego", plan: "dudit-casa", status: "past_due", delivery: "delivery", source: "flat", shipping: 15, next: "2026-12-20T15:00:00Z", started: "2026-08-20T12:00:00Z", channel: "online_storefront" },
  { key: "jonas-tech-ana", partner: "jonas", store: "jonas", buyer: "ana", plan: "jonas-tech", status: "active", delivery: "delivery", source: "quote_carrier", shipping: 34.9, next: "2027-01-12T14:00:00Z", started: "2026-10-12T12:00:00Z", channel: "online_storefront" },
  { key: "jonas-auto-bruno", partner: "jonas", store: "jonas-auto", buyer: "bruno", plan: "jonas-auto", status: "active", delivery: "pickup", source: "pickup", shipping: 0, next: "2027-02-08T13:00:00Z", started: "2026-11-08T12:00:00Z", channel: "booking" },
  { key: "jonas-tech-carla", partner: "jonas", store: "jonas", buyer: "carla", plan: "jonas-tech", status: "paused", delivery: "pickup", source: "pickup", shipping: 0, next: "2027-01-20T14:00:00Z", started: "2026-07-20T12:00:00Z", paused_at: "2026-12-05T12:00:00Z", channel: "online_storefront" },
  { key: "aroma-ritual-ana", partner: "aroma", store: "aroma", buyer: "ana", plan: "aroma-ritual", status: "active", delivery: "delivery", source: "flat", shipping: 12.9, next: "2027-01-08T14:00:00Z", started: "2026-10-08T12:00:00Z", channel: "online_storefront" },
  { key: "aroma-ritual-bruno", partner: "aroma", store: "aroma", buyer: "bruno", plan: "aroma-ritual", status: "active", delivery: "pickup", source: "pickup", shipping: 0, next: "2027-01-09T14:00:00Z", started: "2026-11-09T12:00:00Z", channel: "online_storefront" },
  { key: "aroma-ritual-carla", partner: "aroma", store: "aroma", buyer: "carla", plan: "aroma-ritual", status: "active", delivery: "delivery", source: "flat", shipping: 12.9, next: "2027-01-15T14:00:00Z", started: "2026-09-15T12:00:00Z", channel: "booking" },
  { key: "techfix-care-ana", partner: "techfix", store: "techfix", buyer: "ana", plan: "techfix-care", status: "active", delivery: "pickup", source: "pickup", shipping: 0, next: "2027-01-11T14:00:00Z", started: "2026-11-11T12:00:00Z", channel: "online_storefront" },
  { key: "techfix-care-diego", partner: "techfix", store: "techfix", buyer: "diego", plan: "techfix-care", status: "pending", delivery: "delivery", source: "included", shipping: 0, next: "2027-01-18T14:00:00Z", started: "2026-12-18T12:00:00Z", channel: "online_storefront" },
  { key: "atelier-clube-carla", partner: "atelier", store: "atelier", buyer: "carla", plan: "atelier-clube", status: "active", delivery: "delivery", source: "included", shipping: 0, next: "2027-01-07T13:00:00Z", started: "2026-10-07T12:00:00Z", channel: "online_storefront" },
  { key: "atelier-clube-ana", partner: "atelier", store: "atelier", buyer: "ana", plan: "atelier-clube", status: "active", delivery: "pickup", source: "pickup", shipping: 0, next: "2027-01-13T13:00:00Z", started: "2026-11-13T12:00:00Z", channel: "online_storefront" },
]

function addressText(a) {
  if (!a) return ""
  const comp = a.complement ? `, ${a.complement}` : ""
  return `${a.street}, ${a.number}${comp} - ${a.neighborhood}, ${a.city}/${a.state} - ${a.zip_code}`
}

export async function seedRecurring(client, ctx) {
  const { partnerIds, storeIds, customerIds, productIdBySku, serviceIdBySku } = ctx
  const planIds = {}

  for (const p of PLANS) {
    const pk = p.partner
    const planId = sid(`recurring_plan:${p.key}`)
    planIds[p.key] = planId
    await upsert(
      client,
      "recurring_plans",
      {
        id: planId,
        partner_id: partnerIds[pk],
        store_id: storeIds[p.store],
        name: p.name,
        description: p.description,
        status: "active",
        frequency_type: p.frequency,
        frequency_interval: p.interval,
        weekdays: p.weekdays || null,
        start_date: "2026-01-01T12:00:00Z",
        end_date: null,
        show_in_marketplace: true,
        images: j(p.images),
        billing_mode: "manual",
        credit_expiration_policy: p.credit_policy,
        credit_expiration_days: p.credit_days,
        shipping_mode: p.shipping_mode,
        shipping_flat_amount: p.shipping_flat_amount,
        fulfillment_modes: p.fulfillment,
        moderation_status: "approved",
      },
      ["id"]
    )

    for (let i = 0; i < p.items.length; i++) {
      const it = p.items[i]
      const isProduct = it.type === "product"
      await upsert(
        client,
        "recurring_plan_items",
        {
          id: sid(`recurring_plan_item:${p.key}:${i}`),
          plan_id: planId,
          item_type: it.type,
          product_id: isProduct ? productIdBySku[it.sku] : null,
          variant_id: it.variantSku ? sid(`variant:${it.variantSku}`) : null,
          service_id: isProduct ? null : serviceIdBySku[it.sku],
          quantity: it.qty,
          unit_price: null,
          preferred_time: it.preferred_time || null,
          duration_minutes: it.duration || null,
          sort_order: i,
        },
        ["id"]
      )
    }
  }

  for (const s of SUBS) {
    const customerId = customerIds[`${s.partner}:${s.buyer}`]
    if (!customerId) throw new Error(`Cliente não encontrado para assinatura ${s.key}`)
    const addrRes = await client.query(
      "select zip_code, street, number, complement, neighborhood, city, state from addresses where customer_id = $1 order by is_default desc nulls last limit 1",
      [customerId]
    )
    const addr = addrRes.rows[0]
    await upsert(
      client,
      "recurring_subscriptions",
      {
        id: sid(`recurring_subscription:${s.key}`),
        partner_id: partnerIds[s.partner],
        store_id: storeIds[s.store],
        customer_id: customerId,
        recurring_plan_id: planIds[s.plan],
        status: s.status,
        next_execution_at: s.next,
        started_at: s.started,
        paused_at: s.paused_at || null,
        cancelled_at: null,
        delivery_type: s.delivery,
        delivery_address: addr ? addressText(addr) : null,
        notes: "Assinatura de demonstração para testes de ponta a ponta.",
        sales_channel: s.channel,
        billing_mode: "manual",
        shipping_source: s.source,
        shipping_amount: s.shipping,
      },
      ["id"]
    )
  }

  return { planIds }
}
