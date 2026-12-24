import { sid } from "./config.mjs"
import { upsert } from "./db.mjs"
import { BUYERS } from "./config.mjs"

const REVIEWS = [
  { partner: "dudit", store: "dudit", buyer: "ana", type: "product", sku: "CSA-003", rating: 5, comment: "Panelas excelentes, não gruda nada e chegou muito bem embalado." },
  { partner: "dudit", store: "dudit", buyer: "bruno", type: "product", sku: "CSA-003", rating: 4, comment: "Boa qualidade, só achei o cabo um pouco curto." },
  { partner: "dudit", store: "dudit", buyer: "carla", type: "product", sku: "CSA-004", rating: 5, comment: "Prateleira linda e fácil de montar." },
  { partner: "dudit", store: "dudit", buyer: "diego", type: "product", sku: "CSA-001", rating: 4, comment: "Cimento de boa procedência, entrega rápida." },
  { partner: "dudit", store: "dudit", buyer: "adrian", type: "product", sku: "DUD-MODA-001", rating: 5, comment: "Camiseta leve e confortável para treinar." },
  { partner: "dudit", store: "dudit", buyer: "ana", type: "product", sku: "DUD-BEL-001", rating: 4, comment: "Kit skincare cheiroso e rendeu bastante." },
  { partner: "dudit", store: "dudit", buyer: "carla", type: "service", sku: "SRV-DUD-001", rating: 5, comment: "Equipe pontual e acabamento impecável na reforma." },
  { partner: "dudit", store: "dudit", buyer: "bruno", type: "service", sku: "SRV-DUD-003", rating: 4, comment: "Aula muito didática, gostei bastante." },
  { partner: "dudit", store: "dudit", buyer: "diego", type: "product", sku: "DUD-TECH-001", rating: 3, comment: "Som bom, mas a bateria poderia durar mais." },

  { partner: "dudit", store: "dudit-outlet", buyer: "carla", type: "product", sku: "DUD-MODA-002", rating: 5, comment: "Tênis super leve, uso para corrida todos os dias." },
  { partner: "dudit", store: "dudit-outlet", buyer: "diego", type: "product", sku: "DUD-MODA-002", rating: 4, comment: "Amortecimento ótimo, numeração normal." },
  { partner: "dudit", store: "dudit-outlet", buyer: "ana", type: "product", sku: "DUD-ALIM-001", rating: 5, comment: "Cafés maravilhosos, embalagem caprichada." },
  { partner: "dudit", store: "dudit-outlet", buyer: "bruno", type: "service", sku: "SRV-DUD-006", rating: 4, comment: "Consultoria ajudou muito a organizar o home office." },

  { partner: "jonas", store: "jonas", buyer: "ana", type: "product", sku: "JNS-TECH-001", rating: 5, comment: "Notebook rápido, silencioso e com ótima tela." },
  { partner: "jonas", store: "jonas", buyer: "bruno", type: "product", sku: "JNS-TECH-001", rating: 4, comment: "Ótimo desempenho, esquenta um pouco em jogos." },
  { partner: "jonas", store: "jonas", buyer: "carla", type: "product", sku: "JNS-TECH-002", rating: 5, comment: "Celular excelente, câmera incrível." },
  { partner: "jonas", store: "jonas", buyer: "diego", type: "product", sku: "JNS-TECH-003", rating: 4, comment: "Mouse confortável e RGB bonito." },
  { partner: "jonas", store: "jonas", buyer: "adrian", type: "service", sku: "SRV-JNS-001", rating: 5, comment: "Notebook voltou como novo e no prazo combinado." },
  { partner: "jonas", store: "jonas", buyer: "ana", type: "service", sku: "SRV-JNS-005", rating: 4, comment: "Aula tranquila e paciente, aprendi bastante." },
  { partner: "jonas", store: "jonas", buyer: "bruno", type: "product", sku: "JNS-CASA-001", rating: 3, comment: "Luminária boa, app poderia ser mais simples." },

  { partner: "jonas", store: "jonas-auto", buyer: "carla", type: "product", sku: "JNS-AUTO-001", rating: 5, comment: "Central instalada perfeitamente, GPS rápido." },
  { partner: "jonas", store: "jonas-auto", buyer: "diego", type: "product", sku: "JNS-AUTO-002", rating: 4, comment: "Kit completo e resistente, vale o preço." },
  { partner: "jonas", store: "jonas-auto", buyer: "ana", type: "service", sku: "SRV-JNS-003", rating: 5, comment: "Revisão detalhada e relatório claro." },
  { partner: "jonas", store: "jonas-auto", buyer: "bruno", type: "service", sku: "SRV-JNS-003", rating: 4, comment: "Atendimento bom, só demorou um pouco mais que o previsto." },
  { partner: "jonas", store: "jonas-auto", buyer: "carla", type: "service", sku: "SRV-JNS-004", rating: 5, comment: "Instalação limpa, sem fios aparentes." },

  { partner: "aroma", store: "aroma", buyer: "ana", type: "product", sku: "ARO-001", rating: 5, comment: "Difusor silencioso e a luz é linda à noite." },
  { partner: "aroma", store: "aroma", buyer: "bruno", type: "product", sku: "ARO-001", rating: 4, comment: "Muito bom, o reservatório poderia ser maior." },
  { partner: "aroma", store: "aroma", buyer: "carla", type: "product", sku: "ARO-003", rating: 5, comment: "Cheiro delicioso e queima bem devagar." },
  { partner: "aroma", store: "aroma", buyer: "diego", type: "service", sku: "SRV-ARO-001", rating: 5, comment: "Massagem maravilhosa, ambiente super acolhedor." },
  { partner: "aroma", store: "aroma", buyer: "ana", type: "service", sku: "SRV-ARO-001", rating: 4, comment: "Muito relaxante, saí renovada." },

  { partner: "techfix", store: "techfix", buyer: "ana", type: "product", sku: "TFX-002", rating: 5, comment: "Carrega rápido notebook e celular ao mesmo tempo." },
  { partner: "techfix", store: "techfix", buyer: "bruno", type: "product", sku: "TFX-003", rating: 5, comment: "SSD veloz, instalação simples." },
  { partner: "techfix", store: "techfix", buyer: "carla", type: "product", sku: "TFX-003", rating: 4, comment: "Ótimo custo-benefício, chegou bem embalado." },
  { partner: "techfix", store: "techfix", buyer: "diego", type: "service", sku: "SRV-TFX-001", rating: 5, comment: "Recuperaram minha placa-mãe e explicaram tudo." },
  { partner: "techfix", store: "techfix", buyer: "ana", type: "service", sku: "SRV-TFX-002", rating: 4, comment: "Wi-Fi ficou ótimo em toda a casa." },

  { partner: "atelier", store: "atelier", buyer: "ana", type: "product", sku: "ATL-001", rating: 5, comment: "Vestido lindo, linho de ótima qualidade." },
  { partner: "atelier", store: "atelier", buyer: "carla", type: "product", sku: "ATL-001", rating: 4, comment: "Caimento perfeito, só demorou um pouco a produção." },
  { partner: "atelier", store: "atelier", buyer: "bruno", type: "product", sku: "ATL-002", rating: 5, comment: "Bolsa artesanal impecável, recebi elogios." },
  { partner: "atelier", store: "atelier", buyer: "carla", type: "product", sku: "ATL-004", rating: 4, comment: "Salto confortável para o dia inteiro." },
  { partner: "atelier", store: "atelier", buyer: "ana", type: "service", sku: "SRV-ATL-001", rating: 5, comment: "Ajustes perfeitos nas calças e vestidos." },
  { partner: "atelier", store: "atelier", buyer: "diego", type: "service", sku: "SRV-ATL-002", rating: 5, comment: "Consultoria transformou meu guarda-roupa." },
]

