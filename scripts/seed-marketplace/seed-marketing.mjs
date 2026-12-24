import { sid } from "./config.mjs"
import { upsert } from "./db.mjs"

const COUPONS = [
  { partner: "dudit", code: "BEMVINDO10", type: "percentage", value: 10, min: 80, max: 50, scope: "all", combo: false, limit: 500, perCustomer: 1, first: true, start: "2026-01-01T00:00:00Z", end: "2027-12-31T23:59:59Z", customers: "all" },
  { partner: "dudit", code: "CASA15", type: "percentage", value: 15, min: 150, max: 100, scope: "categories", combo: true, limit: 300, perCustomer: 2, start: "2026-11-01T00:00:00Z", end: "2027-03-31T23:59:59Z", categories: ["dudit:Casa e Construção"] },
  { partner: "dudit", code: "PANELAS30", type: "fixed", value: 30, min: 250, max: null, scope: "products", combo: false, limit: 100, perCustomer: 1, products: ["CSA-003", "DUD-KIT-001"] },
  { partner: "dudit", code: "SERVICO20", type: "percentage", value: 20, min: 100, max: 80, scope: "services", combo: true, limit: 200, perCustomer: 2, services: ["SRV-DUD-001", "SRV-DUD-002", "SRV-DUD-005"] },
  { partner: "dudit", code: "FRETEGRATIS", type: "free_shipping", value: null, min: 199, max: null, scope: "all", combo: true, limit: 1000, perCustomer: 3 },
  { partner: "dudit", code: "VIPDUDIT", type: "percentage", value: 25, min: 200, max: 150, scope: "all", combo: false, limit: 50, perCustomer: 5, customers: "specific", customerKeys: ["dudit:ana", "dudit:bruno"] },
  { partner: "dudit", code: "ASSINA10", type: "percentage", value: 10, min: 0, max: 50, scope: "subscriptions", combo: false, limit: 100, perCustomer: 1, plans: ["dudit-casa", "dudit-moda"] },
  { partner: "jonas", code: "TECH10", type: "percentage", value: 10, min: 100, max: 100, scope: "all", combo: true, limit: 400, perCustomer: 2 },
  { partner: "jonas", code: "JNSFRETE", type: "free_shipping", value: null, min: 299, max: null, scope: "all", combo: true, limit: 500, perCustomer: 2 },
  { partner: "jonas", code: "CELULAR50", type: "fixed", value: 50, min: 1500, max: null, scope: "products", combo: false, limit: 60, perCustomer: 1, first: true, products: ["JNS-TECH-002"] },
  { partner: "aroma", code: "AROMA15", type: "percentage", value: 15, min: 120, max: 60, scope: "categories", combo: true, limit: 200, perCustomer: 2, categories: ["aroma:Aromaterapia e Bem-estar"] },
  { partner: "aroma", code: "AROMASERVICO20", type: "percentage", value: 20, min: 100, max: 70, scope: "services", combo: false, limit: 120, perCustomer: 1, services: ["SRV-ARO-001", "SRV-ARO-002"] },
  { partner: "aroma", code: "AROMAFRETE", type: "free_shipping", value: null, min: 150, max: null, scope: "all", combo: true, limit: 300, perCustomer: 2 },
  { partner: "techfix", code: "FIX20", type: "percentage", value: 20, min: 150, max: 120, scope: "services", combo: true, limit: 150, perCustomer: 2, services: ["SRV-TFX-001", "SRV-TFX-002", "SRV-TFX-003"] },
  { partner: "techfix", code: "SSD30", type: "fixed", value: 30, min: 350, max: null, scope: "products", combo: false, limit: 80, perCustomer: 1, products: ["TFX-003"] },
  { partner: "atelier", code: "BELLA10", type: "percentage", value: 10, min: 100, max: 80, scope: "all", combo: true, limit: 350, perCustomer: 2 },
  { partner: "atelier", code: "MODA20", type: "percentage", value: 20, min: 180, max: 120, scope: "categories", combo: true, limit: 180, perCustomer: 2, categories: ["atelier:Vestuário Feminino", "atelier:Calçados"] },
  { partner: "atelier", code: "VIPMODA30", type: "percentage", value: 30, min: 200, max: 120, scope: "all", combo: false, limit: 40, perCustomer: 3, customers: "specific", customerKeys: ["atelier:ana", "atelier:carla"] },
]

