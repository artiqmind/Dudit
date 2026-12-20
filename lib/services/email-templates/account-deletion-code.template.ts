/**
 * Email template for Account Deletion Confirmation Code (2-step verification)
 * Uses the shared Dudit email layout + InfoCard visual system for SMTP2GO.
 */

import {
  escapeHtml,
  infoCardHtml,
  renderDuditEmailLayout,
} from "./dudit-email-layout"

export function getAccountDeletionEmailHtml(code: string, expirationMinutes: number = 15): string {
  const safeCode = escapeHtml(code)
  const safeMinutes = Number.isFinite(expirationMinutes) ? expirationMinutes : 15

  const contentHtml = `
    <p style="text-align: left; margin-top: 0;">
      Recebemos uma solicitação para excluir definitivamente sua conta e todos os dados associados na plataforma Dudit.
    </p>
    <p style="text-align: left;">
      Para confirmar que você realmente deseja prosseguir com a exclusão, utilize o código de verificação abaixo:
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
      message: "A exclusão de conta é uma ação definitiva e irreversível. Após a confirmação, seus acessos, produtos, serviços e dados serão excluídos permanentemente.",
    })}

    <p style="text-align: left; font-size: 14px; color: #6B7280; margin-top: 28px; line-height: 1.5;">
      <strong>Não solicitou a exclusão?</strong> Ignore este e-mail imediatamente. Sua conta continuará ativa e nenhum dado será apagado. Caso suspeite de acesso não autorizado, recomendamos alterar sua senha imediatamente.
    </p>
    <p style="margin-top: 35px;">Até logo,<br /><strong>Equipe Dudit</strong></p>`

  return renderDuditEmailLayout({
    title: "Confirme a exclusão da sua conta Dudit",
    heading: "Confirmação de Exclusão de Conta",
    mascot: "Ops.png",
    mascotAlt: "Dudit",
    contentHtml,
    footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
      <p style="margin: 0 0 8px;">Esta é uma mensagem automática de segurança. Não responda a este e-mail.</p>
      <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
  })
}

export function getAccountDeletionEmailText(code: string, expirationMinutes: number = 15): string {
  return `Confirmação de Exclusão de Conta - Dudit

Recebemos uma solicitação para excluir definitivamente sua conta e todos os dados associados na plataforma Dudit.

Seu código de confirmação é:
${code}

Este código é válido por ${expirationMinutes} minutos.

ATENÇÃO: A exclusão de conta é definitiva e irreversível.

Se você NÃO solicitou a exclusão da sua conta, ignore este e-mail. Nenhum dado será apagado e recomendamos alterar sua senha por segurança.

© ${new Date().getFullYear()} Dudit - Mensagem automática de segurança.`
}
