/**
 * Friendly email templates for automatic showcase pause/restoration
 * due to overdue marketplace return request SLAs.
 */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

export interface ShowcaseSlaPausedEmailParams {
  storeName: string
  overdueCount: number
  recipientName?: string | null
  returnsUrl?: string
}

export function getShowcaseSlaPausedEmailHtml({
  storeName,
  overdueCount,
  recipientName,
  returnsUrl = "https://dudit.com.br/erp/devolucoes",
}: ShowcaseSlaPausedEmailParams): string {
  const safeStoreName = escapeHtml(storeName || "sua loja")
  const firstName = recipientName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Oi, ${escapeHtml(firstName)}!` : "Oi!"
  const countLabel =
    overdueCount === 1
      ? "1 solicitação de devolução ou troca"
      : `${overdueCount} solicitações de devolução ou troca`

  return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="pt-BR">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Pausamos a vitrine da ${safeStoreName} rapidinho</title>
  <style type="text/css">
    @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap');

    body, table, td, p, a, li {
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
      font-family: 'Montserrat', Arial, sans-serif;
    }
    body {
      margin: 0;
      padding: 0;
      background-color: #F4F4F5;
      width: 100% !important;
    }
    #bodyCell {
      padding: 30px 15px;
      border-top: 4px solid #F59E0B;
    }
    #templateContainer {
      max-width: 560px;
      width: 100%;
      background-color: #FFFFFF;
      border-radius: 16px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
      overflow: hidden;
    }
    .headerContent {
      padding: 28px 32px 20px;
      text-align: center;
      border-bottom: 1px solid #F3F4F6;
    }
    .bodyContent {
      padding: 32px;
      color: #1F2937;
      font-size: 15px;
      line-height: 1.65;
    }
    h1 {
      color: #111827;
      font-size: 21px;
      font-weight: 700;
      margin: 0 0 16px;
      text-align: left;
    }
    .highlightBox {
      background-color: #FFFBEB;
      border: 1px solid #FDE68A;
      border-left: 4px solid #F59E0B;
      border-radius: 10px;
      padding: 16px 18px;
      margin: 22px 0;
      font-size: 14px;
      color: #78350F;
      line-height: 1.55;
    }
    .ctaWrapper {
      text-align: center;
      margin: 28px 0 22px;
    }
    .ctaButton {
      display: inline-block;
      background-color: #16A34A;
      color: #FFFFFF !important;
      text-decoration: none;
      font-weight: 700;
      font-size: 15px;
      padding: 14px 28px;
      border-radius: 12px;
    }
    .footerContent {
      background-color: #F9FAFB;
      padding: 20px 32px;
      text-align: center;
      color: #9CA3AF;
      font-size: 12px;
      border-top: 1px solid #F3F4F6;
    }
    @media only screen and (max-width: 480px) {
      .bodyContent {
        padding: 24px 20px !important;
      }
    }
  </style>
</head>
<body>
  <center>
    <table align="center" border="0" cellpadding="0" cellspacing="0" height="100%" width="100%" id="bodyTable">
      <tr>
        <td align="center" valign="top" id="bodyCell">
          <table border="0" cellpadding="0" cellspacing="0" id="templateContainer">
            <tr>
              <td class="headerContent">
                <img src="https://dudit.com.br/images/Logo.png" alt="Dudit" style="max-width: 120px; height: auto;" />
              </td>
            </tr>
            <tr>
              <td class="bodyContent">
                <h1>${greeting} Sua vitrine está pausada por enquanto</h1>
                <p style="margin-top: 0;">
                  A gente precisou pausar temporariamente a vitrine da <strong>${safeStoreName}</strong> na Dudit porque tem <strong>${countLabel}</strong> de clientes do marketplace aguardando sua resposta há mais de 2 dias úteis.
                </p>

                <div class="highlightBox">
                  <strong>Fica tranquilo(a):</strong> seu ERP continua funcionando normalmente, seus produtos e serviços continuam salvos e nada foi apagado! Só deixamos a loja fora do ar no marketplace rapidinho até responder os clientes.
                </div>

                <p>
                  Pra voltar a aparecer na Dudit é super simples: abra a tela de <strong>Devoluções</strong> no seu ERP e responda quem está aguardando. Assim que tudo estiver respondido, sua vitrine volta ao ar automaticamente.
                </p>

                <div class="ctaWrapper">
                  <a href="${escapeHtml(returnsUrl)}" class="ctaButton">Responder devoluções agora</a>
                </div>

                <p style="font-size: 13px; color: #6B7280; margin-bottom: 0;">
                  Precisa de uma mãozinha? É só chamar a gente no suporte da Dudit que ajudamos você rapidinho.
                </p>
              </td>
            </tr>
            <tr>
              <td class="footerContent">
                <p style="margin: 0 0 6px 0;">© 2026 Dudit - Descubra. Anuncie. Organize.</p>
                <p style="margin: 0;">Mensagem automática para manter sua loja sempre em dia.</p>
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

export function getShowcaseSlaPausedEmailText({
  storeName,
  overdueCount,
  recipientName,
  returnsUrl = "https://dudit.com.br/erp/devolucoes",
}: ShowcaseSlaPausedEmailParams): string {
  const firstName = recipientName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Oi, ${firstName}!` : "Oi!"
  const countLabel =
    overdueCount === 1
      ? "1 solicitação de devolução ou troca"
      : `${overdueCount} solicitações de devolução ou troca`

  return `${greeting} Sua vitrine está pausada por enquanto

A gente precisou pausar temporariamente a vitrine da ${storeName} na Dudit porque tem ${countLabel} de clientes do marketplace aguardando sua resposta há mais de 2 dias úteis.

Fica tranquilo(a): seu ERP continua funcionando normalmente e nada foi apagado! Só deixamos a loja fora do ar rapidinho até responder os clientes.

Pra voltar a aparecer na Dudit é bem simples: abra a tela de Devoluções no seu ERP e responda quem está aguardando. Assim que tudo estiver respondido, sua vitrine volta ao ar automaticamente.

Acesse aqui: ${returnsUrl}

Se precisar de ajuda, chama a gente no suporte da Dudit!
© 2026 Dudit`
}