const CAMPAIGNS = [
  { key: "dudit-semana-casa", partner: "dudit", store: "dudit", name: "Semana da Casa", description: "Semana especial com descontos progressivos em casa, cozinha e serviços de reforma.", scope: "all", start: "2026-12-01T00:00:00Z", end: "2027-01-31T23:59:59Z" },
  { key: "dudit-vip", partner: "dudit", store: null, name: "Ofertas VIP Dudit", description: "Campanha exclusiva para clientes selecionados com brinde especial.", scope: "specific", customers: ["dudit:ana", "dudit:carla"], start: "2026-12-15T00:00:00Z", end: "2027-03-31T23:59:59Z" },
  { key: "dudit-outlet", partner: "dudit", store: "dudit-outlet", name: "Outlet Relâmpago", description: "Ofertas relâmpago no Dudit Outlet em moda, calçados e consultoria.", scope: "all", start: "2026-12-20T00:00:00Z", end: "2027-01-15T23:59:59Z" },
  { key: "jonas-tech", partner: "jonas", store: "jonas", name: "Tecnologia em Oferta", description: "Descontos em notebooks, smartphones e acessórios de tecnologia.", scope: "all", start: "2026-12-01T00:00:00Z", end: "2027-02-28T23:59:59Z" },
  { key: "jonas-auto-clube", partner: "jonas", store: "jonas-auto", name: "Auto Center Clube", description: "Vantagens para clientes do Auto Center em revisão e instalação.", scope: "specific", customers: ["jonas:bruno", "jonas:diego"], start: "2026-12-10T00:00:00Z", end: "2027-06-30T23:59:59Z" },
  { key: "aroma-verao", partner: "aroma", store: "aroma", name: "Bem-estar no Verão", description: "Campanha de verão com velas, óleos essenciais e massagens.", scope: "all", start: "2026-12-05T00:00:00Z", end: "2027-02-28T23:59:59Z" },
  { key: "techfix-conserto", partner: "techfix", store: "techfix", name: "Semana do Conserto", description: "Assistência técnica e componentes com descontos especiais.", scope: "all", start: "2026-12-08T00:00:00Z", end: "2027-01-31T23:59:59Z" },
  { key: "atelier-verao", partner: "atelier", store: "atelier", name: "Coleção Verão Bella", description: "Lançamento da coleção de verão com benefícios para clientes fiéis.", scope: "specific", customers: ["atelier:ana", "atelier:carla"], start: "2026-12-12T00:00:00Z", end: "2027-03-15T23:59:59Z" },
]

