import { PARTNERS, DUDIT, JONAS, ESCALAR_PLAN_ID, sid, j } from "./config.mjs"
import { upsert } from "./db.mjs"

const ADDONS = {
  dudit: {
    cart_abandonment: true,
    order_bump: true,
    customer_birthday: true,
    national_shipping: true,
    service_return: false,
    national_selling_pack: false,
  },
  jonas: {
    order_bump: true,
    national_shipping: true,
    service_return: true,
    cart_abandonment: false,
    customer_birthday: false,
    national_selling_pack: false,
  },
  aroma: {
    customer_birthday: true,
    service_return: true,
    order_bump: false,
    national_shipping: false,
    cart_abandonment: false,
    national_selling_pack: false,
  },
  techfix: {
    service_return: true,
    national_selling_pack: true,
    cart_abandonment: true,
    order_bump: false,
    customer_birthday: false,
    national_shipping: false,
  },
  atelier: {
    order_bump: true,
    customer_birthday: true,
    national_shipping: false,
    service_return: false,
    cart_abandonment: false,
    national_selling_pack: false,
  },
}

const DELIVERY = {
  dudit: {
    base_fee: 8, included_km: 3, extra_km_price: 2.5, max_delivery_km: 15,
    is_delivery_enabled: true, is_pickup_enabled: true, free_delivery_threshold: 199.9,
    delivery_payer: "customer", otp_min_order_amount: 150,
    carrier_allowed_states: ["SP", "MG", "PR", "SC", "RS", "MS", "GO", "DF", "RJ", "ES"],
  },
  "dudit-outlet": {
    base_fee: 12, included_km: 4, extra_km_price: 3, max_delivery_km: 25,
    is_delivery_enabled: true, is_pickup_enabled: false, free_delivery_threshold: 299.9,
    delivery_payer: "customer", otp_min_order_amount: 250,
    carrier_allowed_states: ["SP", "PR", "MS", "MG"],
  },
  jonas: {
    base_fee: 10, included_km: 4, extra_km_price: 3, max_delivery_km: 20,
    is_delivery_enabled: true, is_pickup_enabled: true, free_delivery_threshold: 249.9,
    delivery_payer: "customer", otp_min_order_amount: 200,
    carrier_allowed_states: ["SP", "RJ", "MG", "ES", "PR", "SC", "RS"],
  },
  "jonas-auto": {
    base_fee: 15, included_km: 5, extra_km_price: 4, max_delivery_km: 30,
    is_delivery_enabled: true, is_pickup_enabled: true, free_delivery_threshold: null,
    delivery_payer: "seller", otp_min_order_amount: 300,
    carrier_allowed_states: ["SP", "RJ", "MG", "PR", "SC", "RS", "GO", "DF"],
  },
  aroma: {
    base_fee: 9.9, included_km: 5, extra_km_price: 2, max_delivery_km: 18,
    is_delivery_enabled: true, is_pickup_enabled: true, free_delivery_threshold: 150,
    delivery_payer: "seller", otp_min_order_amount: 120,
    carrier_allowed_states: ["SP", "MG", "PR", "RJ", "ES"],
  },
  techfix: {
    base_fee: 14, included_km: 3, extra_km_price: 3.5, max_delivery_km: 20,
    is_delivery_enabled: true, is_pickup_enabled: true, free_delivery_threshold: 350,
    delivery_payer: "customer", otp_min_order_amount: 250,
    carrier_allowed_states: ["PR", "SC", "RS", "SP", "MS"],
  },
  atelier: {
    base_fee: 11, included_km: 4, extra_km_price: 2.8, max_delivery_km: 22,
    is_delivery_enabled: true, is_pickup_enabled: true, free_delivery_threshold: 250,
    delivery_payer: "customer", otp_min_order_amount: 180,
    carrier_allowed_states: ["MG", "SP", "RJ", "ES", "GO", "DF", "BA"],
  },
}

const FEE_RULES = {
  dudit: [
    { start_time: "08:00:00", end_time: "18:00:00", type: "fixed", value: 8 },
    { start_time: "18:00:00", end_time: "23:00:00", type: "multiplier", value: 1.5 },
  ],
  "jonas-auto": [
    { start_time: "07:00:00", end_time: "17:00:00", type: "fixed", value: 15 },
    { start_time: "17:00:00", end_time: "22:00:00", type: "multiplier", value: 1.35 },
  ],
  aroma: [{ start_time: "09:00:00", end_time: "19:00:00", type: "fixed", value: 9.9 }],
  techfix: [
    { start_time: "08:00:00", end_time: "18:00:00", type: "fixed", value: 14 },
    { start_time: "18:00:00", end_time: "22:00:00", type: "multiplier", value: 1.25 },
  ],
  atelier: [{ start_time: "09:00:00", end_time: "18:00:00", type: "fixed", value: 11 }],
}

