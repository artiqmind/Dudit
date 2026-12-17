/**
 * Email templates for Super-Admin Mercado Pago Return Refunds:
 *
 * 1. Super-Admin 6-digit OTP security confirmation email (sent via Cloudflare Email Sending).
 * 2. Partner notification email explaining Dudit's mediation refund (sent via SMTP2GO).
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

  return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="pt-BR">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Código de Segurança — Reembolso Mercado Pago (${escapeHtml(params.returnCode)})</title>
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
                    Ação Financeira Crítica • Super-Admin
                  </span>
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding: 28px 32px; color: #1F2937; font-size: 14px; line-height: 1.6;">
                <h1 style="margin: 0 0 12px; color: #111827; font-size: 20px; font-weight: 700; text-align: center;">
                  Confirme o Reembolso via Mercado Pago
                </h1>
                <p style="margin: 0 0 18px; color: #4B5563; text-align: center;">
                  Uma autorização de reembolso real no Mercado Pago foi solicitada no painel Super-Admin da Dudit. Confira <strong>todos os dados abaixo</strong> antes de digitar o código.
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
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; width: 40%; border-bottom: 1px solid #E5E7EB;">Valor a estornar</td>
                      <td style="padding: 9px 14px; font-size: 15px; color: #DC2626; font-weight: 800; border-bottom: 1px solid #E5E7EB;">${escapeHtml(formattedAmount)} (${escapeHtml(refundTypeLabel)})</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Solicitação</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; font-weight: 600; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.returnCode)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Pedido</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">#${escapeHtml(params.orderNumber)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Loja / Parceiro</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.storeName)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Cliente</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.customerName)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">ID Pagamento MP</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; font-family: monospace; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.mpPaymentId)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600;">Motivo registrado</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; white-space: pre-wrap;">${escapeHtml(params.reason)}</td>
                    </tr>
                  </table>
                </div>

                <div style="background-color: #FFFBEB; border-left: 4px solid #F59E0B; border-radius: 6px; padding: 12px 14px; margin: 18px 0; font-size: 12.5px; color: #92400E;">
                  <strong>Atenção:</strong> Esta operação movimenta dinheiro real na conta Mercado Pago do vendedor e é irreversível. Se você não reconhece esta solicitação, <strong>ignore este e-mail</strong> e verifique imediatamente a segurança da sua conta Super-Admin.
                </div>

                <p style="margin: 16px 0 0; font-size: 12px; color: #6B7280;">
                  Solicitante: ${escapeHtml(params.adminEmail)} • IP: ${escapeHtml(params.ipAddress)} • Data: ${escapeHtml(timestamp)}
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #F9FAFB; padding: 18px 32px; text-align: center; color: #9CA3AF; font-size: 12px; border-top: 1px solid #F3F4F6;">
                <p style="margin: 0;">© ${new Date().getFullYear()} Dudit • Segurança Super-Admin (Cloudflare Email Sending)</p>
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

  return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="pt-BR">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reembolso realizado pela mediação Dudit — Pedido #${escapeHtml(params.orderNumber)}</title>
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
        <td align="center" valign="top" style="padding: 30px 15px; border-top: 4px solid #DC2626;">
          <table border="0" cellpadding="0" cellspacing="0" style="max-width: 580px; width: 100%; background-color: #FFFFFF; border-radius: 16px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06); overflow: hidden;">
            <tr>
              <td style="padding: 26px 32px 18px; text-align: center; border-bottom: 1px solid #F3F4F6;">
                <img src="https://dudit.com.br/images/Logo.png" alt="Dudit" style="max-width: 120px; height: auto;" />
              </td>
            </tr>
            <tr>
              <td class="bodyContent" style="padding: 32px; color: #1F2937; font-size: 14.5px; line-height: 1.65;">
                <h1 style="margin: 0 0 14px; color: #111827; font-size: 20px; font-weight: 700;">
                  ${greeting} A equipe Dudit realizou um reembolso em uma disputa da ${escapeHtml(params.storeName)}
                </h1>
                <p style="margin: 0 0 16px;">
                  Informamos que, após análise das evidências e do histórico da solicitação <strong>${escapeHtml(params.returnCode)}</strong> referente ao pedido <strong>#${escapeHtml(params.orderNumber)}</strong>, a equipe de mediação da <strong>Dudit</strong> executou o estorno diretamente via <strong>Mercado Pago</strong> para o comprador.
                </p>

                <div style="background-color: #FEF2F2; border: 1px solid #FECACA; border-left: 4px solid #DC2626; border-radius: 10px; padding: 16px 18px; margin: 20px 0;">
                  <p style="margin: 0 0 6px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #991B1B;">
                    Motivo da intervenção da Dudit
                  </p>
                  <p style="margin: 0; font-size: 14px; color: #7F1D1D; white-space: pre-wrap;">
                    ${escapeHtml(params.reason)}
                  </p>
                </div>

                <div style="background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 10px; overflow: hidden; margin: 20px 0;">
                  <table width="100%" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; width: 42%; border-bottom: 1px solid #E5E7EB;">Valor reembolsado</td>
                      <td style="padding: 9px 14px; font-size: 15px; color: #111827; font-weight: 800; border-bottom: 1px solid #E5E7EB;">${escapeHtml(formattedAmount)} (${escapeHtml(refundTypeLabel)})</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Status no Mercado Pago</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">${escapeHtml(statusLabel)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Solicitação / Pedido</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.returnCode)} • Pedido #${escapeHtml(params.orderNumber)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">Cliente</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.customerName)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">ID Pagamento MP</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; font-family: monospace; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.mpPaymentId)}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600; border-bottom: 1px solid #E5E7EB;">ID Reembolso MP</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827; font-family: monospace; border-bottom: 1px solid #E5E7EB;">${escapeHtml(params.mpRefundId || "N/A")}</td>
                    </tr>
                    <tr>
                      <td style="padding: 9px 14px; font-size: 13px; color: #6B7280; font-weight: 600;">Data e hora</td>
                      <td style="padding: 9px 14px; font-size: 13px; color: #111827;">${escapeHtml(executedDate)}</td>
                    </tr>
                  </table>
                </div>

                <p style="margin: 0 0 16px; font-size: 13.5px; color: #4B5563;">
                  O valor foi debitado/estornado diretamente na transação original da sua conta <strong>Mercado Pago</strong> conectada à Dudit, e toda a ação foi registrada de forma transparente no <strong>histórico da devolução</strong> para você e para o cliente.
                </p>

                <div style="text-align: center; margin: 26px 0 18px;">
                  <a href="${escapeHtml(params.returnUrl)}" style="display: inline-block; background-color: #79c325; color: #FFFFFF !important; text-decoration: none; font-weight: 700; font-size: 14.5px; padding: 13px 26px; border-radius: 12px;">
                    Ver detalhes da devolução no ERP
                  </a>
                </div>

                <p style="margin: 18px 0 0; font-size: 12.5px; color: #6B7280;">
                  Caso tenha dúvidas ou queira apresentar informações adicionais sobre esta mediação, entre em contato com o suporte oficial da Dudit informando o código <strong>${escapeHtml(params.returnCode)}</strong>.
                </p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #F9FAFB; padding: 20px 32px; text-align: center; color: #9CA3AF; font-size: 12px; border-top: 1px solid #F3F4F6;">
                <p style="margin: 0 0 4px 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>
                <p style="margin: 0;">Notificação oficial de mediação e estorno.</p>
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