const PROMOTIONS = [
  { key: "semana-casa-panelas", campaign: "dudit-semana-casa", partner: "dudit", store: "dudit", name: "10% em Panelas e Cozinha", type: "discount", dType: "percentage", dValue: 10, maxDiscount: 80, minSpend: 150, scope: "specific_products", combo: true, limit: 200, perCustomer: 2, priority: 10, products: ["CSA-003", "DUD-KIT-001", "CSA-004"] },
  { key: "semana-casa-frete", campaign: "dudit-semana-casa", partner: "dudit", store: "dudit", name: "Frete grátis acima de R$ 299", type: "free_shipping", scope: "entire_cart", combo: false, minSpend: 299, priority: 5 },
  { key: "semana-casa-leve3", campaign: "dudit-semana-casa", partner: "dudit", store: "dudit", name: "Leve 3, Pague 2 em Lâmpadas LED", type: "buy_x_pay_y", buy: 3, pay: 2, scope: "specific_products", combo: false, priority: 15, products: ["CSA-005"] },
  { key: "semana-casa-categoria", campaign: "dudit-semana-casa", partner: "dudit", store: "dudit", name: "Categoria Casa 15% OFF", type: "discount", dType: "percentage", dValue: 15, maxDiscount: 120, minSpend: 200, scope: "category", combo: false, priority: 8, categories: [{ type: "product", key: "Casa e Construção" }] },
  { key: "vip-brinde", campaign: "dudit-vip", partner: "dudit", store: null, name: "Brinde: Kit Churrasco acima de R$ 500", type: "gift", scope: "entire_cart", combo: false, minSpend: 500, limit: 30, perCustomer: 1, priority: 20, giftProduct: "DUD-KIT-001" },
  { key: "outlet-moda", campaign: "dudit-outlet", partner: "dudit", store: "dudit-outlet", name: "20% em Moda e Acessórios", type: "discount", dType: "percentage", dValue: 20, maxDiscount: 100, scope: "category", combo: true, priority: 10, categories: [{ type: "product", key: "Moda e Acessórios" }] },
  { key: "outlet-consultoria", campaign: "dudit-outlet", partner: "dudit", store: "dudit-outlet", name: "Consultoria de Ambientes com R$ 30 OFF", type: "discount", dType: "fixed", dValue: 30, maxDiscount: 30, minSpend: 150, scope: "specific_services", combo: false, priority: 12, services: ["SRV-DUD-006"] },
  { key: "tech-notebook", campaign: "jonas-tech", partner: "jonas", store: "jonas", name: "Notebook com R$ 200 OFF", type: "discount", dType: "fixed", dValue: 200, maxDiscount: 200, minSpend: 3000, scope: "specific_products", combo: true, limit: 60, perCustomer: 1, priority: 10, products: ["JNS-TECH-001"] },
  { key: "tech-categoria", campaign: "jonas-tech", partner: "jonas", store: "jonas", name: "Categoria Tecnologia 12% OFF", type: "discount", dType: "percentage", dValue: 12, maxDiscount: 250, minSpend: 100, scope: "category", combo: false, priority: 8, categories: [{ type: "product", key: "Tecnologia" }] },
  { key: "auto-servicos", campaign: "jonas-auto-clube", partner: "jonas", store: "jonas-auto", name: "Serviços Automotivos 10% OFF", type: "discount", dType: "percentage", dValue: 10, maxDiscount: 80, scope: "specific_services", combo: false, limit: 120, perCustomer: 2, priority: 12, services: ["SRV-JNS-003", "SRV-JNS-004"] },
  { key: "aroma-velas", campaign: "aroma-verao", partner: "aroma", store: "aroma", name: "Compre 2, Pague 1 em Velas Aromáticas", type: "buy_x_pay_y", buy: 2, pay: 1, scope: "specific_products", combo: false, limit: 80, perCustomer: 3, priority: 15, products: ["ARO-003"] },
  { key: "aroma-consultoria", campaign: "aroma-verao", partner: "aroma", store: "aroma", name: "Consultoria de Aromaterapia com R$ 30 OFF", type: "discount", dType: "fixed", dValue: 30, maxDiscount: 30, minSpend: 120, scope: "specific_services", combo: true, priority: 10, services: ["SRV-ARO-003"] },
  { key: "techfix-assistencia", campaign: "techfix-conserto", partner: "techfix", store: "techfix", name: "10% em Serviços de Assistência", type: "discount", dType: "percentage", dValue: 10, maxDiscount: 100, scope: "category", combo: true, priority: 10, categories: [{ type: "service", key: "Assistência Técnica" }] },
  { key: "techfix-ssd", campaign: "techfix-conserto", partner: "techfix", store: "techfix", name: "SSD NVMe com R$ 40 OFF", type: "discount", dType: "fixed", dValue: 40, maxDiscount: 40, minSpend: 400, scope: "specific_products", combo: false, priority: 12, products: ["TFX-003"] },
  { key: "bella-vestuario", campaign: "atelier-verao", partner: "atelier", store: "atelier", name: "15% em Vestuário Feminino", type: "discount", dType: "percentage", dValue: 15, maxDiscount: 100, scope: "category", combo: true, limit: 150, perCustomer: 2, priority: 10, categories: [{ type: "product", key: "Vestuário Feminino" }] },
  { key: "bella-brinde", campaign: "atelier-verao", partner: "atelier", store: "atelier", name: "Brinde: Lenço Seda acima de R$ 400", type: "gift", scope: "entire_cart", combo: false, minSpend: 400, limit: 20, perCustomer: 1, priority: 20, giftProduct: "ATL-003" },
]

const START = "2026-01-01T00:00:00Z"
const END = "2027-12-31T23:59:59Z"

function resolveCategoryId(link, productCatId, serviceCatId) {
  const parts = link.split(":")
  const partner = parts[0]
  const name = parts.slice(1).join(":")
  return productCatId[`${partner}:${name}`] || serviceCatId[`${partner}:${name}`]
}