const FREE_SHIPPING = [
  { store: "dudit", min_order_value: 399, all_states: true, states: null, applies_to: "all" },
  { store: "dudit", min_order_value: 199, all_states: false, states: ["SP", "PR", "MS"], applies_to: "cheapest" },
  { store: "dudit-outlet", min_order_value: 249, all_states: false, states: ["SP", "MG"], applies_to: "cheapest" },
  { store: "jonas", min_order_value: 499, all_states: false, states: ["SP", "RJ", "MG", "PR", "SC", "RS"], applies_to: "cheapest" },
  { store: "jonas-auto", min_order_value: 799, all_states: true, states: null, applies_to: "all" },
  { store: "aroma", min_order_value: 189, all_states: false, states: ["SP", "MG", "PR"], applies_to: "cheapest" },
  { store: "techfix", min_order_value: 599, all_states: true, states: null, applies_to: "all" },
  { store: "techfix", min_order_value: 299, all_states: false, states: ["PR", "SC"], applies_to: "cheapest" },
  { store: "atelier", min_order_value: 299, all_states: false, states: ["MG", "SP", "RJ", "DF"], applies_to: "cheapest" },
]

const ATTENDANCE = {
  dudit: { max_service_km: 30, travel_fee_mode: "per_km", free_travel_km: 5, travel_flat_fee: 0, travel_per_km: 2.5, enforce_service_area: true },
  "dudit-outlet": { max_service_km: 20, travel_fee_mode: "flat", free_travel_km: 0, travel_flat_fee: 25, travel_per_km: 0, enforce_service_area: false },
  jonas: { max_service_km: 25, travel_fee_mode: "flat", free_travel_km: 4, travel_flat_fee: 35, travel_per_km: 0, enforce_service_area: true },
  "jonas-auto": {
    max_service_km: 40, travel_fee_mode: "tiered", free_travel_km: 6, travel_flat_fee: 0, travel_per_km: 0, enforce_service_area: true,
    travel_tiers: [{ max_km: 6, fee: 0 }, { max_km: 15, fee: 20 }, { max_km: 30, fee: 45 }, { max_km: 40, fee: 70 }],
  },
  aroma: { max_service_km: 20, travel_fee_mode: "per_km", free_travel_km: 5, travel_flat_fee: 0, travel_per_km: 2, enforce_service_area: true },
  techfix: { max_service_km: 25, travel_fee_mode: "flat", free_travel_km: 6, travel_flat_fee: 30, travel_per_km: 0, enforce_service_area: false },
  atelier: { max_service_km: 22, travel_fee_mode: "free", free_travel_km: 10, travel_flat_fee: 0, travel_per_km: 0, enforce_service_area: true },
}