export interface ShowcaseRestoredEmailParams {
  storeName: string
  recipientName?: string | null
  erpUrl?: string
}

export function getShowcaseRestoredEmailHtml({
  storeName,
  recipientName,
  erpUrl = "https://dudit.com.br/erp/inicio",
}: ShowcaseRestoredEmailParams): string {
  const safeStoreName = escapeHtml(storeName || "sua loja")
  const firstName = recipientName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Boas notícias, ${escapeHtml(firstName)}!` : "Boas notícias!"

  return `<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="pt-BR">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>A vitrine da ${safeStoreName} voltou ao ar!</title>
  <style type="text/css">
    @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap');
    body, table, td, p, a, li { font-family: 'Montserrat', Arial, sans-serif; }
    body { margin: 0; padding: 0; background-color: #F4F4F5; width: 100% !important; }
    #bodyCell { padding: 30px 15px; border-top: 4px solid #16A34A; }
    #templateContainer { max-width: 560px; width: 100%; background-color: #FFFFFF; border-radius: 16px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06); overflow: hidden; }
    .headerContent { padding: 28px 32px 20px; text-align: center; border-bottom: 1px solid #F3F4F6; }
    .bodyContent { padding: 32px; color: #1F2937; font-size: 15px; line-height: 1.65; }
    h1 { color: #111827; font-size: 21px; font-weight: 700; margin: 0 0 16px; }
    .ctaWrapper { text-align: center; margin: 28px 0 18px; }
    .ctaButton { display: inline-block; background-color: #16A34A; color: #FFFFFF !important; text-decoration: none; font-weight: 700; font-size: 15px; padding: 14px 28px; border-radius: 12px; }
    .footerContent { background-color: #F9FAFB; padding: 20px 32px; text-align: center; color: #9CA3AF; font-size: 12px; border-top: 1px solid #F3F4F6; }
  </style>
</head>
<body>
  <center>
    <table align="center" border="0" cellpadding="0" cellspacing="0" height="100%" width="100%">
      <tr>
        <td align="center" valign="top" id="bodyCell">
          <table border="0" cellpadding="0" cellspacing="0" id="templateContainer">
            <tr>
              <td class="headerContent">
                <img src="https://dudit.com.br/images/Logo.png" alt="Dudit" style="max-width: 120px; height: auto;" />
              </td>
            </tr>
            <tr>
              <td class="bodyContent">
                <h1>${greeting} Sua vitrine voltou ao ar</h1>
                <p style="margin-top: 0;">
                  Obrigado por responder as solicitações dos clientes! A vitrine da <strong>${safeStoreName}</strong>, junto com seus produtos e serviços, já voltou a aparecer normalmente na Dudit.
                </p>
                <div class="ctaWrapper">
                  <a href="${escapeHtml(erpUrl)}" class="ctaButton">Ir para o meu ERP</a>
                </div>
              </td>
            </tr>
            <tr>
              <td class="footerContent">
                <p style="margin: 0;">© 2026 Dudit - Descubra. Anuncie. Organize.</p>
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

export function getShowcaseRestoredEmailText({
  storeName,
  recipientName,
  erpUrl = "https://dudit.com.br/erp/inicio",
}: ShowcaseRestoredEmailParams): string {
  const firstName = recipientName?.trim().split(/\s+/)[0]
  const greeting = firstName ? `Boas notícias, ${firstName}!` : "Boas notícias!"

  return `${greeting} Sua vitrine voltou ao ar

Obrigado por responder as solicitações dos clientes! A vitrine da ${storeName}, junto com seus produtos e serviços, já voltou a aparecer normalmente na Dudit.

Acesse seu ERP: ${erpUrl}

© 2026 Dudit`
}