export async function seedMarketing(client, ctx) {
  const { partnerIds, storeIds, customerIds, productIdBySku, serviceIdBySku, productCatId, serviceCatId, planIds } = ctx

  // ── Cupons ──
  for (const c of COUPONS) {
    const couponId = sid(`coupon:${c.partner}:${c.code}`)
    await upsert(
      client,
      "coupons",
      {
        id: couponId,
        partner_id: partnerIds[c.partner],
        code: c.code,
        discount_type: c.type,
        discount_value: c.type === "free_shipping" ? null : c.value,
        apply_scope: c.scope,
        allow_combination: Boolean(c.combo),
        min_cart_value: c.min ?? 0,
        max_discount_value: c.max ?? null,
        usage_limit: c.limit ?? null,
        usage_per_customer: c.perCustomer ?? null,
        first_purchase_only: Boolean(c.first),
        starts_at: c.start || START,
        ends_at: c.end || END,
        is_active: true,
        customer_scope: c.customers || "all",
        store_id: c.store ? storeIds[c.store] : null,
        show_in_marketplace: true,
      },
      ["partner_id", "code"]
    )

    for (const sku of c.products || []) {
      await upsert(
        client,
        "coupon_products",
        { id: sid(`coupon_product:${c.partner}:${c.code}:${sku}`), coupon_id: couponId, product_id: productIdBySku[sku] },
        ["coupon_id", "product_id"]
      )
    }
    for (const sku of c.services || []) {
      await upsert(
        client,
        "coupon_services",
        { id: sid(`coupon_service:${c.partner}:${c.code}:${sku}`), coupon_id: couponId, service_id: serviceIdBySku[sku] },
        ["coupon_id", "service_id"]
      )
    }
    for (const link of c.categories || []) {
      const categoryId = resolveCategoryId(link, productCatId, serviceCatId)
      await upsert(
        client,
        "coupon_categories",
        { id: sid(`coupon_category:${c.partner}:${c.code}:${link}`), coupon_id: couponId, category_id: categoryId },
        ["coupon_id", "category_id"]
      )
    }
    for (const pk of c.plans || []) {
      await upsert(
        client,
        "coupon_subscriptions",
        { coupon_id: couponId, recurring_plan_id: planIds[pk] },
        ["coupon_id", "recurring_plan_id"]
      )
    }
    for (const ck of c.customerKeys || []) {
      await upsert(
        client,
        "coupon_customers",
        { id: sid(`coupon_customer:${c.partner}:${c.code}:${ck}`), coupon_id: couponId, customer_id: customerIds[ck] },
        ["coupon_id", "customer_id"]
      )
    }
  }

  // ── Campanhas ──
  const campaignIds = {}
  const campaignByKey = {}
  for (const k of CAMPAIGNS) {
    const campaignId = sid(`campaign:${k.key}`)
    campaignIds[k.key] = campaignId
    campaignByKey[k.key] = k
    await upsert(
      client,
      "campaigns",
      {
        id: campaignId,
        partner_id: partnerIds[k.partner],
        store_id: k.store ? storeIds[k.store] : null,
        name: k.name,
        description: k.description,
        customer_scope: k.scope,
        starts_at: k.start,
        ends_at: k.end,
        is_active: true,
      },
      ["id"]
    )
    for (const ck of k.customers || []) {
      await upsert(
        client,
        "campaign_customers",
        { id: sid(`campaign_customer:${k.key}:${ck}`), campaign_id: campaignId, customer_id: customerIds[ck] },
        ["campaign_id", "customer_id"]
      )
    }
  }

  // ── Promoções ──
  for (const p of PROMOTIONS) {
    const promoId = sid(`promotion:${p.key}`)
    const campaign = campaignByKey[p.campaign]
    await upsert(
      client,
      "promotions",
      {
        id: promoId,
        campaign_id: campaignIds[p.campaign],
        partner_id: partnerIds[p.partner],
        store_id: p.store ? storeIds[p.store] : storeIds[campaign.store] || null,
        name: p.name,
        description: `${p.name} — campanha ${campaign.name}.`,
        promotion_type: p.type,
        discount_type: p.type === "discount" ? p.dType : null,
        discount_value: p.type === "discount" ? p.dValue : null,
        max_discount_amount: p.maxDiscount ?? null,
        min_spend_amount: p.minSpend ?? null,
        gift_product_id: p.giftProduct ? productIdBySku[p.giftProduct] : null,
        gift_service_id: null,
        buy_quantity: p.buy ?? null,
        pay_quantity: p.pay ?? null,
        priority: p.priority ?? 0,
        apply_scope: p.scope,
        allow_coupon_combination: Boolean(p.combo),
        usage_limit: p.limit ?? null,
        usage_limit_per_customer: p.perCustomer ?? null,
        usage_count: 0,
        is_active: true,
      },
      ["id"]
    )

    for (const sku of p.products || []) {
      await upsert(
        client,
        "promotion_products",
        { id: sid(`promotion_product:${p.key}:${sku}`), promotion_id: promoId, product_id: productIdBySku[sku] },
        ["promotion_id", "product_id"]
      )
    }
    for (const sku of p.services || []) {
      await upsert(
        client,
        "promotion_services",
        { id: sid(`promotion_service:${p.key}:${sku}`), promotion_id: promoId, service_id: serviceIdBySku[sku] },
        ["promotion_id", "service_id"]
      )
    }
    for (const cat of p.categories || []) {
      const categoryId = cat.type === "service" ? serviceCatId[`${p.partner}:${cat.key}`] : productCatId[`${p.partner}:${cat.key}`]
      await upsert(
        client,
        "promotion_categories",
        { id: sid(`promotion_category:${p.key}:${cat.type}:${cat.key}`), promotion_id: promoId, category_id: categoryId, category_type: cat.type },
        ["promotion_id", "category_id", "category_type"]
      )
    }
  }

  return { campaignIds }
}
