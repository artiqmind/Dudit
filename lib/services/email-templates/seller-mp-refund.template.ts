/**
 * Email templates for Seller-Initiated Order/Return Refunds (sent via SMTP2GO):
 *
 * 1. Seller 6-digit OTP security confirmation email (lists every selected payment method & amount).
 * 2. Customer notification email explaining the refund processed by the store (Mercado Pago and/or direct/manual).
 */

function escapeHtml(value: string | null | undefined): string {
  if (!value) return ""
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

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

  const legsHtml =
    legs.length > 0
      ? `<tr>
          <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; vertical-align: top; border-bottom: 1px solid #E5E7EB;">Meios selecionados</td>
          <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">
            ${legs
              .map(
                (leg) =>
                  `<div style="margin-bottom: 4px;"><strong>${escapeHtml(leg.label)}</strong>: ${escapeHtml(formatBRL(leg.amount))} <span style="color:#6B7280; font-size:11.5px;">(${leg.kind === "mercadopago" ? `Estorno automático MP${leg.mpPaymentId ? ` • ID ${escapeHtml(leg.mpPaymentId)}` : ""}` : "Registro manual/direto"})</span></div>`,
              )
              .join("")}
          </td>
        </tr>`
      : params.mpPaymentId
        ? `<tr>
            <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">ID Pagamento MP</td>
            <td style="padding: 9px 14px; font-size: 13px; color: #111827; font-family: monospace; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.mpPaymentId)}</td>
          </tr>`
        : ""

  return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="pt-BR">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Código de Segurança — Reembolso do Pedido #${escapeHtml(params.orderNumber)}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F4F4F5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; width: 100% !important;">
  <center>
    <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F4F4F5;">
      <tr>
        <td align="center" valign="top" style="padding: 28px 14px; border-top: 4px solid #DC2626;">
          <table border="0" cellpadding="0" cellspacing="0" style="max-width: 580px; width: 100%; background-color: #FFFFFF; border-radius: 14px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06); overflow: hidden;">
            <tr>
              <td style="padding: 24px 32px 18px; text-align: center; border-bottom: 1px solid #F3F4F6;">
                <img src="https://dudit.com.br/images/Logo.png" alt="Dudit" style="max-width: 112px; height: auto;" />
                <div style="margin-top: 10px;">
                  <span style="display: inline-block; background-color: #FEE2E2; color: #991B1B; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.7px; padding: 4px 10px; border-radius: 999px;">
                    Confirmação de Reembolso • ERP Dudit
                  </span>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding: 28px 32px; color: #1F2937; font-size: 14px; line-height: 1.6;">
                <h1 style="margin: 0 0 12px; color: #111827; font-size: 20px; font-weight: 700; text-align: center;">
                  ${greeting} Confirme o reembolso do pedido #${escapeHtml(params.orderNumber)}
                </h1>
                <p style="margin: 0 0 18px; color: #4B5563; text-align: center;">
                  Uma solicitação de reembolso da loja <strong>${escapeHtml(params.storeName)}</strong> foi iniciada no seu ERP Dudit. Confira <strong>todos os valores e meios abaixo</strong> antes de digitar o código.
                </p>

                <div style="background-color: #FEF2F2; border: 2px dashed #EF4444; border-radius: 12px; padding: 22px; text-align: center; margin: 20px 0;">
                  <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; color: #991B1B;">
                    Código de Confirmação
                  </p>
                  <p style="margin: 0; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #DC2626; line-height: 1;">
                    ${escapeHtml(params.code)}
                  </p>
                  <p style="margin: 10px 0 0; font-size: 12px; font-weight: 600; color: #991B1B;">
                    Válido por ${params.expirationMinutes} minutos • Uso único e vinculado a este valor exato
                  </p>
                </div>

                <div style="background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px; overflow: hidden; margin: 20px 0;">
                  <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; width: 38%; border-bottom: 1px solid #E5E7EB;">Total a reembolsar</td>
                      <td style="padding: 9px 14px; font-size: 15px; color: #DC2626; font-weight: 800; border-bottom: 1px solid #E5E7EB;">${escapeHtml(formattedAmount)} (${escapeHtml(refundTypeLabel)})</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Pedido</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; font-weight: 600; border-bottom: 1px solid #E5E7EB;">#${escapeHtml(params.orderNumber)}${params.returnCode ? ` • ${escapeHtml(params.returnCode)}` : ""}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Loja</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.storeName)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Cliente</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.customerName)}</td>
                    </tr>
                    ${legsHtml}
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600;">Motivo registrado</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; white-space: pre-wrap;">${escapeHtml(params.reason)}</td>
                    </tr>
                  </table>
                </div>

                <div style="background-color: #FFFBEB; border-left: 4px solid #F59E0B; border-radius: 6px; padding: 12px 14px; margin: 18px 0; font-size: 12.5px; color: #92400E;">
                  <strong>Atenção:</strong> ${
                    hasMp
                      ? "Esta operação estorna dinheiro real diretamente na sua conta Mercado Pago e é irreversível."
                      : "Esta operação registra o reembolso no histórico e financeiro do pedido e notifica o cliente."
                  } Nunca compartilhe este código com terceiros. Se você não solicitou este reembolso, <strong>ignore este e-mail</strong> e altere sua senha imediatamente.
                </div>

                <p style="margin: 16px 0 0; font-size: 12px; color: #6B7280;">
                  Solicitante: ${escapeHtml(params.sellerEmail)} • IP: ${escapeHtml(params.ipAddress)} • Data: ${escapeHtml(timestamp)}
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #F9FAFB; padding: 18px 32px; text-align: center; color: #9CA3AF; font-size: 12px; border-top: 1px solid #F3F4F6;">
                <p style="margin: 0;">© ${new Date().getFullYear()} Dudit • Segurança Financeira do Vendedor</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </center>
</body>
</html>`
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

  const legsHtml =
    legs.length > 0
      ? `<tr>
          <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; vertical-align: top; border-bottom: 1px solid #E5E7EB;">Detalhamento</td>
          <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">
            ${legs
              .map((leg) => {
                const detail =
                  leg.kind === "mercadopago"
                    ? `${leg.mpStatus === "in_process" ? "Em processamento (Pix)" : "Aprovado MP"}${leg.mpRefundId ? ` • ID ${escapeHtml(leg.mpRefundId)}` : ""}`
                    : "Reembolso direto/manual"
                return `<div style="margin-bottom: 4px;"><strong>${escapeHtml(leg.label)}</strong>: ${escapeHtml(formatBRL(leg.amount))} <span style="color:#6B7280; font-size:11.5px;">(${detail})</span></div>`
              })
              .join("")}
          </td>
        </tr>`
      : `${
          params.paymentMethodLabel
            ? `<tr>
                <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Meio de pagamento</td>
                <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.paymentMethodLabel)}</td>
              </tr>`
            : ""
        }${
          params.mpRefundId
            ? `<tr>
                <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">ID Reembolso MP</td>
                <td style="padding: 9px 14px; font-size: 13px; color: #111827; font-family: monospace; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.mpRefundId)}</td>
              </tr>`
            : ""
        }`

  return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="pt-BR">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reembolso realizado — Pedido #${escapeHtml(params.orderNumber)}</title>
  <style type="text/css">
    @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap');
    body, table, td, p, a, li {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
      font-family: 'Montserrat', Arial, sans-serif;
    }
    @media only screen and (max-width: 480px) {
      .bodyContent { padding: 24px 20px !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #F4F4F5; width: 100% !important;">
  <center>
    <table align="center" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F4F4F5;">
      <tr>
        <td align="center" valign="top" style="padding: 30px 15px; border-top: 4px solid #79c325;">
          <table border="0" cellpadding="0" cellspacing="0" style="max-width: 580px; width: 100%; background-color: #FFFFFF; border-radius: 16px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06); overflow: hidden;">
            <tr>
              <td style="padding: 26px 32px 18px; text-align: center; border-bottom: 1px solid #F3F4F6;">
                <img src="https://dudit.com.br/images/Logo.png" alt="Dudit" style="max-width: 120px; height: auto;" />
              </td>
            </tr>
            <tr>
              <td class="bodyContent" style="padding: 32px; color: #1F2937; font-size: 14.5px; line-height: 1.65;">
                <h1 style="margin: 0 0 14px; color: #111827; font-size: 20px; font-weight: 700;">
                  ${greeting} Seu reembolso foi realizado!
                </h1>
                <p style="margin: 0 0 16px;">
                  A loja <strong>${escapeHtml(params.storeName)}</strong> processou um reembolso <strong>${escapeHtml(refundTypeLabel.toLowerCase())}</strong> de <strong>${escapeHtml(formattedAmount)}</strong> referente ao pedido <strong>#${escapeHtml(params.orderNumber)}</strong>.
                </p>

                <div style="background-color: #F0FDF4; border: 1px solid #BBF7D0; border-left: 4px solid #16A34A; border-radius: 10px; padding: 16px 18px; margin: 20px 0;">
                  <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #166534;">
                    Status do Reembolso
                  </p>
                  <p style="margin: 0; font-size: 14px; font-weight: 700; color: #14532D;">
                    ${escapeHtml(statusLabel)}
                  </p>
                  <p style="margin: 8px 0 0; font-size: 13px; color: #166534;">
                    ${escapeHtml(settlementNote)}
                  </p>
                </div>

                <div style="background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px; overflow: hidden; margin: 20px 0;">
                  <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; width: 40%; border-bottom: 1px solid #E5E7EB;">Valor reembolsado</td>
                      <td style="padding: 9px 14px; font-size: 15px; color: #16A34A; font-weight: 800; border-bottom: 1px solid #E5E7EB;">${escapeHtml(formattedAmount)} (${escapeHtml(refundTypeLabel)})</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Pedido</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; font-weight: 600; border-bottom: 1px solid #E5E7EB;">#${escapeHtml(params.orderNumber)}${params.returnCode ? ` • ${escapeHtml(params.returnCode)}` : ""}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Loja</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.storeName)}</td>
                    </tr>
                    ${legsHtml}
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Motivo informado</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; white-space: pre-wrap; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.reason)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600;">Data e hora</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827;">${escapeHtml(executedDate)}</td>
                    </tr>
                  </table>
                </div>

                <div style="text-align: center; margin: 26px 0 18px;">
                  <a href="${escapeHtml(params.orderUrl)}" style="display: inline-block; background-color: #79c325; color: #FFFFFF !important; text-decoration: none; font-weight: 700; font-size: 14.5px; padding: 13px 26px; border-radius: 12px;">
                    Acompanhar pedido na Dudit
                  </a>
                </div>

                <p style="margin: 18px 0 0; font-size: 12.5px; color: #6B7280;">
                  Este reembolso também foi registrado no histórico do seu pedido na Dudit. Se precisar de ajuda, você pode consultar o pedido diretamente na sua conta.
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #F9FAFB; padding: 20px 32px; text-align: center; color: #9CA3AF; font-size: 12px; border-top: 1px solid #F3F4F6;">
                <p style="margin: 0 0 4px 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>
                <p style="margin: 0;">Comprovante de reembolso de pedido.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </center>
</body>
</html>`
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