const PAYMENTS = ["pix", "credito", "dinheiro"]

export async function seedReviews(client, ctx) {
  const { partnerIds, storeIds, userIds, customerIds, productRows, serviceRows } = ctx
  const buyerByKey = Object.fromEntries(BUYERS.map((b) => [b.key, b]))
  const reviewIds = []

  for (let idx = 0; idx < REVIEWS.length; idx++) {
    const r = REVIEWS[idx]
    const partnerId = partnerIds[r.partner]
    const storeId = storeIds[r.store]
    const buyer = buyerByKey[r.buyer]
    const buyerUserId = userIds[r.buyer]
    if (!partnerId || !storeId || !buyerUserId) throw new Error(`Referência ausente na review ${idx}`)

    const isProduct = r.type === "product"
    const product = isProduct ? productRows[r.sku] : null
    const service = !isProduct ? serviceRows[r.sku] : null
    if (isProduct && !product) throw new Error(`Produto não encontrado: ${r.sku}`)
    if (!isProduct && !service) throw new Error(`Serviço não encontrado: ${r.sku}`)

    const itemId = isProduct ? product.id : service.id
    const itemName = isProduct ? product.name : service.name
    const unitPrice = Number(isProduct ? product.price : service.price)

    const key = `review:${idx}`
    const orderId = sid(`order:${key}`)
    const customerId = customerIds[`${r.partner}:${r.buyer}`] || null

    const addrRes = customerId
      ? await client.query(
          "select zip_code, street, number, complement, neighborhood, city, state from addresses where customer_id = $1 order by is_default desc nulls last limit 1",
          [customerId]
        )
      : { rows: [] }
    const a = addrRes.rows[0]
    const addressText = a
      ? `${a.street}, ${a.number}${a.complement ? `, ${a.complement}` : ""} - ${a.neighborhood}, ${a.city}/${a.state} - ${a.zip_code}`
      : null

    const deliveryType = isProduct && idx % 2 === 0 ? "delivery" : "pickup"
    const deliveryFee = deliveryType === "delivery" ? 8 : 0
    const total = Number((unitPrice + deliveryFee).toFixed(2))
    const situation = idx % 4 === 0 ? "completed" : "delivered"

    await upsert(
      client,
      "orders",
      {
        id: orderId,
        partner_id: partnerId,
        store_id: storeId,
        buyer_id: buyerUserId,
        customer_id: customerId,
        customer_name: buyer.name,
        total_amount: total,
        paid_amount: total,
        delivery_fee: deliveryFee,
        discount_amount: 0,
        payment_method: PAYMENTS[idx % PAYMENTS.length],
        delivery_type: deliveryType,
        delivery_address: deliveryType === "delivery" ? addressText : null,
        situation,
        order_source: "marketplace",
        notes: "Pedido de demonstração criado para avaliações.",
      },
      ["id"]
    )

    await upsert(
      client,
      "order_items",
      {
        id: sid(`order_item:${key}:0`),
        order_id: orderId,
        product_id: isProduct ? itemId : null,
        service_id: isProduct ? null : itemId,
        product_name: itemName,
        product_price: unitPrice,
        quantity: 1,
        subtotal: unitPrice,
        sort_order: 0,
        line_type: isProduct ? "product" : "service_booking",
        fulfillment_mode: isProduct ? (deliveryType === "delivery" ? "delivery" : "pickup") : "on_site",
      },
      ["id"]
    )

    const reviewId = sid(key)
    reviewIds.push(reviewId)
    await upsert(
      client,
      "reviews",
      {
        id: reviewId,
        order_id: orderId,
        user_id: buyerUserId,
        partner_id: partnerId,
        store_id: storeId,
        product_id: isProduct ? itemId : null,
        service_id: isProduct ? null : itemId,
        rating: r.rating,
        comment: r.comment,
        is_hidden: false,
        edit_count: 0,
      },
      ["id"]
    )
  }

  return { reviewIds }
}
