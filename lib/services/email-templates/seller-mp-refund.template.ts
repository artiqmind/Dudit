/**
 * Email templates for Seller-Initiated Order/Return Refunds (sent via SMTP2GO):
 *
 * 1. Seller 6-digit OTP security confirmation email (lists every selected payment method & amount).
 * 2. Customer notification email explaining the refund processed by the store (Mercado Pago and/or direct/manual).
 *
 * Both use the shared Dudit email layout + InfoCard visual system.
 */

import {
  escapeHtml,
  infoCardHtml,
  infoTableHtml,
  renderDuditEmailLayout,
  type InfoTableRow,
} from "./dudit-email-layout"

function formatBRL(value: number): string {
  return Number(value || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  })
}

function formatDateTimePtBr(date?: string | Date | null): string {
  const target = date ? new Date(date) : new Date()
  if (Number.isNaN(target.getTime())) return ""
  return target.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  })
}

export interface RefundEmailLegLine {
  kind: "mercadopago" | "manual"
  label: string
  amount: number
  mpPaymentId?: string | null
  mpRefundId?: string | null
  mpStatus?: "approved" | "in_process" | null
}

// ============================================================================
// 1. SELLER OTP SECURITY EMAIL (SMTP2GO)
// ============================================================================

export interface SellerRefundOtpEmailParams {
  code: string
  expirationMinutes: number
  orderNumber: string
  returnCode?: string | null
  storeName: string
  customerName: string
  mpPaymentId?: string | null
  refundType: "full" | "partial"
  amount: number
  legs?: RefundEmailLegLine[]
  reason: string
  sellerName?: string | null
  sellerEmail: string
  ipAddress: string
}

export function getSellerRefundOtpEmailHtml(params: SellerRefundOtpEmailParams): string {
  const firstName = params.sellerName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Olá, ${escapeHtml(firstName)}!` : "Olá!"
  const refundTypeLabel = params.refundType === "full" ? "Integral" : "Parcial"
  const formattedAmount = formatBRL(params.amount)
  const timestamp = formatDateTimePtBr(new Date())
  const legs = Array.isArray(params.legs) ? params.legs : []
  const hasMp = legs.length > 0 ? legs.some((l) => l.kind === "mercadopago") : Boolean(params.mpPaymentId)

  const rows: InfoTableRow[] = [
    {
      label: "Total a reembolsar",
      value: `<strong>${escapeHtml(formattedAmount)}</strong> (${escapeHtml(refundTypeLabel)})`,
    },
    {
      label: "Pedido",
      value: `<strong>#${escapeHtml(params.orderNumber)}</strong>${params.returnCode ? ` • ${escapeHtml(params.returnCode)}` : ""}`,
    },
    { label: "Loja", value: escapeHtml(params.storeName) },
    { label: "Cliente", value: escapeHtml(params.customerName) },
  ]

  if (legs.length > 0) {
    rows.push({
      label: "Meios selecionados",
      value: legs
        .map(
          (leg) =>
            `<div style="margin-bottom: 4px;"><strong>${escapeHtml(leg.label)}</strong>: ${escapeHtml(formatBRL(leg.amount))} <span style="color:#6B7280; font-size:12px;">(${leg.kind === "mercadopago" ? `Estorno automático MP${leg.mpPaymentId ? ` • ID ${escapeHtml(leg.mpPaymentId)}` : ""}` : "Registro manual/direto"})</span></div>`,
        )
        .join(""),
    })
  } else if (params.mpPaymentId) {
    rows.push({
      label: "ID Pagamento MP",
      value: `<span style="font-family: monospace;">${escapeHtml(params.mpPaymentId)}</span>`,
    })
  }

  rows.push({
    label: "Motivo registrado",
    value: `<span style="white-space: pre-wrap;">${escapeHtml(params.reason)}</span>`,
  })

  const contentHtml = `
    <p style="text-align: left; margin-top: 0;">
      Uma solicitação de reembolso da loja <strong>${escapeHtml(params.storeName)}</strong> foi iniciada no seu ERP Dudit. Confira <strong>todos os valores e meios abaixo</strong> antes de digitar o código.
    </p>

    ${infoCardHtml({
      color: "green",
      title: "Código de Confirmação",
      align: "center",
      message: `<p style="margin: 8px 0 6px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 36px; font-weight: 700; letter-spacing: 8px; line-height: 1; color: #064E3B;">${escapeHtml(params.code)}</p>
        <p style="margin: 0; font-size: 13px; font-weight: 600; color: #064E3B;">Válido por ${Number(params.expirationMinutes)} minutos • Uso único e vinculado a este valor exato</p>`,
    })}

    ${infoTableHtml(rows, { title: "Detalhes da operação" })}

    ${infoCardHtml({
      color: "red",
      title: "Atenção",
      message: `${
        hasMp
          ? "Esta operação estorna dinheiro real diretamente na sua conta Mercado Pago e é irreversível."
          : "Esta operação registra o reembolso no histórico e financeiro do pedido e notifica o cliente."
      } Nunca compartilhe este código com terceiros. Se você não solicitou este reembolso, <strong>ignore este e-mail</strong> e altere sua senha imediatamente.`,
    })}

    <p style="text-align: left; margin: 16px 0 0; font-size: 13px; color: #6B7280;">
      Solicitante: ${escapeHtml(params.sellerEmail)} • IP: ${escapeHtml(params.ipAddress)} • Data: ${escapeHtml(timestamp)}
    </p>
    <p style="margin-top: 35px;">Bora resolver juntos,<br /><strong>Equipe Dudit</strong></p>`

  return renderDuditEmailLayout({
    title: `Código de Segurança — Reembolso do Pedido #${params.orderNumber}`,
    heading: `${greeting} Confirme o reembolso do pedido #${escapeHtml(params.orderNumber)}`,
    mascot: "DinoPointing.png",
    mascotAlt: "Dudit",
    contentHtml,
    showSocial: false,
    footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
      <p style="margin: 0 0 8px;">Segurança Financeira do Vendedor.</p>
      <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
  })
}

