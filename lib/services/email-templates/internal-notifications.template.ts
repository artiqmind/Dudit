import "server-only"

import type { SupportCategory } from "@/lib/services/discord-support.service"
import { CloudflareEmailService } from "@/lib/services/cloudflare-email.service"
import {
  escapeHtml,
  infoCardHtml,
  infoTableHtml,
  renderDuditEmailLayout,
  type DuditEmailInfoCardColor,
  type InfoTableRow,
} from "./dudit-email-layout"

// ============================================================================
// Helpers
// ============================================================================

function formatBRL(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

function formatDateTime(date?: string | Date | null, timeZone = "America/Sao_Paulo"): string {
  if (!date) return new Date().toLocaleString("pt-BR", { timeZone })
  return new Date(date).toLocaleString("pt-BR", { timeZone })
}

interface InfoRow {
  label: string
  value: string
}

function infoCardColorFromAccent(accentColor: string): DuditEmailInfoCardColor {
  switch (accentColor.toUpperCase()) {
    case "#DC2626":
      return "red"
    case "#D97706":
    case "#EA580C":
      return "orange"
    case "#2563EB":
    case "#0891B2":
      return "blue"
    case "#7C3AED":
    case "#8B5CF6":
      return "purple"
    case "#4B5563":
      return "gray"
    default:
      return "green"
  }
}

function renderBaseEmailLayout(params: {
  accentColor: string
  badgeLabel: string
  badgeBg: string
  badgeText: string
  title: string
  subtitle?: string
  highlightBox?: { label: string; value: string; note?: string }
  mainMessage?: { title: string; body: string }
  details: InfoRow[]
  technicalDetails?: InfoRow[]
  footerText: string
  mascot?: string
}): string {
  const accentKey = infoCardColorFromAccent(params.accentColor)

  const detailRows: InfoTableRow[] = params.details.map((row) => ({
    label: escapeHtml(row.label),
    value: escapeHtml(row.value),
  }))

  const technicalSection =
    params.technicalDetails && params.technicalDetails.length > 0
      ? infoCardHtml({
          color: "gray",
          title: "Metadados técnicos (interno)",
          message: `<table width="100%" cellpadding="0" cellspacing="0" border="0">
            ${params.technicalDetails
              .map(
                (row, index, arr) => `<tr>
                  <td style="padding: 5px 0; font-size: 12px; color: #6B7280; width: 38%; vertical-align: top; border-bottom: ${index === arr.length - 1 ? "none" : "1px solid #E5E7EB"};">${escapeHtml(row.label)}</td>
                  <td style="padding: 5px 0; font-size: 12px; color: #393939; vertical-align: top; word-break: break-all; border-bottom: ${index === arr.length - 1 ? "none" : "1px solid #E5E7EB"};">${escapeHtml(row.value)}</td>
                </tr>`,
              )
              .join("")}
          </table>`,
        })
      : ""

  const highlightHtml = params.highlightBox
    ? infoCardHtml({
        color: accentKey,
        title: escapeHtml(params.highlightBox.label),
        align: "center",
        message: `<p style="margin: 4px 0 0; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 20px; font-weight: 700; line-height: 1.3;">${escapeHtml(params.highlightBox.value)}</p>${
          params.highlightBox.note
            ? `<p style="margin: 6px 0 0; font-size: 13px;">${escapeHtml(params.highlightBox.note)}</p>`
            : ""
        }`,
      })
    : ""

  const mainMessageHtml = params.mainMessage
    ? infoCardHtml({
        color: "gray",
        title: escapeHtml(params.mainMessage.title),
        message: `<span style="white-space: pre-wrap;">${escapeHtml(params.mainMessage.body)}</span>`,
      })
    : ""

  const badgeHtml = `<p style="margin: 0 0 18px; text-align: center;">
    <span style="display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; letter-spacing: 0.7px; text-transform: uppercase; background-color: ${params.badgeBg}; color: ${params.badgeText};">
      ${escapeHtml(params.badgeLabel)}
    </span>
  </p>`

  const subtitleHtml = params.subtitle
    ? `<p style="text-align: left; margin: 0 0 18px; font-size: 14px; color: #6B7280;">${escapeHtml(params.subtitle)}</p>`
    : ""

  const contentHtml = `
    ${badgeHtml}
    ${subtitleHtml}
    ${highlightHtml}
    ${mainMessageHtml}
    ${infoTableHtml(detailRows)}
    ${technicalSection}`

  return renderDuditEmailLayout({
    title: params.title,
    heading: escapeHtml(params.title),
    mascot: params.mascot ?? "Notificacoes.png",
    mascotAlt: "Dudit",
    contentHtml,
    showSocial: false,
    footerHtml: `<p style="margin: 0;">${escapeHtml(params.footerText)}</p>`,
  })
}

function buildPlainText(sections: Array<{ heading?: string; lines: string[] }>): string {
  return sections
    .map((sec) => {
      const body = sec.lines.filter(Boolean).join("\n")
      return sec.heading ? `${sec.heading}\n${body}` : body
    })
    .filter(Boolean)
    .join("\n\n")
}

// ============================================================================
// 1. Ticket de Suporte
// ============================================================================

const SUPPORT_CATEGORY_LABELS: Record<SupportCategory, { label: string; color: string }> = {
  duvida: { label: "Dúvida", color: "#2563EB" },
  bug: { label: "Bug / Problema Técnico", color: "#DC2626" },
  sugestao: { label: "Sugestão", color: "#D97706" },
  "problema-conta": { label: "Problema com Conta", color: "#EA580C" },
  "problema-pedido": { label: "Problema com Pedido", color: "#7C3AED" },
  "cobranca-plano": { label: "Cobrança / Plano", color: "#0891B2" },
  outro: { label: "Outro", color: "#4B5563" },
}

export interface SupportTicketEmailPayload {
  ticketId: string
  email: string
  category: SupportCategory
  description: string
  pageUrl?: string | null
  userId?: string | null
  userName?: string | null
  partnerId?: string | null
  partnerName?: string | null
  metadata?: {
    browser?: string
    screen?: string
    app_area?: string
    partner_plan?: string
    user_role?: string
    [key: string]: unknown
  }
  createdAt?: string | Date
}

export async function sendSupportTicketEmail(payload: SupportTicketEmailPayload) {
  const cat = SUPPORT_CATEGORY_LABELS[payload.category] || SUPPORT_CATEGORY_LABELS.outro
  const tz = payload.partnerId
    ? await import("@/lib/date/server")
        .then((m) => m.getPartnerTimezone(payload.partnerId!))
        .catch(() => "America/Sao_Paulo")
    : "America/Sao_Paulo"
  const formattedDate = formatDateTime(payload.createdAt, tz)

  const senderDisplay = payload.partnerName || payload.userName || payload.email
  const subject = `[${payload.ticketId}] ${cat.label} — ${senderDisplay}`

  const details: InfoRow[] = [
    { label: "E-mail do contato", value: payload.email },
    { label: "Categoria", value: cat.label },
  ]
  if (payload.userName) details.push({ label: "Usuário", value: payload.userName })
  if (payload.partnerName) details.push({ label: "Parceiro / Loja", value: payload.partnerName })
  if (payload.metadata?.partner_plan) details.push({ label: "Plano", value: String(payload.metadata.partner_plan) })
  details.push({ label: "Data", value: formattedDate })

  const technicalDetails: InfoRow[] = []
  if (payload.userId) technicalDetails.push({ label: "User ID", value: payload.userId })
  if (payload.partnerId) technicalDetails.push({ label: "Partner ID", value: payload.partnerId })
  if (payload.metadata?.app_area) technicalDetails.push({ label: "Área do app", value: String(payload.metadata.app_area) })
  if (payload.metadata?.user_role) technicalDetails.push({ label: "Role", value: String(payload.metadata.user_role) })
  if (payload.pageUrl) technicalDetails.push({ label: "Página", value: payload.pageUrl })
  if (payload.metadata?.browser) technicalDetails.push({ label: "Browser", value: String(payload.metadata.browser) })
  if (payload.metadata?.screen) technicalDetails.push({ label: "Tela", value: String(payload.metadata.screen) })

  const html = renderBaseEmailLayout({
    accentColor: cat.color,
    badgeLabel: `Suporte • ${cat.label}`,
    badgeBg: "#EEF2FF",
    badgeText: "#1E3A8A",
    title: `Novo ticket de suporte ${payload.ticketId}`,
    subtitle: "Responda este e-mail diretamente para falar com o solicitante.",
    highlightBox: {
      label: "Protocolo",
      value: payload.ticketId,
    },
    mainMessage: {
      title: "Mensagem do solicitante",
      body: payload.description.trim(),
    },
    details,
    technicalDetails,
    footerText: `Ticket ${payload.ticketId} • Dudit Suporte • ${formattedDate}`,
    mascot: "FaleConosco.png",
  })

  const text = buildPlainText([
    {
      heading: `NOVO TICKET DE SUPORTE ${payload.ticketId}`,
      lines: [
        `Categoria: ${cat.label}`,
        `E-mail: ${payload.email}`,
        payload.userName ? `Usuário: ${payload.userName}` : "",
        payload.partnerName ? `Parceiro/Loja: ${payload.partnerName}` : "",
        payload.metadata?.partner_plan ? `Plano: ${payload.metadata.partner_plan}` : "",
        `Data: ${formattedDate}`,
      ],
    },
    {
      heading: "MENSAGEM",
      lines: [payload.description.trim()],
    },
    {
      heading: "METADADOS TÉCNICOS",
      lines: technicalDetails.map((d) => `${d.label}: ${d.value}`),
    },
  ])

  return CloudflareEmailService.sendEmail({
    fromName: "Dudit Suporte",
    replyTo: payload.userName
      ? { address: payload.email, name: payload.userName }
      : payload.email,
    subject,
    html,
    text,
  })
}

// ============================================================================
// 2. Reembolso de Assinatura (Dudit)
// ============================================================================

export interface SubscriptionRefundRequestedEmailPayload {
  refundRequestId: string
  partnerId: string
  partnerName?: string
  storeName?: string
  userId: string
  userEmail?: string
  userName?: string
  planName?: string
  amount: number
  reasonCategory: string
  reasonDescription: string
  isWithin7Days: boolean
  createdAt?: string
}

const REFUND_CATEGORY_LABELS: Record<string, string> = {
  repentance_7_days: "Direito de Arrependimento (CDC 7 dias)",
  double_charge: "Cobrança duplicada ou indevida",
  technical_issue: "Dificuldade técnica ou instabilidade",
  commercial_agreement: "Acordo comercial / Alteração de plano",
  unsatisfied: "Insatisfação com os recursos",
  other: "Outro motivo",
}

export async function sendSubscriptionRefundRequestedEmail(
  payload: SubscriptionRefundRequestedEmailPayload
) {
  const categoryLabel = REFUND_CATEGORY_LABELS[payload.reasonCategory] || payload.reasonCategory
  const formattedDate = formatDateTime(payload.createdAt)
  const who = payload.partnerName || payload.storeName || payload.userName || payload.userEmail || payload.partnerId
  const subject = `[Reembolso Plano] ${formatBRL(payload.amount)} — ${who}`

  const details: InfoRow[] = [
    { label: "Valor solicitado", value: formatBRL(payload.amount) },
    {
      label: "CDC (7 dias)",
      value: payload.isWithin7Days
        ? "Dentro do prazo legal (Art. 49)"
        : "Fora do prazo de 7 dias",
    },
    { label: "Categoria", value: categoryLabel },
  ]
  if (payload.planName) details.push({ label: "Plano", value: payload.planName })
  if (payload.userName) details.push({ label: "Solicitante", value: payload.userName })
  if (payload.userEmail) details.push({ label: "E-mail", value: payload.userEmail })
  if (payload.partnerName) details.push({ label: "Parceiro", value: payload.partnerName })
  if (payload.storeName) details.push({ label: "Loja", value: payload.storeName })
  details.push({ label: "Data", value: formattedDate })

  const technicalDetails: InfoRow[] = [
    { label: "Refund Request ID", value: payload.refundRequestId },
    { label: "Partner ID", value: payload.partnerId },
    { label: "User ID", value: payload.userId },
  ]

  const html = renderBaseEmailLayout({
    accentColor: "#2563EB",
    badgeLabel: "Reembolso de Assinatura Dudit",
    badgeBg: "#DBEAFE",
    badgeText: "#1E40AF",
    title: `Solicitação de reembolso — ${formatBRL(payload.amount)}`,
    subtitle: payload.isWithin7Days
      ? "Dentro do prazo legal de 7 dias (Art. 49 CDC)."
      : "Solicitação fora do prazo de 7 dias — requer análise.",
    highlightBox: {
      label: "Valor solicitado",
      value: formatBRL(payload.amount),
      note: payload.planName ? `Plano: ${payload.planName}` : undefined,
    },
    mainMessage: {
      title: "Motivo informado",
      body: payload.reasonDescription.trim(),
    },
    details,
    technicalDetails,
    footerText: `Solicitação ${payload.refundRequestId} • Dudit Assinaturas • ${formattedDate}`,
    mascot: "Assinaturas.png",
  })

  const text = buildPlainText([
    {
      heading: "NOVA SOLICITAÇÃO DE REEMBOLSO DE ASSINATURA (DUDIT)",
      lines: details.map((d) => `${d.label}: ${d.value}`),
    },
    {
      heading: "MOTIVO INFORMADO",
      lines: [payload.reasonDescription.trim()],
    },
    {
      heading: "IDENTIFICADORES",
      lines: technicalDetails.map((d) => `${d.label}: ${d.value}`),
    },
  ])

  return CloudflareEmailService.sendEmail({
    fromName: "Dudit Assinaturas",
    replyTo: payload.userEmail
      ? payload.userName
        ? { address: payload.userEmail, name: payload.userName }
        : payload.userEmail
      : undefined,
    subject,
    html,
    text,
  })
}

export interface SubscriptionRefundProcessedEmailPayload {
  refundRequestId: string
  partnerId?: string
  partnerName?: string
  refundAmount: number
  refundStatus: "APPROVED" | "FAILED" | "PROCESSING"
  processedBy?: string
  createdAt?: string
}

export async function sendSubscriptionRefundProcessedEmail(
  payload: SubscriptionRefundProcessedEmailPayload
) {
  const statusMap = {
    APPROVED: { label: "Aprovado", color: "#059669", bg: "#D1FAE5", text: "#065F46" },
    FAILED: { label: "Falhou", color: "#DC2626", bg: "#FEE2E2", text: "#991B1B" },
    PROCESSING: { label: "Processando", color: "#D97706", bg: "#FEF3C7", text: "#92400E" },
  }
  const st = statusMap[payload.refundStatus] || statusMap.PROCESSING
  const formattedDate = formatDateTime(payload.createdAt)
  const who = payload.partnerName || payload.partnerId || payload.refundRequestId
  const subject = `[Reembolso Plano ${st.label}] ${formatBRL(payload.refundAmount)} — ${who}`

  const details: InfoRow[] = [
    { label: "Status", value: st.label },
    { label: "Valor", value: formatBRL(payload.refundAmount) },
  ]
  if (payload.partnerName) details.push({ label: "Parceiro / Loja", value: payload.partnerName })
  if (payload.processedBy) details.push({ label: "Processado por", value: payload.processedBy })
  details.push({ label: "Data", value: formattedDate })

  const technicalDetails: InfoRow[] = [
    { label: "Refund Request ID", value: payload.refundRequestId },
  ]
  if (payload.partnerId) technicalDetails.push({ label: "Partner ID", value: payload.partnerId })

  const html = renderBaseEmailLayout({
    accentColor: st.color,
    badgeLabel: `Reembolso de Assinatura • ${st.label}`,
    badgeBg: st.bg,
    badgeText: st.text,
    title: `Estorno de plano ${st.label.toLowerCase()} — ${formatBRL(payload.refundAmount)}`,
    details,
    technicalDetails,
    footerText: `Solicitação ${payload.refundRequestId} • Dudit Assinaturas • ${formattedDate}`,
    mascot: "Assinaturas.png",
  })

  const text = buildPlainText([
    {
      heading: `REEMBOLSO DE ASSINATURA ${st.label.toUpperCase()}`,
      lines: [
        ...details.map((d) => `${d.label}: ${d.value}`),
        ...technicalDetails.map((d) => `${d.label}: ${d.value}`),
      ],
    },
  ])

  return CloudflareEmailService.sendEmail({
    fromName: "Dudit Assinaturas",
    subject,
    html,
    text,
  })
}

// ============================================================================
// 3. Mudança / Cancelamento de Assinatura
// ============================================================================

export interface PlanChangedEmailPayload {
  userId: string
  userEmail?: string
  userName?: string
  partnerId: string
  partnerName?: string
  storeName?: string
  previousPlan: string
  newPlan: string
  changeType: "upgrade" | "downgrade" | "cancellation"
  effectiveAt?: string
  createdAt?: string
  reason?: string
}

export async function sendPlanChangedEmail(payload: PlanChangedEmailPayload) {
  const configMap = {
    upgrade: { label: "Upgrade", color: "#059669", bg: "#D1FAE5", text: "#065F46" },
    downgrade: { label: "Downgrade", color: "#D97706", bg: "#FEF3C7", text: "#92400E" },
    cancellation: { label: "Cancelamento", color: "#DC2626", bg: "#FEE2E2", text: "#991B1B" },
  }
  const cfg = configMap[payload.changeType] || configMap.upgrade
  const formattedDate = formatDateTime(payload.createdAt)
  const who = payload.partnerName || payload.storeName || payload.userName || payload.userEmail || payload.partnerId

  const planSummary =
    payload.changeType === "cancellation"
      ? `${payload.previousPlan} (Cancelado)`
      : `${payload.previousPlan} → ${payload.newPlan}`

  const subject =
    payload.changeType === "cancellation"
      ? `[Cancelamento de Plano] ${payload.previousPlan} — ${who}`
      : `[Plano ${cfg.label}] ${planSummary} — ${who}`

  const details: InfoRow[] = [
    { label: "Evento", value: cfg.label },
    {
      label: payload.changeType === "cancellation" ? "Plano cancelado" : "Mudança de plano",
      value: planSummary,
    },
  ]
  if (payload.userName) details.push({ label: "Usuário", value: payload.userName })
  if (payload.userEmail) details.push({ label: "E-mail", value: payload.userEmail })
  if (payload.partnerName) details.push({ label: "Parceiro / Loja", value: payload.partnerName })
  if (payload.storeName && payload.storeName !== payload.partnerName) {
    details.push({ label: "Loja", value: payload.storeName })
  }
  if (payload.effectiveAt) {
    details.push({ label: "Vigência até", value: formatDateTime(payload.effectiveAt) })
  }
  details.push({ label: "Data", value: formattedDate })

  const technicalDetails: InfoRow[] = [
    { label: "Partner ID", value: payload.partnerId },
    { label: "User ID", value: payload.userId },
  ]

  const html = renderBaseEmailLayout({
    accentColor: cfg.color,
    badgeLabel: `Assinatura • ${cfg.label}`,
    badgeBg: cfg.bg,
    badgeText: cfg.text,
    title:
      payload.changeType === "cancellation"
        ? `Cancelamento do plano ${payload.previousPlan}`
        : `${cfg.label} de plano: ${planSummary}`,
    subtitle: payload.userEmail
      ? "Responda este e-mail se quiser entrar em contato diretamente com o lojista."
      : undefined,
    mainMessage: payload.reason
      ? { title: "Motivo informado", body: payload.reason.trim() }
      : undefined,
    details,
    technicalDetails,
    footerText: `Dudit Assinaturas • ${formattedDate}`,
    mascot: "Assinaturas.png",
  })

  const text = buildPlainText([
    {
      heading: `ASSINATURA DUDIT — ${cfg.label.toUpperCase()}`,
      lines: details.map((d) => `${d.label}: ${d.value}`),
    },
    payload.reason
      ? { heading: "MOTIVO INFORMADO", lines: [payload.reason.trim()] }
      : { lines: [] },
    {
      heading: "IDENTIFICADORES",
      lines: technicalDetails.map((d) => `${d.label}: ${d.value}`),
    },
  ])

  return CloudflareEmailService.sendEmail({
    fromName: "Dudit Assinaturas",
    replyTo: payload.userEmail
      ? payload.userName
        ? { address: payload.userEmail, name: payload.userName }
        : payload.userEmail
      : undefined,
    subject,
    html,
    text,
  })
}

// ============================================================================
// 4. Exclusão de Conta
// ============================================================================

export interface AccountDeletedEmailPayload {
  userId: string
  userEmail?: string
  userName?: string
  partnerId?: string
  partnerName?: string
  reason?: string
  requestedAt?: string
}

export async function sendAccountDeletedEmail(payload: AccountDeletedEmailPayload) {
  const formattedDate = formatDateTime(payload.requestedAt)
  const who = payload.userName || payload.userEmail || payload.userId
  const subject = `[Conta Excluída] ${who}`

  const details: InfoRow[] = []
  if (payload.userName) details.push({ label: "Usuário", value: payload.userName })
  if (payload.userEmail) details.push({ label: "E-mail", value: payload.userEmail })
  if (payload.partnerName) details.push({ label: "Parceiro", value: payload.partnerName })
  details.push({ label: "Data", value: formattedDate })

  const technicalDetails: InfoRow[] = [{ label: "User ID", value: payload.userId }]
  if (payload.partnerId) technicalDetails.push({ label: "Partner ID", value: payload.partnerId })

  const html = renderBaseEmailLayout({
    accentColor: "#4B5563",
    badgeLabel: "Exclusão de Conta",
    badgeBg: "#F3F4F6",
    badgeText: "#374151",
    title: `Conta excluída — ${who}`,
    subtitle: payload.userEmail
      ? "Responda este e-mail caso precise entrar em contato com o ex-usuário."
      : undefined,
    mainMessage: payload.reason
      ? { title: "Motivo informado", body: payload.reason.trim() }
      : undefined,
    details,
    technicalDetails,
    footerText: `Dudit Contas • ${formattedDate}`,
    mascot: "Ops.png",
  })

  const text = buildPlainText([
    {
      heading: "CONTA EXCLUÍDA NA DUDIT",
      lines: details.map((d) => `${d.label}: ${d.value}`),
    },
    payload.reason
      ? { heading: "MOTIVO INFORMADO", lines: [payload.reason.trim()] }
      : { lines: [] },
    {
      heading: "IDENTIFICADORES",
      lines: technicalDetails.map((d) => `${d.label}: ${d.value}`),
    },
  ])

  return CloudflareEmailService.sendEmail({
    fromName: "Dudit Contas",
    replyTo: payload.userEmail
      ? payload.userName
        ? { address: payload.userEmail, name: payload.userName }
        : payload.userEmail
      : undefined,
    subject,
    html,
    text,
  })
}

// ============================================================================
// 5. Demanda do Marketplace ("Estou procurando isso")
// ============================================================================

export interface MarketplaceDemandEmailPayload {
  demandType: string
  term: string
  cityLabel?: string | null
  pageUrl?: string | null
  userId?: string | null
  userEmail?: string | null
  userName?: string | null
  createdAt?: string | Date
}

export async function sendMarketplaceDemandEmail(payload: MarketplaceDemandEmailPayload) {
  const formattedDate = formatDateTime(payload.createdAt)
  const term = payload.term.trim()
  const demandType = payload.demandType.trim() || "Demanda"
  const subjectTerm = term.replace(/\s+/g, " ")
  const shortTerm = subjectTerm.length > 80 ? `${subjectTerm.slice(0, 77)}...` : subjectTerm
  const subject = `[Nova Demanda] ${demandType}: "${shortTerm}"${payload.cityLabel ? ` — ${payload.cityLabel}` : ""}`

  const details: InfoRow[] = [{ label: "Tipo de demanda", value: demandType }]
  if (payload.cityLabel) details.push({ label: "Cidade", value: payload.cityLabel })
  if (payload.userName) details.push({ label: "Usuário", value: payload.userName })
  if (payload.userEmail) details.push({ label: "E-mail", value: payload.userEmail })
  details.push({ label: "Data", value: formattedDate })

  const technicalDetails: InfoRow[] = []
  if (payload.userId) technicalDetails.push({ label: "User ID", value: payload.userId })
  if (payload.pageUrl) technicalDetails.push({ label: "Página", value: payload.pageUrl })

  const html = renderBaseEmailLayout({
    accentColor: "#16A34A",
    badgeLabel: "Demanda do Marketplace",
    badgeBg: "#DCFCE7",
    badgeText: "#166534",
    title: `Nova demanda: "${shortTerm}"`,
    subtitle: 'Enviada pelo formulário "Estou procurando isso" do marketplace.',
    highlightBox: {
      label: "Tipo de demanda",
      value: demandType,
      note: payload.cityLabel ? `Cidade: ${payload.cityLabel}` : undefined,
    },
    mainMessage: {
      title: "O que o cliente procura",
      body: term,
    },
    details,
    technicalDetails,
    footerText: `Dudit Marketplace • ${formattedDate}`,
    mascot: "Anuncios.png",
  })

  const text = buildPlainText([
    {
      heading: "NOVA DEMANDA DO MARKETPLACE",
      lines: details.map((d) => `${d.label}: ${d.value}`),
    },
    {
      heading: "O QUE O CLIENTE PROCURA",
      lines: [term],
    },
    technicalDetails.length > 0
      ? {
          heading: "METADADOS TÉCNICOS",
          lines: technicalDetails.map((d) => `${d.label}: ${d.value}`),
        }
      : { lines: [] },
  ])

  return CloudflareEmailService.sendEmail({
    fromName: "Dudit Marketplace",
    replyTo: payload.userEmail
      ? payload.userName
        ? { address: payload.userEmail, name: payload.userName }
        : payload.userEmail
      : undefined,
    subject,
    html,
    text,
  })
}
