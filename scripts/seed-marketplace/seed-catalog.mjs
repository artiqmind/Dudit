import { sid, j } from "./config.mjs"
import { upsert } from "./db.mjs"
import {
  ERP_PRODUCT_CATS,
  ERP_SERVICE_CATS,
  BRANDS,
  SUPPLIERS,
  PRODUCTS,
  videoForProduct,
} from "./data-products.mjs"

export async function seedCatalog(client, ctx) {
  const { storeIds, storePartner } = ctx
  const partnerIds = {
    dudit: "1834ac23-2b97-438f-8f9d-061b2f0defd8",
    jonas: "0c63cd12-e24e-4b0d-8cd7-c452c3d5fdce",
    aroma: sid("partner:aroma"),
    techfix: sid("partner:techfix"),
    atelier: sid("partner:atelier"),
  }

  // ── Categorias ERP (produto/serviço) por parceiro ──
  const productCatId = {}
  for (const [partnerKey, names] of Object.entries(ERP_PRODUCT_CATS)) {
    for (const name of names) {
      const id = sid(`pcat:${partnerKey}:${name}`)
      productCatId[`${partnerKey}:${name}`] = id
      await upsert(
        client,
        "product_categories",
        { id, partner_id: partnerIds[partnerKey], name, parent_id: null, is_active: true },
        ["id"]
      )
    }
  }
  const serviceCatId = {}
  for (const [partnerKey, names] of Object.entries(ERP_SERVICE_CATS)) {
    for (const name of names) {
      const id = sid(`scat:${partnerKey}:${name}`)
      serviceCatId[`${partnerKey}:${name}`] = id
      await upsert(
        client,
        "service_categories",
        { id, partner_id: partnerIds[partnerKey], name, parent_id: null, is_active: true },
        ["id"]
      )
    }
  }

  // ── Marcas ──
  const brandId = {}
  for (const [partnerKey, names] of Object.entries(BRANDS)) {
    for (const name of names) {
      const existing = await client.query(
        "select id from brands where partner_id = $1 and lower(name) = lower($2) limit 1",
        [partnerIds[partnerKey], name]
      )
      const id = existing.rows[0]?.id || sid(`brand:${partnerKey}:${name}`)
      brandId[`${partnerKey}:${name}`] = id
      await upsert(client, "brands", { id, partner_id: partnerIds[partnerKey], name, is_active: true }, ["id"])
    }
  }

  // ── Fornecedores ──
  const supplierId = {}
  for (const s of SUPPLIERS) {
    const id = sid(`supplier:${s.key}`)
    supplierId[s.key] = id
    await upsert(
      client,
      "suppliers",
      {
        id,
        partner_id: partnerIds[s.partner],
        store_id: storeIds[s.store],
        name: s.name,
        email: s.email,
        phone: s.phone,
        cnpj: s.cnpj,
        person_type: "pj",
        status: "ativo",
        notes: "Fornecedor de demonstração para testes de ponta a ponta.",
      },
      ["id"]
    )
  }

  // ── Produtos existentes por SKU ──
  const existingRes = await client.query(
    "select id, sku from products where sku = any($1)",
    [PRODUCTS.map((p) => p.sku)]
  )
  const existingBySku = Object.fromEntries(existingRes.rows.map((r) => [r.sku, r.id]))

  const productIdBySku = {}
  const productRows = {}

  for (let idx = 0; idx < PRODUCTS.length; idx++) {
    const p = PRODUCTS[idx]
    const partnerId = partnerIds[p.partner]
    const storeId = storeIds[p.store]
    if (!storeId) throw new Error(`Loja não encontrada para produto ${p.sku}: ${p.store}`)
    const id = existingBySku[p.sku] || sid(`product:${p.sku}`)
    productIdBySku[p.sku] = id
    productRows[p.sku] = { id, partnerId, storeId, name: p.name, price: p.price }

    const video = videoForProduct(p, idx)
    const technical_specs = { ...(p.specs || {}) }
    if (p.addons?.length) technical_specs.addon_groups = p.addons

    const row = {
      id,
      partner_id: partnerId,
      store_id: storeId,
      name: p.name,
      description: p.desc,
      price: p.price,
      cost_price: p.cost,
      stock_quantity: p.stock,
      min_stock: p.min_stock ?? 3,
      max_stock: (p.stock || 10) * 3,
      allow_sell_without_stock: false,
      sku: p.sku,
      unit: p.unit,
      product_type: "Físico",
      condition: "Novo",
      status: "ativo",
      show_in_marketplace: true,
      show_price_in_store: true,
      moderation_status: "approved",
      category_id: productCatId[`${p.partner}:${p.pcat}`],
      marketplace_category_id: p.mcat,
      brand_id: brandId[`${p.partner}:${p.brand}`] || null,
      brand: p.brand,
      tags: p.tags,
      images: j(p.images),
      fulfillment_modes: p.store === "jonas-auto" || p.partner === "jonas" ? ["delivery", "pickup", "shipping"] : ["delivery", "pickup", "shipping"],
      is_on_promotion: Boolean(p.promo),
      promotional_price: p.promo ?? null,
      technical_specs: j(technical_specs),
      warranty: "12 meses",
      ...video,
    }

    await upsert(client, "products", row, ["id"])

    // Dimensões / logística
    const d = p.dims
    await upsert(
      client,
      "product_logistics",
      {
        product_id: id,
        weight_gross: d.weight_gross,
        weight_net: d.weight_net,
        width: d.width,
        height: d.height,
        length: d.length,
        packaging_type: "caixa",
        preparation_days: d.preparation_days,
      },
      ["product_id"]
    )

    // Variantes
    for (const v of p.variants || []) {
      await upsert(
        client,
        "product_variants",
        {
          id: sid(`variant:${v.sku}`),
          product_id: id,
          variant_name: v.name,
          variant_type: v.type,
          variant_value: v.value,
          sku: v.sku,
          price_adjustment: v.adj || 0,
          stock_quantity: v.stock,
          variant_options: j(v.options || {}),
          is_active: true,
        },
        ["id"]
      )
    }

    // Vínculo com fornecedor (alguns produtos)
    if (idx % 4 === 0) {
      const sup = SUPPLIERS.find((s) => s.partner === p.partner)
      if (sup) {
        await upsert(
          client,
          "product_suppliers",
          {
            id: sid(`product_supplier:${p.sku}:${sup.key}`),
            product_id: id,
            supplier_id: supplierId[sup.key],
            supplier_sku: `FORN-${p.sku}`,
            lead_time_days: (idx % 5) + 2,
            cost_price: p.cost,
          },
          ["product_id", "supplier_id"]
        )
      }
    }

    // Perfil fiscal em parte dos produtos
    if (idx % 3 === 0) {
      await upsert(
        client,
        "product_fiscal_profiles",
        {
          product_id: id,
          ncm: "39249000",
          cest: null,
          origin: "0",
          item_type: "00",
          cfop_internal: "5102",
          cfop_external: "6102",
          csosn: "102",
        },
        ["product_id"]
      )
    }
  }

  // ── Kits de produtos ──
  const kits = [
    {
      sku: "KIT-DUD-CASA-NOVA",
      partner: "dudit",
      store: "dudit",
      name: "Kit Casa Nova",
      description: "Tudo para equipar a cozinha e a sala: panelas, prateleira, torneira e lâmpada LED.",
      kit_price: 499.9,
      items: [
        { sku: "CSA-003", qty: 1 },
        { sku: "CSA-004", qty: 1 },
        { sku: "CSA-006", qty: 1 },
        { sku: "CSA-005", qty: 2 },
      ],
    },
    {
      sku: "KIT-DUD-CORRIDA",
      partner: "dudit",
      store: "dudit-outlet",
      name: "Kit Corrida Sprint",
      description: "Tênis Sprint Runner + Camiseta Dudit Dry Fit com preço especial.",
      kit_price: 369.9,
      items: [
        { sku: "DUD-MODA-002", qty: 1 },
        { sku: "DUD-MODA-001", qty: 1 },
      ],
    },
    {
      sku: "KIT-TFX-GAMER",
      partner: "techfix",
      store: "techfix",
      name: "Kit Gamer Essencial",
      description: "Carregador GaN 65W, suporte articulado e SSD NVMe 1TB.",
      kit_price: 619.9,
      items: [
        { sku: "TFX-002", qty: 1 },
        { sku: "TFX-004", qty: 1 },
        { sku: "TFX-003", qty: 1 },
      ],
    },
  ]
  for (const k of kits) {
    const kitId = sid(`kit:${k.sku}`)
    await upsert(
      client,
      "product_kits",
      {
        id: kitId,
        partner_id: partnerIds[k.partner],
        store_id: storeIds[k.store],
        name: k.name,
        description: k.description,
        sku: k.sku,
        kit_price: k.kit_price,
        is_active: true,
      },
      ["id"]
    )
    for (const it of k.items) {
      await upsert(
        client,
        "kit_items",
        {
          id: sid(`kit_item:${k.sku}:${it.sku}`),
          kit_id: kitId,
          product_id: productIdBySku[it.sku],
          quantity: it.qty,
        },
        ["id"]
      )
    }
  }

  // ── Locais de estoque ──
  for (const [partnerKey, partnerId] of Object.entries(partnerIds)) {
    for (const [n, name] of ["Estoque Principal", "Depósito Secundário"].entries()) {
      await upsert(
        client,
        "storage_locations",
        { id: sid(`storage:${partnerKey}:${n}`), partner_id: partnerId, name, is_active: true },
        ["id"]
      )
    }
  }

  return { partnerIds, productCatId, serviceCatId, brandId, supplierId, productIdBySku, productRows, existingBySku }
}