export function getSellerRefundOtpEmailText(params: SellerRefundOtpEmailParams): string {
  const firstName = params.sellerName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!"
  const refundTypeLabel = params.refundType === "full" ? "Integral" : "Parcial"
  const legs = Array.isArray(params.legs) ? params.legs : []
  const legsBlock =
    legs.length > 0
      ? `\nMEIOS SELECIONADOS:\n${legs
          .map(
            (l) =>
              `- ${l.label}: ${formatBRL(l.amount)} (${l.kind === "mercadopago" ? `Estorno automático MP${l.mpPaymentId ? ` - ID ${l.mpPaymentId}` : ""}` : "Registro manual/direto"})`,
          )
          .join("\n")}`
      : params.mpPaymentId
        ? `\n- ID Pagamento Mercado Pago: ${params.mpPaymentId}`
        : ""

  return `${greeting}

CÓDIGO DE SEGURANÇA — REEMBOLSO (ERP DUDIT)

Código de confirmação: ${params.code}
Válido por ${params.expirationMinutes} minutos (uso único e vinculado a este reembolso exato).

DETALHES DA OPERAÇÃO:
- Total a reembolsar: ${formatBRL(params.amount)} (${refundTypeLabel})
- Pedido: #${params.orderNumber}${params.returnCode ? ` (${params.returnCode})` : ""}
- Loja: ${params.storeName}
- Cliente: ${params.customerName}${legsBlock}
- Motivo: ${params.reason}

Solicitante: ${params.sellerEmail}
IP: ${params.ipAddress}
Data: ${formatDateTimePtBr(new Date())}

ATENÇÃO: Nunca compartilhe este código. Se você não solicitou este reembolso, ignore este e-mail e altere sua senha.`
}

// ============================================================================
// 2. CUSTOMER REFUND NOTIFICATION EMAIL (SMTP2GO)
// ============================================================================

export interface CustomerSellerRefundEmailParams {
  customerName: string
  storeName: string
  orderNumber: string
  returnCode?: string | null
  refundType: "full" | "partial"
  amount: number
  reason: string
  paymentMethodLabel?: string | null
  mpPaymentId?: string | null
  mpRefundId?: string | null
  mpStatus?: "approved" | "in_process" | null
  legs?: RefundEmailLegLine[]
  executedAt: string
  orderUrl: string
}

