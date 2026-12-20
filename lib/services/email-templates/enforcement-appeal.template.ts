/**
 * Email template for Enforcement Appeal Notifications sent to the Dudit Moderation/Admin Team (contato@dudit.com.br)
 * Uses the shared Dudit email layout + InfoCard visual system for SMTP2GO.
 */

import {
  escapeHtml,
  infoCardHtml,
  infoTableHtml,
  renderDuditEmailLayout,
  type InfoTableRow,
} from "./dudit-email-layout"

export interface EnforcementAppealEmailData {
  caseId: string
  entityName: string
  entityTypeLabel: string
  reason: string
  appealStatement: string
  userName: string
  userEmail: string
  userPhone?: string
  createdAt?: string
}

interface EnforcementAppealTemplateData {
  caseId: string
  entityName: string
  entityTypeLabel: string
  reason: string
  appealStatement: string
  userName: string
  userEmail: string
  userPhone: string
  createdAt: string
}

function buildEnforcementAppealEmail(data: EnforcementAppealTemplateData): string {
  const rows: InfoTableRow[] = [
    { label: "Solicitante", value: `<strong>${data.userName}</strong>` },
    { label: "E-mail do Solicitante", value: `<strong>${data.userEmail}</strong>` },
    { label: "Telefone / WhatsApp", value: `<strong>${data.userPhone}</strong>` },
    { label: "Alvo / Entidade", value: `<strong>${data.entityName}</strong> (${data.entityTypeLabel})` },
    { label: "Motivo Original da Medida", value: `<strong>${data.reason}</strong>` },
    { label: "Data da Solicitação", value: `<strong>${data.createdAt}</strong>` },
  ]

  const contentHtml = `
    <p style="text-align: left; margin-top: 0;">
      Um lojista/usuário submeteu esclarecimentos para contestar uma medida administrativa aplicada na plataforma.
    </p>

    ${infoCardHtml({
      color: "green",
      title: "Protocolo Oficial do Caso",
      align: "center",
      message: `<p style="margin: 8px 0 2px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 26px; font-weight: 700; letter-spacing: 4px; line-height: 1.2; color: #064E3B;">${data.caseId}</p>`,
    })}

    ${infoTableHtml(rows, { title: "Detalhes do caso" })}

    ${infoCardHtml({
      color: "blue",
      title: "Esclarecimentos e Defesa do Lojista",
      message: `<span style="white-space: pre-wrap;">"${data.appealStatement}"</span>`,
    })}

    <p style="text-align: left; font-size: 14px; color: #4B5563; margin-top: 24px; line-height: 1.5;">
      <strong>Ação recomendada:</strong> Acesse a aba de moderação no painel administrativo Dudit (/ddt-admin/partners) para avaliar este caso ou responder diretamente a <strong>${data.userEmail}</strong>.
    </p>`

  return renderDuditEmailLayout({
    title: `Novo Recurso Recebido - Protocolo #${data.caseId} - Dudit`,
    heading: "Novo Recurso de Moderação Recebido",
    mascot: "Notificacoes.png",
    mascotAlt: "Dudit",
    contentHtml,
    showSocial: false,
    footerHtml: `<p style="margin: 0 0 8px;">Notificação automática de recurso do protocolo #${data.caseId}.</p>
      <p style="margin: 0;">© ${new Date().getFullYear()} Dudit - Painel Administrativo de Moderação</p>`,
  })
}

/**
 * Returns the rendered HTML string for sending via SMTP2GO API directly or as fallback.
 */
export function getEnforcementAppealEmailHtml(data: EnforcementAppealEmailData): string {
  const formattedDate =
    data.createdAt ||
    new Date().toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })

  return buildEnforcementAppealEmail({
    caseId: escapeHtml(data.caseId),
    entityName: escapeHtml(data.entityName),
    entityTypeLabel: escapeHtml(data.entityTypeLabel),
    reason: escapeHtml(data.reason || "Decisão da moderação"),
    appealStatement: escapeHtml(data.appealStatement),
    userName: escapeHtml(data.userName),
    userEmail: escapeHtml(data.userEmail),
    userPhone: escapeHtml(data.userPhone || "Não informado"),
    createdAt: escapeHtml(formattedDate),
  })
}

/**
 * Raw HTML Template for the SMTP2GO Dashboard Editor (sent to contato@dudit.com.br).
 */
export const SMTP2GO_ENFORCEMENT_APPEAL_RAW_HTML = buildEnforcementAppealEmail({
  caseId: "{{caseId}}",
  entityName: "{{entityName}}",
  entityTypeLabel: "{{entityTypeLabel}}",
  reason: "{{reason}}",
  appealStatement: "{{appealStatement}}",
  userName: "{{userName}}",
  userEmail: "{{userEmail}}",
  userPhone: "{{userPhone}}",
  createdAt: "{{createdAt}}",
})
