import "server-only"

import { SecureLogger } from "@/lib/secure-logger"

const CLOUDFLARE_EMAIL_API_BASE = "https://api.cloudflare.com/client/v4/accounts"
const CLOUDFLARE_EMAIL_TIMEOUT_MS = 10_000

/**
 * Default addresses for internal Dudit operational/support emails.
 * On the Cloudflare Workers Free plan, Email Sending delivers free of charge
 * (unmetered) to verified destination addresses in the account.
 */
export const CLOUDFLARE_DEFAULT_FROM_EMAIL = "contato@dudit.com.br"
export const CLOUDFLARE_DEFAULT_TO_EMAIL = "usedudit@gmail.com"

export interface CloudflareEmailAddress {
  address: string
  name?: string
}

export interface CloudflareSendEmailRequest {
  subject: string
  html?: string
  text?: string
  to?: string | CloudflareEmailAddress | Array<string | CloudflareEmailAddress>
  from?: string | CloudflareEmailAddress
  fromName?: string
  replyTo?: string | CloudflareEmailAddress | null
}

export interface CloudflareSendEmailResult {
  success: boolean
  skipped?: boolean
  error?: string
  statusCode?: number
}

function getCloudflareEmailConfig() {
  return {
    accountId: process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || "",
    apiToken: process.env.CLOUDFLARE_EMAIL_API_TOKEN?.trim() || "",
  }
}

export function isCloudflareEmailConfigured(): boolean {
  const { accountId, apiToken } = getCloudflareEmailConfig()
  return Boolean(accountId && apiToken)
}

function normalizeEmailAddress(
  value: string | CloudflareEmailAddress
): string | CloudflareEmailAddress {
  if (typeof value === "string") return value.trim()
  return value.name
    ? { address: value.address.trim(), name: value.name.trim() }
    : { address: value.address.trim() }
}

function isValidEmailValue(value: string | CloudflareEmailAddress | null | undefined): boolean {
  if (!value) return false
  const addr = typeof value === "string" ? value.trim() : value.address?.trim()
  return Boolean(addr && addr.includes("@") && addr.includes("."))
}

export class CloudflareEmailService {
  /**
   * Sends an email via Cloudflare Email Sending REST API.
   * Fail-open: returns { success: false } instead of throwing, so callers never block user actions.
   */
  static async sendEmail(
    request: CloudflareSendEmailRequest
  ): Promise<CloudflareSendEmailResult> {
    const { accountId, apiToken } = getCloudflareEmailConfig()

    if (!accountId || !apiToken) {
      if (process.env.NODE_ENV !== "production") {
        console.info(
          "[cloudflare-email] CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_EMAIL_API_TOKEN not configured. Skipping email."
        )
      }
      return { success: false, skipped: true, error: "Cloudflare Email Sending não configurado" }
    }

    if (!request.subject?.trim()) {
      return { success: false, error: "Assunto do e-mail é obrigatório" }
    }

    if (!request.html && !request.text) {
      return { success: false, error: "Corpo do e-mail (html ou text) é obrigatório" }
    }

    const from: string | CloudflareEmailAddress = request.from
      ? normalizeEmailAddress(request.from)
      : {
          address: CLOUDFLARE_DEFAULT_FROM_EMAIL,
          name: request.fromName?.trim() || "Dudit",
        }

    const to = request.to
      ? Array.isArray(request.to)
        ? request.to.map(normalizeEmailAddress)
        : normalizeEmailAddress(request.to)
      : CLOUDFLARE_DEFAULT_TO_EMAIL

    const payload: Record<string, unknown> = {
      from,
      to,
      subject: request.subject.trim().slice(0, 998),
    }

    if (request.html) payload.html = request.html
    if (request.text) payload.text = request.text
    if (isValidEmailValue(request.replyTo)) {
      payload.reply_to = normalizeEmailAddress(request.replyTo!)
    }

    const endpoint = `${CLOUDFLARE_EMAIL_API_BASE}/${encodeURIComponent(accountId)}/email/sending/send`

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(CLOUDFLARE_EMAIL_TIMEOUT_MS),
      })

      if (response.ok) {
        return { success: true, statusCode: response.status }
      }

      const errorText = await response.text().catch(() => "unknown")
      SecureLogger.error("[cloudflare-email] API request failed", {
        statusCode: response.status,
        error: errorText.slice(0, 400),
      })
      return {
        success: false,
        statusCode: response.status,
        error: `Cloudflare Email API status ${response.status}`,
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro desconhecido"
      SecureLogger.error("[cloudflare-email] Network or timeout error", {
        error: message,
      })
      return { success: false, error: message }
    }
  }
}