export function getCustomerSellerRefundEmailHtml(params: CustomerSellerRefundEmailParams): string {
  const firstName = params.customerName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Olá, ${escapeHtml(firstName)}!` : "Olá!"
  const refundTypeLabel = params.refundType === "full" ? "Integral" : "Parcial"
  const formattedAmount = formatBRL(params.amount)
  const executedDate = formatDateTimePtBr(params.executedAt)
  const legs = Array.isArray(params.legs) ? params.legs : []

  const hasMp = legs.length > 0 ? legs.some((l) => l.kind === "mercadopago") : Boolean(params.mpPaymentId)
  const hasManual = legs.length > 0 ? legs.some((l) => l.kind === "manual") : !hasMp
  const hasInProcess =
    legs.length > 0
      ? legs.some((l) => l.mpStatus === "in_process")
      : params.mpStatus === "in_process"

  const statusLabel = hasMp && hasManual
    ? hasInProcess
      ? "Estorno Mercado Pago em processamento + reembolso manual registrado"
      : "Aprovado no Mercado Pago + reembolso manual registrado"
    : hasMp
      ? hasInProcess
        ? "Em processamento no Mercado Pago (Pix / Banco Central)"
        : "Aprovado e estornado via Mercado Pago"
      : "Reembolso registrado pela loja (pagamento direto/manual)"

  const settlementNote = hasMp && hasManual
    ? "A parte paga via Mercado Pago foi estornada automaticamente pela API do Mercado Pago, e a parte paga por meio direto/manual foi registrada pela loja para devolução direta."
    : hasMp
      ? hasInProcess
        ? "Seu estorno já foi aceito pelo Mercado Pago e está em processamento bancário (Pix). Em breve o valor será creditado automaticamente na conta de origem."
        : "O estorno já foi confirmado pelo Mercado Pago. O prazo de visualização na fatura ou saldo depende do meio de pagamento utilizado (Pix e saldo Mercado Pago costumam cair rapidamente; cartão de crédito pode levar de 1 a 2 faturas conforme a operadora)."
      : "A loja registrou o reembolso do valor pago em meio direto/manual no histórico do pedido. Caso ainda não tenha recebido o repasse diretamente, fale com a loja pelo canal de atendimento."

  const statusColor = hasInProcess ? "orange" : hasMp ? "green" : "blue"

  const rows: InfoTableRow[] = [
    {
      label: "Valor reembolsado",
      value: `<strong>${escapeHtml(formattedAmount)}</strong> (${escapeHtml(refundTypeLabel)})`,
    },
    {
      label: "Pedido",
      value: `<strong>#${escapeHtml(params.orderNumber)}</strong>${params.returnCode ? ` • ${escapeHtml(params.returnCode)}` : ""}`,
    },
    { label: "Loja", value: escapeHtml(params.storeName) },
  ]

  if (legs.length > 0) {
    rows.push({
      label: "Detalhamento",
      value: legs
        .map((leg) => {
          const detail =
            leg.kind === "mercadopago"
              ? `${leg.mpStatus === "in_process" ? "Em processamento (Pix)" : "Aprovado MP"}${leg.mpRefundId ? ` • ID ${escapeHtml(leg.mpRefundId)}` : ""}`
              : "Reembolso direto/manual"
          return `<div style="margin-bottom: 4px;"><strong>${escapeHtml(leg.label)}</strong>: ${escapeHtml(formatBRL(leg.amount))} <span style="color:#6B7280; font-size:12px;">(${detail})</span></div>`
        })
        .join(""),
    })
  } else {
    if (params.paymentMethodLabel) {
      rows.push({ label: "Meio de pagamento", value: escapeHtml(params.paymentMethodLabel) })
    }
    if (params.mpRefundId) {
      rows.push({
        label: "ID Reembolso MP",
        value: `<span style="font-family: monospace;">${escapeHtml(params.mpRefundId)}</span>`,
      })
    }
  }

  rows.push({
    label: "Motivo informado",
    value: `<span style="white-space: pre-wrap;">${escapeHtml(params.reason)}</span>`,
  })
  rows.push({ label: "Data e hora", value: escapeHtml(executedDate) })

  const contentHtml = `
    <p style="text-align: left; margin-top: 0;">
      A loja <strong>${escapeHtml(params.storeName)}</strong> processou um reembolso <strong>${escapeHtml(refundTypeLabel.toLowerCase())}</strong> de <strong>${escapeHtml(formattedAmount)}</strong> referente ao pedido <strong>#${escapeHtml(params.orderNumber)}</strong>.
    </p>

    ${infoCardHtml({
      color: statusColor,
      title: "Status do Reembolso",
      message: `<strong>${escapeHtml(statusLabel)}</strong><br />${escapeHtml(settlementNote)}`,
    })}

    ${infoTableHtml(rows, { title: "Detalhes do reembolso" })}

    <p style="text-align: center; margin: 25px 0;">
      <a href="${escapeHtml(params.orderUrl)}" class="btn">ACOMPANHAR PEDIDO NA DUDIT</a>
    </p>

    <p style="text-align: left; margin: 18px 0 0; font-size: 13px; color: #6B7280;">
      Este reembolso também foi registrado no histórico do seu pedido na Dudit. Se precisar de ajuda, você pode consultar o pedido diretamente na sua conta.
    </p>
    <p style="margin-top: 35px;">Bora crescer juntos,<br /><strong>Equipe Dudit</strong></p>`

  return renderDuditEmailLayout({
    title: `Reembolso realizado — Pedido #${params.orderNumber}`,
    heading: `${greeting} Seu reembolso foi realizado!`,
    mascot: "Devolucoes.png",
    mascotAlt: "Dudit",
    contentHtml,
    footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
      <p style="margin: 0 0 8px;">Comprovante de reembolso de pedido.</p>
      <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
  })
}

