/**
 * Email templates for Super-Admin Mercado Pago Return Refunds:
 *
 * 1. Super-Admin 6-digit OTP security confirmation email (sent via Cloudflare Email Sending).
 * 2. Partner notification email explaining Dudit's mediation refund (sent via SMTP2GO).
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

// ============================================================================
// 1. SUPER-ADMIN OTP EMAIL (Cloudflare Email Sending)
// ============================================================================

export interface SuperAdminRefundOtpEmailParams {
  code: string
  expirationMinutes: number
  returnCode: string
  orderNumber: string
  storeName: string
  customerName: string
  mpPaymentId: string
  refundType: "full" | "partial"
  amount: number
  reason: string
  adminEmail: string
  ipAddress: string
}

export function getSuperAdminRefundOtpEmailHtml(params: SuperAdminRefundOtpEmailParams): string {
  const refundTypeLabel = params.refundType === "full" ? "Integral" : "Parcial"
  const formattedAmount = formatBRL(params.amount)
  const timestamp = formatDateTimePtBr(new Date())

  const rows: InfoTableRow[] = [
    {
      label: "Valor a estornar",
      value: `<strong>${escapeHtml(formattedAmount)}</strong> (${escapeHtml(refundTypeLabel)})`,
    },
    { label: "Solicitação", value: `<strong>${escapeHtml(params.returnCode)}</strong>` },
    { label: "Pedido", value: `#${escapeHtml(params.orderNumber)}` },
    { label: "Loja / Parceiro", value: escapeHtml(params.storeName) },
    { label: "Cliente", value: escapeHtml(params.customerName) },
    {
      label: "ID Pagamento MP",
      value: `<span style="font-family: monospace;">${escapeHtml(params.mpPaymentId)}</span>`,
    },
    {
      label: "Motivo registrado",
      value: `<span style="white-space: pre-wrap;">${escapeHtml(params.reason)}</span>`,
    },
  ]

  const contentHtml = `
    <p style="text-align: left; margin-top: 0;">
      Uma autorização de reembolso real no Mercado Pago foi solicitada no painel Super-Admin da Dudit. Confira <strong>todos os dados abaixo</strong> antes de digitar o código.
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
      message: "Esta operação movimenta dinheiro real na conta Mercado Pago do vendedor e é irreversível. Se você não reconhece esta solicitação, <strong>ignore este e-mail</strong> e verifique imediatamente a segurança da sua conta Super-Admin.",
    })}

    <p style="text-align: left; margin: 16px 0 0; font-size: 13px; color: #6B7280;">
      Solicitante: ${escapeHtml(params.adminEmail)} • IP: ${escapeHtml(params.ipAddress)} • Data: ${escapeHtml(timestamp)}
    </p>
    <p style="margin-top: 35px;">Ação crítica,<br /><strong>Equipe Dudit</strong></p>`

  return renderDuditEmailLayout({
    title: `Código de Segurança — Reembolso Mercado Pago (${params.returnCode})`,
    heading: "Confirme o Reembolso via Mercado Pago",
    mascot: "DinoPointing.png",
    mascotAlt: "Dudit",
    contentHtml,
    showSocial: false,
    footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
      <p style="margin: 0 0 8px;">Segurança Super-Admin.</p>
      <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
  })
}

export function getSuperAdminRefundOtpEmailText(params: SuperAdminRefundOtpEmailParams): string {
  const refundTypeLabel = params.refundType === "full" ? "Integral" : "Parcial"
  return `CÓDIGO DE SEGURANÇA — REEMBOLSO MERCADO PAGO (SUPER-ADMIN DUDIT)

Código de confirmação: ${params.code}
Válido por ${params.expirationMinutes} minutos (uso único e vinculado a este reembolso exato).

DETALHES DA OPERAÇÃO:
- Valor a estornar: ${formatBRL(params.amount)} (${refundTypeLabel})
- Solicitação: ${params.returnCode}
- Pedido: #${params.orderNumber}
- Loja / Parceiro: ${params.storeName}
- Cliente: ${params.customerName}
- ID Pagamento Mercado Pago: ${params.mpPaymentId}
- Motivo: ${params.reason}

Solicitante: ${params.adminEmail}
IP: ${params.ipAddress}
Data: ${formatDateTimePtBr(new Date())}

ATENÇÃO: Esta operação movimenta dinheiro real e é irreversível. Se você não solicitou este reembolso, ignore este e-mail imediatamente.`
}

// ============================================================================
// 2. PARTNER NOTIFICATION EMAIL (SMTP2GO)
// ============================================================================

export interface PartnerDuditRefundEmailParams {
  recipientName?: string | null
  storeName: string
  returnCode: string
  orderNumber: string
  customerName: string
  refundType: "full" | "partial"
  amount: number
  reason: string
  mpPaymentId: string
  mpRefundId: string | null
  mpStatus: "approved" | "in_process"
  executedAt: string
  returnUrl: string
}

export function getPartnerDuditRefundEmailHtml(params: PartnerDuditRefundEmailParams): string {
  const firstName = params.recipientName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Olá, ${escapeHtml(firstName)}!` : "Olá!"
  const refundTypeLabel = params.refundType === "full" ? "Integral" : "Parcial"
  const formattedAmount = formatBRL(params.amount)
  const executedDate = formatDateTimePtBr(params.executedAt)
  const statusLabel =
    params.mpStatus === "in_process"
      ? "Em processamento no Mercado Pago (Pix/Banco Central)"
      : "Aprovado e estornado via Mercado Pago"

  const rows: InfoTableRow[] = [
    {
      label: "Valor reembolsado",
      value: `<strong>${escapeHtml(formattedAmount)}</strong> (${escapeHtml(refundTypeLabel)})`,
    },
    { label: "Status no Mercado Pago", value: escapeHtml(statusLabel) },
    {
      label: "Solicitação / Pedido",
      value: `${escapeHtml(params.returnCode)} • Pedido #${escapeHtml(params.orderNumber)}`,
    },
    { label: "Cliente", value: escapeHtml(params.customerName) },
    {
      label: "ID Pagamento MP",
      value: `<span style="font-family: monospace;">${escapeHtml(params.mpPaymentId)}</span>`,
    },
    {
      label: "ID Reembolso MP",
      value: `<span style="font-family: monospace;">${escapeHtml(params.mpRefundId || "N/A")}</span>`,
    },
    { label: "Data e hora", value: escapeHtml(executedDate) },
  ]

  const contentHtml = `
    <p style="text-align: left; margin-top: 0;">
      Informamos que, após análise das evidências e do histórico da solicitação <strong>${escapeHtml(params.returnCode)}</strong> referente ao pedido <strong>#${escapeHtml(params.orderNumber)}</strong>, a equipe de mediação da <strong>Dudit</strong> executou o estorno diretamente via <strong>Mercado Pago</strong> para o comprador.
    </p>

    ${infoCardHtml({
      color: "red",
      title: "Motivo da intervenção da Dudit",
      message: `<span style="white-space: pre-wrap;">${escapeHtml(params.reason)}</span>`,
    })}

    ${infoTableHtml(rows, { title: "Resumo do estorno" })}

    <p style="text-align: left; margin: 0 0 16px; font-size: 14px; color: #4B5563;">
      O valor foi debitado/estornado diretamente na transação original da sua conta <strong>Mercado Pago</strong> conectada à Dudit, e toda a ação foi registrada de forma transparente no <strong>histórico da devolução</strong> para você e para o cliente.
    </p>

    <p style="text-align: center; margin: 25px 0;">
      <a href="${escapeHtml(params.returnUrl)}" class="btn">VER DETALHES DA DEVOLUÇÃO NO ERP</a>
    </p>

    <p style="text-align: left; margin: 18px 0 0; font-size: 13px; color: #6B7280;">
      Caso tenha dúvidas ou queira apresentar informações adicionais sobre esta mediação, entre em contato com o suporte oficial da Dudit informando o código <strong>${escapeHtml(params.returnCode)}</strong>.
    </p>
    <p style="margin-top: 35px;">Bora crescer juntos,<br /><strong>Equipe Dudit</strong></p>`

  return renderDuditEmailLayout({
    title: `Reembolso realizado pela mediação Dudit — Pedido #${params.orderNumber}`,
    heading: `${greeting} A equipe Dudit realizou um reembolso em uma disputa da ${escapeHtml(params.storeName)}`,
    mascot: "Devolucoes.png",
    mascotAlt: "Dudit",
    contentHtml,
    footerHtml: `<p style="margin: 0 0 8px;">Notificação oficial de mediação e estorno.</p>
      <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
  })
}

export function getPartnerDuditRefundEmailText(params: PartnerDuditRefundEmailParams): string {
  const firstName = params.recipientName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!"
  const refundTypeLabel = params.refundType === "full" ? "Integral" : "Parcial"
  const statusLabel =
    params.mpStatus === "in_process"
      ? "Em processamento no Mercado Pago (Pix/Banco Central)"
      : "Aprovado e estornado via Mercado Pago"

  return `${greeting}

A equipe de mediação da Dudit executou um reembolso via Mercado Pago referente à solicitação ${params.returnCode} (Pedido #${params.orderNumber}) da loja ${params.storeName}.

MOTIVO DA INTERVENÇÃO DA DUDIT:
${params.reason}

RESUMO DO ESTORNO:
- Valor reembolsado: ${formatBRL(params.amount)} (${refundTypeLabel})
- Status no Mercado Pago: ${statusLabel}
- Solicitação: ${params.returnCode}
- Pedido: #${params.orderNumber}
- Cliente: ${params.customerName}
- ID Pagamento Mercado Pago: ${params.mpPaymentId}
- ID Reembolso Mercado Pago: ${params.mpRefundId || "N/A"}
- Data e hora: ${formatDateTimePtBr(params.executedAt)}

O estorno foi realizado diretamente sobre a transação original da sua conta Mercado Pago conectada à Dudit, e a ação está registrada no histórico da devolução para você e para o cliente.

Acompanhe no seu ERP: ${params.returnUrl}

Se tiver dúvidas, fale com o suporte oficial da Dudit informando o código ${params.returnCode}.
© ${new Date().getFullYear()} Dudit`
}