export async function seedPartners(client, ctx) {
  const { userIds, userIdByEmail } = ctx

  // Snapshot do plano Escalar (usa assinatura existente da Dudit como referência)
  const snapRes = await client.query("select plan_snapshot from subscriptions where id = $1", [DUDIT.subscription])
  const planSnapshot = snapRes.rows[0]?.plan_snapshot
  if (!planSnapshot) throw new Error("plan_snapshot do plano Escalar não encontrado")

  // Integrações reais conectadas da Dudit (Mercado Pago e SuperFrete) para clonar nos parceiros com fluxo Dudit
  const duditIntegrationsRes = await client.query(
    `SELECT provider_slug, status, account_id, account_email, access_token_encrypted,
            webhook_secret_encrypted, webhook_id, config, credentials, metadata, connected_at
     FROM partner_integrations
     WHERE partner_id = $1 AND status = 'connected'`,
    [DUDIT.partner]
  )
  const duditIntegrations = duditIntegrationsRes.rows

  // business_info existente da Dudit (para preservar onboarding/tourState/activeResources)
  const duditPartnerRes = await client.query("select business_info from partners where id = $1", [DUDIT.partner])
  const baseBusinessInfo = duditPartnerRes.rows[0]?.business_info || {}

  const partnerIds = {}
  const storeIds = {}
  const storePartner = {}
  const storeByKey = {}

  for (const p of PARTNERS) {
    const userId = p.userId || userIds[p.key] || userIdByEmail[p.email]
    if (!userId) throw new Error(`Usuário do parceiro ${p.key} não resolvido`)

    partnerIds[p.key] = p.partnerId
    const primaryCat = p.stores[0].category
    const orderFlow = p.orderFlow || "dudit"
    const mergedBusinessInfo =
      p.key === "dudit"
        ? { ...baseBusinessInfo, sells: ["products", "services"], mode: "erp", order_flow: orderFlow }
        : {
            sells: ["products", "services"],
            mode: "erp",
            order_flow: orderFlow,
            onboardingCompleted: true,
            activeResources: baseBusinessInfo.activeResources || [
              "orders", "products", "services", "quotes", "goals", "returns", "pos",
              "stockMovements", "productCadastros", "showcase", "appointments", "serviceOrders",
              "serviceCadastros", "deliveries", "financial", "team", "customers", "reports",
              "marketing", "coupons", "campaigns", "productivity", "communityVideos",
              "recurringPlans", "recurringSubscriptions",
            ],
          }

    await upsert(
      client,
      "partners",
      {
        id: p.partnerId,
        user_id: userId,
        is_active: true,
        is_showcase_active: true,
        category_id: primaryCat,
        order_flow: orderFlow,
        business_info: j(mergedBusinessInfo),
        service_deposit_enabled: p.deposit.enabled,
        service_deposit_type: "percentage",
        service_deposit_percentage: p.deposit.percent,
        cashback_enabled: Boolean(p.cashback?.enabled),
        cashback_percentage: p.cashback?.percent || 0,
        cashback_validity_days: p.cashback?.validityDays || 30,
        cashback_min_order_value: p.cashback?.minOrder || 0,
      },
      ["id"]
    )

    // Clona integrações reais da Dudit (Mercado Pago para fluxo Dudit; SuperFrete para todos)
    if (p.key !== "dudit") {
      for (const integ of duditIntegrations) {
        if (integ.provider_slug === "mercadopago" && orderFlow !== "dudit") continue
        await upsert(
          client,
          "partner_integrations",
          {
            id: sid(`partner_integration:${p.key}:${integ.provider_slug}`),
            partner_id: p.partnerId,
            provider_slug: integ.provider_slug,
            status: integ.status,
            account_id: integ.account_id,
            account_email: integ.account_email,
            access_token_encrypted: integ.access_token_encrypted,
            webhook_secret_encrypted: integ.webhook_secret_encrypted,
            webhook_id: integ.webhook_id,
            config: integ.config ? j(integ.config) : null,
            credentials: integ.credentials ? j(integ.credentials) : null,
            metadata: integ.metadata ? j(integ.metadata) : null,
            connected_at: integ.connected_at,
          },
          ["partner_id", "provider_slug"]
        )
      }
    }

    await upsert(
      client,
      "partner_users",
      {
        id: sid(`partner_user:${p.partnerId}:${userId}`),
        partner_id: p.partnerId,
        user_id: userId,
        role: "OWNER",
        role_id: "owner",
        is_active: true,
      },
      ["partner_id", "user_id"]
    )

    for (let idx = 0; idx < p.stores.length; idx++) {
      const st = p.stores[idx]
      const storeId = st.id || sid(`store:${st.key}`)
      storeIds[st.key] = storeId
      storePartner[st.key] = p.partnerId
      storeByKey[st.key] = st

      await upsert(
        client,
        "stores",
        {
          id: storeId,
          partner_id: p.partnerId,
          name: st.name,
          slug: st.slug,
          phone: st.phone,
          description: st.description || "",
          category_id: st.category,
          person_type: "pj",
          is_active: true,
          is_showcase_active: true,
          is_headquarters: idx === 0,
          accept_orders_when_closed: true,
          business_info: j({ sells: ["products", "services"], mode: "erp" }),
          opening_hours: j({
            monday: { open: "08:00", close: "18:00", closed: false },
            tuesday: { open: "08:00", close: "18:00", closed: false },
            wednesday: { open: "08:00", close: "18:00", closed: false },
            thursday: { open: "08:00", close: "18:00", closed: false },
            friday: { open: "08:00", close: "18:00", closed: false },
            saturday: { open: "09:00", close: "13:00", closed: false },
            sunday: { open: "09:00", close: "13:00", closed: true },
          }),
        },
        ["id"]
      )

      // Endereço da loja: tenta reutilizar o registro existente da loja
      const existingAddr = await client.query(
        "select id from addresses where store_id = $1 order by created_at limit 1",
        [storeId]
      )
      const addrId = existingAddr.rows[0]?.id || sid(`address:store:${st.key}`)
      await upsert(
        client,
        "addresses",
        {
          id: addrId,
          store_id: storeId,
          zip_code: st.address.zip_code,
          street: st.address.street,
          number: st.address.number,
          complement: null,
          neighborhood: st.address.neighborhood,
          city: st.address.city,
          state: st.address.state,
          country: "BR",
          latitude: st.address.latitude ?? null,
          longitude: st.address.longitude ?? null,
          is_default: true,
          address_type: "store",
        },
        ["id"]
      )

      // Assinatura Escalar (manual) para todos os parceiros
      const existingSub = await client.query(
        "select id from subscriptions where partner_id = $1 and plan_id = $2 order by created_at limit 1",
        [p.partnerId, ESCALAR_PLAN_ID]
      )
      const subId = existingSub.rows[0]?.id || (p.key === "dudit" ? DUDIT.subscription : sid(`subscription:${p.key}`))
      await upsert(
        client,
        "subscriptions",
        {
          id: subId,
          partner_id: p.partnerId,
          plan_id: ESCALAR_PLAN_ID,
          plan_snapshot: j(planSnapshot),
          status: "active",
          payment_provider: "manual",
          billing_email: p.email,
          current_period_start: "2026-12-24T16:15:40.000Z",
          current_period_end: "2029-12-31T23:59:59.000Z",
          cancel_at_period_end: false,
          cancelled_at: null,
          ended_at: null,
          past_due_at: null,
        },
        ["id"]
      )

      // Addons (variados por parceiro)
      const addonCfg = ADDONS[p.key]
      for (const [slug, enabled] of Object.entries(addonCfg)) {
        await upsert(
          client,
          "partner_addons",
          {
            id: sid(`addon:${p.partnerId}:${slug}`),
            partner_id: p.partnerId,
            addon_slug: slug,
            is_enabled: enabled,
            subscription_status: enabled ? "active" : "none",
            settings: j({}),
          },
          ["partner_id", "addon_slug"]
        )
      }

      // Configurações de entrega
      const ds = DELIVERY[st.key]
      await upsert(
        client,
        "delivery_settings",
        {
          id: sid(`delivery_settings:${st.key}`),
          partner_id: p.partnerId,
          store_id: storeId,
          ...ds,
          carrier_allowed_states: ds.carrier_allowed_states,
        },
        ["id"]
      )

      // Regras de taxa por faixa de horário
      const rules = FEE_RULES[st.key] || []
      for (let r = 0; r < rules.length; r++) {
        const rule = rules[r]
        await upsert(
          client,
          "delivery_fee_rules",
          {
            id: sid(`fee_rule:${st.key}:${r}`),
            partner_id: p.partnerId,
            store_id: storeId,
            start_time: rule.start_time,
            end_time: rule.end_time,
            type: rule.type,
            value: rule.value,
            is_active: true,
          },
          ["id"]
        )
      }

      // Configuração de atendimento de serviços (deslocamento)
      const at = ATTENDANCE[st.key] || ATTENDANCE[p.key]
      await upsert(
        client,
        "service_attendance_settings",
        {
          id: sid(`attendance:${st.key}`),
          partner_id: p.partnerId,
          store_id: storeId,
          max_service_km: at.max_service_km,
          travel_fee_mode: at.travel_fee_mode,
          free_travel_km: at.free_travel_km,
          travel_flat_fee: at.travel_flat_fee,
          travel_per_km: at.travel_per_km,
          travel_tiers: at.travel_tiers ? j(at.travel_tiers) : j([]),
          enforce_service_area: at.enforce_service_area,
        },
        ["id"]
      )
    }
  }

  // Regras de frete grátis (transportadora)
  for (let i = 0; i < FREE_SHIPPING.length; i++) {
    const r = FREE_SHIPPING[i]
    await upsert(
      client,
      "carrier_free_shipping_rules",
      {
        id: sid(`free_shipping:${r.store}:${i}`),
        partner_id: storePartner[r.store],
        store_id: storeIds[r.store],
        min_order_value: r.min_order_value,
        all_states: r.all_states,
        states: r.states || [],
        applies_to: r.applies_to,
        is_active: true,
      },
      ["id"]
    )
  }

  return { partnerIds, storeIds, storePartner, storeByKey }
}
