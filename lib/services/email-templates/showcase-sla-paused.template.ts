/**
 * Friendly email templates for automatic showcase pause/restoration
 * due to overdue marketplace return request SLAs.
 * Uses the shared Dudit email layout + InfoCard visual system.
 */

import {
  escapeHtml,
  infoCardHtml,
  renderDuditEmailLayout,
} from "./dudit-email-layout"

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

  const contentHtml = `
    <p style="text-align: left; margin-top: 0;">
      A gente precisou pausar temporariamente a vitrine da <strong>${safeStoreName}</strong> na Dudit porque tem <strong>${countLabel}</strong> de clientes do marketplace aguardando sua resposta há mais de 2 dias úteis.
    </p>

    ${infoCardHtml({
      color: "orange",
      title: "Fica tranquilo(a)",
      message: "Seu ERP continua funcionando normalmente, seus produtos e serviços continuam salvos e nada foi apagado! Só deixamos a loja fora do ar no marketplace rapidinho até responder os clientes.",
    })}

    <p style="text-align: left;">
      Pra voltar a aparecer na Dudit é super simples: abra a tela de <strong>Devoluções</strong> no seu ERP e responda quem está aguardando. Assim que tudo estiver respondido, sua vitrine volta ao ar automaticamente.
    </p>

    <p style="text-align: center; margin: 25px 0;">
      <a href="${escapeHtml(returnsUrl)}" class="btn">RESPONDER DEVOLUÇÕES AGORA</a>
    </p>

    <p style="text-align: left; font-size: 14px; color: #6B7280; margin-bottom: 0;">
      Precisa de uma mãozinha? É só chamar a gente no suporte da Dudit que ajudamos você rapidinho.
    </p>
    <p style="margin-top: 35px;">Bora colocar sua vitrine de volta no ar?<br /><strong>Equipe Dudit</strong></p>`

  return renderDuditEmailLayout({
    title: `Pausamos a vitrine da ${storeName || "sua loja"} rapidinho`,
    heading: `${greeting} Sua vitrine está pausada por enquanto`,
    mascot: "Aguarde.png",
    mascotAlt: "Dudit",
    contentHtml,
    footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
      <p style="margin: 0 0 8px;">Mensagem automática para manter sua loja sempre em dia.</p>
      <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
  })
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
© ${new Date().getFullYear()} Dudit`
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

  const contentHtml = `
    <p style="text-align: left; margin-top: 0;">
      Obrigado por responder as solicitações dos clientes! A vitrine <strong>${safeStoreName}</strong>, junto com seus produtos e serviços, já voltou a aparecer normalmente na Dudit.
    </p>

    ${infoCardHtml({
      color: "green",
      title: "Sua vitrine está de volta",
      message: "Sua loja já está visível novamente no marketplace da Dudit.",
    })}

    <p style="text-align: center; margin: 25px 0;">
      <a href="${escapeHtml(erpUrl)}" class="btn">IR PARA O MEU ERP</a>
    </p>
    <p style="margin-top: 35px;">Bora vender mais?<br /><strong>Equipe Dudit</strong></p>`

  return renderDuditEmailLayout({
    title: `A vitrine da ${storeName || "sua loja"} voltou ao ar!`,
    heading: `${greeting} Sua vitrine voltou ao ar`,
    mascot: "HappyDino.png",
    mascotAlt: "Dudit",
    contentHtml,
    footerHtml: `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
      <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Comprou, Vendeu, Resolveu!</p>`,
  })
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

© ${new Date().getFullYear()} Dudit`
}
