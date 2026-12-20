/**
 * Email template for Store/Branch Deletion Confirmation Code (2-step verification).
 * Uses the shared Dudit email layout + InfoCard visual system for SMTP2GO.
 */

import {
  escapeHtml,
  infoCardHtml,
  renderDuditEmailLayout,
} from "./dudit-email-layout"

export function getStoreDeletionEmailHtml(
  code: string,
  storeName: string,
  expirationMinutes: number = 15,
): string {
  const safeStoreName = escapeHtml(storeName || "Filial")
  const safeCode = escapeHtml(code)
  const safeMinutes = Number.isFinite(expirationMinutes) ? expirationMinutes : 15

  const contentHtml = `
    <p style="text-align: left; margin-top: 0;">
      Recebemos uma solicitação para excluir definitivamente a filial abaixo e todos os dados vinculados a ela no ERP e no Marketplace:
    </p>

    ${infoCardHtml({
      color: "gray",
      title: "Filial que será excluída",
      align: "center",
      message: `<strong>${safeStoreName}</strong>`,
    })}

    <p style="text-align: left;">
      Para confirmar que você realmente deseja prosseguir com a exclusão desta filial, utilize o código de verificação abaixo:
    </p>

    ${infoCardHtml({
      color: "green",
      title: "Seu código de verificação",
      align: "center",
      message: `<p style="margin: 8px 0 6px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 36px; font-weight: 700; letter-spacing: 8px; line-height: 1; color: #064E3B;">${safeCode}</p>
        <p style="margin: 0; font-size: 13px; font-weight: 600; color: #064E3B;">Válido por ${safeMinutes} minutos</p>`,
    })}

    ${infoCardHtml({
      color: "red",
      title: "⚠️ Atenção",
      message: "Esta ação é definitiva e irreversível. Todos os produtos, serviços, pedidos, clientes, registros financeiros e anúncios desta filial serão excluídos permanentemente. Sua conta principal e demais lojas não serão afetadas.",
    })}

    <p style="text-align: left; font-size: 14px; color: #6B7280; margin-top: 28px; line-height: 1.5;">
      <strong>Não solicitou a exclusão?</strong> Ignore este e-mail imediatamente. A filial continuará ativa e nenhum dado será apagado. Caso suspeite de acesso não autorizado, recomendamos alterar sua senha imediatamente.
    </p>
    <p style="margin-top: 35px;">Até logo,<br /><strong>Equipe Dudit</strong></p>`

  return renderDuditEmailLayout({
    title: `Confirme a exclusão da filial ${storeName || "Filial"} - Dudit`,
    heading: "Confirmação de Exclusão de Filial",
    mascot: "Filiais.png",
    mascotAlt: "Dudit",
    contentHtml,
    footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
      <p style="margin: 0 0 8px;">Esta é uma mensagem automática de segurança. Não responda a este e-mail.</p>
      <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
  })
}

export function getStoreDeletionEmailText(
  code: string,
  storeName: string,
  expirationMinutes: number = 15,
): string {
  const name = storeName || "Filial"
  return `Confirmação de Exclusão de Filial - Dudit

Recebemos uma solicitação para excluir definitivamente a filial "${name}" e todos os dados vinculados a ela no ERP e no Marketplace.

Seu código de confirmação é:
${code}

Este código é válido por ${expirationMinutes} minutos.

ATENÇÃO: Esta ação é definitiva e irreversível. Todos os produtos, serviços, pedidos, clientes, registros financeiros e anúncios desta filial serão excluídos permanentemente. Sua conta principal e demais lojas não serão afetadas.

Se você NÃO solicitou a exclusão desta filial, ignore este e-mail. Nenhum dado será apagado e recomendamos alterar sua senha por segurança.

© ${new Date().getFullYear()} Dudit - Mensagem automática de segurança.`
}
