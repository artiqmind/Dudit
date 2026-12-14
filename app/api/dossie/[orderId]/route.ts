import { NextResponse, type NextRequest } from "next/server"
import { createHash } from "crypto"
import { getCurrentUser } from "@/lib/auth/authorization"
import { createAdminClient } from "@/lib/supabase/server"
import { decryptCPF } from "@/lib/crypto"

export const dynamic = "force-dynamic"

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function formatDateTimeBr(iso?: string | null): string {
  if (!iso) return "-"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "-"
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(d)
}

function formatMoneyBr(value: unknown): string {
  const num = Number(value || 0)
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number.isFinite(num) ? num : 0
  )
}

/**
 * GET /api/dossie/[orderId]?mode=buyer|seller
 * Gera o Dossiê Oficial da Transação em HTML imprimível ("Salvar como PDF")
 * com hash SHA-256 de integridade e carimbo de data/hora.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
  }

  const { orderId } = await context.params
  const requestedMode = request.nextUrl.searchParams.get("mode") || "auto"
  const admin = createAdminClient()

  const { data: order, error: orderErr } = await admin
    .from("orders")
    .select(`
      id, order_number, partner_id, store_id, buyer_id, customer_id,
      customer_name,
      total_amount, amount_paid, delivery_fee, delivery_type, delivery_status,
      situation, payment_method, payment_provider, mp_payment_id,
      posting_deadline_at, created_at, updated_at,
      order_items(id, product_name, quantity, product_price, subtotal),
      order_shipments(id, kind, carrier, service_name, tracking_number, status, created_at, delivered_at)
    `)
    .eq("id", orderId)
    .maybeSingle()

  if (orderErr) {
    console.error("[DOSSIE] Failed to load order:", orderErr)
    return NextResponse.json({ error: "Erro ao carregar dados do pedido" }, { status: 500 })
  }

  if (!order) {
    return NextResponse.json({ error: "Pedido não encontrado" }, { status: 404 })
  }

  // Verificar permissão: comprador dono do pedido (direto ou via customers vinculado) OU membro do parceiro
  let isBuyer = String(order.buyer_id || "") === user.id
  if (!isBuyer) {
    const candidateCustomerIds = Array.from(
      new Set([order.customer_id, order.buyer_id].filter((v): v is string => Boolean(v)))
    )
    if (candidateCustomerIds.length > 0) {
      const { data: linkedCustomer } = await admin
        .from("customers")
        .select("id")
        .in("id", candidateCustomerIds)
        .or(`user_id.eq.${user.id},marketplace_user_id.eq.${user.id}`)
        .limit(1)
        .maybeSingle()
      isBuyer = Boolean(linkedCustomer)
    }
  }
  let isPartnerMember = false
  if (order.partner_id) {
    const { data: pu } = await admin
      .from("partner_users")
      .select("role_id")
      .eq("partner_id", order.partner_id)
      .eq("user_id", user.id)
      .maybeSingle()
    isPartnerMember = Boolean(pu)
  }

  if (!isBuyer && !isPartnerMember) {
    return NextResponse.json({ error: "Sem permissão para acessar este dossiê" }, { status: 403 })
  }

  const mode: "buyer" | "seller" =
    requestedMode === "seller" && isPartnerMember
      ? "seller"
      : requestedMode === "buyer" && isBuyer
        ? "buyer"
        : isPartnerMember && !isBuyer
          ? "seller"
          : "buyer"

  const [storeRes, returnsRes, otpRes, chargebackRes] = await Promise.all([
    order.store_id
      ? admin
        .from("stores")
        .select("id, name, cnpj, cpf, phone, addresses!store_id!left(street, number, neighborhood, city, state, zip_code)")
        .eq("id", order.store_id)
        .maybeSingle()
      : Promise.resolve({ data: null }),
    admin
      .from("return_requests")
      .select("id, status, reason, reason_category, desired_resolution, sla_status, sla_due_at, sla_expired_at, reported_to_dudit_at, created_at")
      .eq("order_id", order.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    admin
      .from("order_delivery_otps")
      .select("delivery_mode, confirmed_at, created_at")
      .eq("order_id", order.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from("payment_chargebacks")
      .select("mp_chargeback_id, amount, status, reason, documentation_deadline, created_at")
      .eq("order_id", order.id)
      .order("created_at", { ascending: false })
      .limit(3),
  ])

  const store = storeRes.data as any
  const returns = (returnsRes.data || []) as any[]
  const otp = otpRes.data as any
  const chargebacks = (chargebackRes.data || []) as any[]

  const returnIds = returns.map((r) => r.id)
  let messages: any[] = []
  if (returnIds.length > 0) {
    const { data: msgRows } = await admin
      .from("return_messages")
      .select("sender_role, message, created_at")
      .in("return_request_id", returnIds)
      .order("created_at", { ascending: true })
      .limit(50)
    messages = msgRows || []
  }

  let sellerDocument = "Não informado"
  const rawCnpj = String(store?.cnpj || "").replace(/\D/g, "")
  if (rawCnpj.length === 14) {
    sellerDocument = `CNPJ ${rawCnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")}`
  } else if (store?.cpf) {
    try {
      const dec = String(await decryptCPF(store.cpf)).replace(/\D/g, "")
      if (dec.length === 11) {
        sellerDocument = `CPF ${dec.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4")}`
      }
    } catch {
      sellerDocument = "CPF cadastrado (protegido)"
    }
  }

  const storeAddr = Array.isArray(store?.addresses) ? store.addresses[0] : store?.addresses
  const sellerAddress = storeAddr
    ? [storeAddr.street, storeAddr.number, storeAddr.neighborhood, storeAddr.city, storeAddr.state]
      .filter(Boolean)
      .join(", ")
    : "Não informado"

  const generatedAt = new Date().toISOString()
  const hashPayload = JSON.stringify({
    orderId: order.id,
    orderNumber: order.order_number,
    mpPaymentId: order.mp_payment_id,
    amountPaid: order.amount_paid ?? order.total_amount,
    sellerDocument,
    otpConfirmedAt: otp?.confirmed_at || null,
    returnsCount: returns.length,
    messagesCount: messages.length,
    generatedAt,
  })
  const integrityHash = createHash("sha256").update(hashPayload).digest("hex").slice(0, 24).toUpperCase()

  const title =
    mode === "seller"
      ? `Dossiê de Defesa (Chargeback) - Pedido #${order.order_number || order.id.slice(0, 8)}`
      : `Dossiê Oficial da Transação - Pedido #${order.order_number || order.id.slice(0, 8)}`

  const itemsHtml = ((order.order_items as any[]) || [])
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.product_name)}</td>
        <td style="text-align:center">${escapeHtml(item.quantity)}</td>
        <td style="text-align:right">${escapeHtml(formatMoneyBr(item.product_price))}</td>
        <td style="text-align:right">${escapeHtml(formatMoneyBr(item.subtotal ?? Number(item.product_price) * Number(item.quantity)))}</td>
      </tr>`
    )
    .join("")

  const shipmentsHtml = ((order.order_shipments as any[]) || []).length > 0
    ? ((order.order_shipments as any[]) || [])
      .map(
        (s) => `
          <li>
            <strong>${escapeHtml(s.carrier || s.service_name || "Transportadora")}</strong> - Rastreio:
            <code>${escapeHtml(s.tracking_number || "Não informado")}</code>
            (Status: ${escapeHtml(s.status || "-")} • Entregue em: ${escapeHtml(formatDateTimeBr(s.delivered_at))})
          </li>`
      )
      .join("")
    : "<li>Nenhum código de rastreio cadastrado pela loja até a emissão deste dossiê.</li>"

  const returnsHtml = returns.length > 0
    ? returns
      .map(
        (r) => `
          <tr>
            <td>${escapeHtml(formatDateTimeBr(r.created_at))}</td>
            <td>${escapeHtml(r.reason_category || r.reason || "-")}</td>
            <td>${escapeHtml(r.status)}</td>
            <td>${escapeHtml(r.sla_status === "vencido" ? `Vencido em ${formatDateTimeBr(r.sla_expired_at)}` : r.sla_status || "-")}</td>
          </tr>`
      )
      .join("")
    : `<tr><td colspan="4">Nenhuma solicitação de ocorrência/devolução registrada.</td></tr>`

  const messagesHtml = messages.length > 0
    ? messages
      .map(
        (m) => `
          <div class="msg">
            <div class="msg-meta"><strong>${escapeHtml(m.sender_role === "customer" ? "Comprador" : m.sender_role === "seller" ? "Vendedor" : "Sistema")}</strong> • ${escapeHtml(formatDateTimeBr(m.created_at))}</div>
            <div>${escapeHtml(m.message)}</div>
          </div>`
      )
      .join("")
    : `<p class="muted">Nenhuma mensagem trocada no histórico de ocorrências.</p>`

  const chargebackSectionHtml =
    mode === "seller" && chargebacks.length > 0
      ? `
      <section>
        <h2>Contestações (Chargebacks) Registradas</h2>
        <ul>
          ${chargebacks
        .map(
          (c) => `<li><strong>Chargeback #${escapeHtml(c.mp_chargeback_id)}</strong> - Valor: ${escapeHtml(formatMoneyBr(c.amount))} • Status: ${escapeHtml(c.status)} • Prazo de defesa: ${escapeHtml(formatDateTimeBr(c.documentation_deadline))}</li>`
        )
        .join("")}
        </ul>
      </section>`
      : ""

  const guidanceHtml =
    mode === "buyer"
      ? `
      <section class="guidance">
        <h2>Orientações Práticas para Recuperação de Valor</h2>
        <ul>
          <li><strong>Pagou via Mercado Pago:</strong> acesse o app do Mercado Pago → <em>Atividade</em> → localize o pagamento <code>${escapeHtml(order.mp_payment_id || "não informado")}</code> → <em>Preciso de ajuda / Abrir reclamação</em> e anexe este PDF.</li>
          <li><strong>Pagou com Cartão de Crédito:</strong> contate o banco emissor para solicitar contestação (chargeback) por desacordo comercial anexando este dossiê.</li>
          <li><strong>Pagou via Pix em caso de golpe/loja falsa:</strong> solicite o <strong>MED (Mecanismo Especial de Devolução)</strong> diretamente no seu banco (prazo de até 80 dias). Para desacordo comercial comum com loja estabelecida, utilize <strong>Consumidor.gov.br</strong>, <strong>Procon</strong> ou <strong>Juizado Especial Cível (JEC)</strong> anexando este documento.</li>
        </ul>
      </section>`
      : `
      <section class="guidance">
        <h2>Uso deste Dossiê para Defesa de Chargeback</h2>
        <p>Envie este documento (PDF) junto à contestação no painel do Mercado Pago dentro do prazo limite informado. Ele comprova os registros técnicos da plataforma, rastreamento e eventual validação presencial por código OTP de 6 dígitos.</p>
      </section>`

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #18181b; background: #f4f4f5; margin: 0; padding: 24px; }
    .sheet { max-width: 860px; margin: 0 auto; background: #ffffff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 32px; }
    .topbar { display: flex; justify-content: space-between; align-items: center; gap: 16px; border-bottom: 1px solid #e4e4e7; padding-bottom: 16px; margin-bottom: 24px; }
    .badge { display: inline-block; background: #f4f4f5; border: 1px solid #e4e4e7; border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; }
    .print-btn { background: #18181b; color: #ffffff; border: none; border-radius: 10px; padding: 10px 16px; font-size: 13px; font-weight: 600; cursor: pointer; }
    h1 { font-size: 20px; margin: 0 0 4px 0; }
    h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.04em; color: #52525b; border-bottom: 1px solid #e4e4e7; padding-bottom: 6px; margin: 24px 0 12px 0; }
    .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .box { background: #fafafa; border: 1px solid #e4e4e7; border-radius: 10px; padding: 12px; font-size: 13px; }
    .label { font-size: 11px; color: #71717a; display: block; margin-bottom: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border-bottom: 1px solid #e4e4e7; padding: 8px 6px; text-align: left; }
    th { font-size: 11px; text-transform: uppercase; color: #71717a; }
    .msg { border: 1px solid #e4e4e7; border-radius: 8px; padding: 10px; margin-bottom: 8px; font-size: 13px; }
    .msg-meta { font-size: 11px; color: #71717a; margin-bottom: 4px; }
    .guidance { background: #fafafa; border: 1px solid #e4e4e7; border-radius: 12px; padding: 16px; margin-top: 24px; font-size: 13px; line-height: 1.5; }
    .footer { margin-top: 28px; padding-top: 14px; border-top: 1px solid #e4e4e7; font-size: 11px; color: #71717a; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    .muted { color: #71717a; font-size: 13px; }
    code { background: #f4f4f5; padding: 2px 5px; border-radius: 4px; font-size: 12px; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border: none; border-radius: 0; padding: 0; }
      .print-btn { display: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="topbar">
      <div>
        <span class="badge">Dudit • Registro Técnico Auditado</span>
        <h1>${escapeHtml(title)}</h1>
        <div class="muted">Emitido em ${escapeHtml(formatDateTimeBr(generatedAt))} • Código de integridade: <code>${escapeHtml(integrityHash)}</code></div>
      </div>
      <button class="print-btn" onclick="window.print()">Salvar como PDF / Imprimir</button>
    </div>

    <div class="grid">
      <div class="box">
        <span class="label">Vendedor / Estabelecimento</span>
        <strong>${escapeHtml(store?.name || "Loja parceira")}</strong><br/>
        ${escapeHtml(sellerDocument)}<br/>
        Endereço: ${escapeHtml(sellerAddress)}<br/>
        Telefone: ${escapeHtml(store?.phone || "Não informado")}
      </div>
      <div class="box">
        <span class="label">Dados do Pedido & Pagamento</span>
        Pedido: <strong>#${escapeHtml(order.order_number || order.id.slice(0, 8))}</strong> (${escapeHtml(formatDateTimeBr(order.created_at))})<br/>
        Valor pago: <strong>${escapeHtml(formatMoneyBr(order.amount_paid ?? order.total_amount))}</strong><br/>
        Meio / Provedor: ${escapeHtml(order.payment_method || "-")} (${escapeHtml(order.payment_provider || "direto")})<br/>
        ID Pagamento MP: <code>${escapeHtml(order.mp_payment_id || "Não aplicável")}</code>
      </div>
    </div>

    <h2>Itens do Pedido</h2>
    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th style="text-align:center">Qtd</th>
          <th style="text-align:right">Unitário</th>
          <th style="text-align:right">Subtotal</th>
        </tr>
      </thead>
      <tbody>${itemsHtml}</tbody>
    </table>

    <h2>Entrega, Rastreamento e Confirmação Presencial (PIN 6 Dígitos)</h2>
    <div class="box" style="margin-bottom:10px">
      Modalidade: <strong>${escapeHtml(order.delivery_type || "-")}</strong> •
      Status atual: <strong>${escapeHtml(order.delivery_status || "-")}</strong> •
      Prazo de postagem: <strong>${escapeHtml(formatDateTimeBr(order.posting_deadline_at))}</strong><br/>
      Confirmação por código OTP (6 dígitos):
      <strong>${otp?.confirmed_at ? `VALIDADO em ${escapeHtml(formatDateTimeBr(otp.confirmed_at))} (${escapeHtml(otp.delivery_mode)})` : "Não confirmado por OTP"}</strong>
    </div>
    <ul>${shipmentsHtml}</ul>

    <h2>Ocorrências e Cumprimento do SLA (Prazo Dudit: Até 2 Dias Úteis)</h2>
    <table>
      <thead>
        <tr>
          <th>Abertura</th>
          <th>Motivo</th>
          <th>Status</th>
          <th>SLA (2 dias úteis)</th>
        </tr>
      </thead>
      <tbody>${returnsHtml}</tbody>
    </table>

    <h2>Histórico de Mensagens da Ocorrência</h2>
    ${messagesHtml}

    ${chargebackSectionHtml}
    ${guidanceHtml}

    <div class="footer">
      <span>A Dudit atua como provedora de tecnologia de vitrine e registra logs técnicos auditáveis da transação.</span>
      <span>SHA-256: ${escapeHtml(integrityHash)}</span>
    </div>
  </div>
</body>
</html>`

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  })
}