export function getCustomerSellerRefundEmailText(params: CustomerSellerRefundEmailParams): string {
  const firstName = params.customerName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!"
  const refundTypeLabel = params.refundType === "full" ? "Integral" : "Parcial"
  const legs = Array.isArray(params.legs) ? params.legs : []

  const hasMp = legs.length > 0 ? legs.some((l) => l.kind === "mercadopago") : Boolean(params.mpPaymentId)
  const hasManual = legs.length > 0 ? legs.some((l) => l.kind === "manual") : !hasMp
  const hasInProcess =
    legs.length > 0
      ? legs.some((l) => l.mpStatus === "in_process")
      : params.mpStatus === "in_process"

  const statusLabel = hasMp && hasManual
    ? hasInProcess
      ? "Estorno Mercado Pago em processamento + reembolso manual registrado"
      : "Aprovado no Mercado Pago + reembolso manual registrado"
    : hasMp
      ? hasInProcess
        ? "Em processamento no Mercado Pago (Pix / Banco Central)"
        : "Aprovado e estornado via Mercado Pago"
      : "Reembolso registrado pela loja (pagamento direto/manual)"

  const legsText =
    legs.length > 0
      ? `\nDETALHAMENTO POR MEIO:\n${legs
          .map(
            (l) =>
              `- ${l.label}: ${formatBRL(l.amount)} (${
                l.kind === "mercadopago"
                  ? `${l.mpStatus === "in_process" ? "Em processamento (Pix)" : "Aprovado MP"}${l.mpRefundId ? ` - ID ${l.mpRefundId}` : ""}`
                  : "Reembolso direto/manual"
              })`,
          )
          .join("\n")}`
      : `${params.paymentMethodLabel ? `\n- Meio de pagamento: ${params.paymentMethodLabel}` : ""}${params.mpPaymentId ? `\n- ID Pagamento MP: ${params.mpPaymentId}` : ""}${params.mpRefundId ? `\n- ID Reembolso MP: ${params.mpRefundId}` : ""}`

  return `${greeting}

A loja ${params.storeName} realizou um reembolso ${refundTypeLabel.toLowerCase()} de ${formatBRL(params.amount)} referente ao pedido #${params.orderNumber}.

RESUMO DO REEMBOLSO:
- Valor reembolsado: ${formatBRL(params.amount)} (${refundTypeLabel})
- Status: ${statusLabel}
- Pedido: #${params.orderNumber}${params.returnCode ? ` (${params.returnCode})` : ""}
- Loja: ${params.storeName}${legsText}
- Motivo: ${params.reason}
- Data e hora: ${formatDateTimePtBr(params.executedAt)}

Acompanhe seu pedido na Dudit: ${params.orderUrl}

© ${new Date().getFullYear()} Dudit`
}
