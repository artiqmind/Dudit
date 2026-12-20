/**
 * Shared visual system for Dudit transactional emails.
 *
 * Mirrors the welcome email layout (600px white card on #F4F4F4, green top
 * border, centered logo header, Montserrat typography, rounded CTA button,
 * social links and muted footer) and the app's `components/reusable/InfoCard`
 * component for all callout/status cards.
 */

export type DuditEmailInfoCardColor =
  | "orange"
  | "green"
  | "gray"
  | "blue"
  | "red"
  | "yellow"
  | "purple"

export function escapeHtml(value: string | null | undefined): string {
  if (value === null || value === undefined) return ""
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/**
 * Exact color tokens from `components/reusable/InfoCard.tsx`.
 */
const INFO_CARD_COLORS: Record<
  DuditEmailInfoCardColor,
  { bg: string; text: string; bar: string; border: string }
> = {
  orange: {
    bg: "#FFF7ED",
    text: "#C2410C",
    bar: "#F97316",
    border: "#FFEDD5",
  },
  green: {
    bg: "#ECFDF5",
    text: "#064E3B",
    bar: "#10B981",
    border: "#D1FAE5",
  },
  gray: {
    bg: "#F9FAFB",
    text: "#09211B",
    bar: "#EBEBEB",
    border: "#E5E7EB",
  },
  red: {
    bg: "#FEF2F2",
    text: "#B91C1C",
    bar: "#F87171",
    border: "#FEE2E2",
  },
  yellow: {
    bg: "#FEFCE8",
    text: "#713F12",
    bar: "#EAB308",
    border: "#FEF9C3",
  },
  blue: {
    bg: "#EFF6FF",
    text: "#1D4ED8",
    bar: "#3B82F6",
    border: "#DBEAFE",
  },
  purple: {
    bg: "#FAF5FF",
    text: "#7E22CE",
    bar: "#A855F7",
    border: "#F3E8FF",
  },
}

export interface InfoCardHtmlParams {
  color?: DuditEmailInfoCardColor
  title?: string
  /** Already-escaped HTML (same role as InfoCard's `message` prop). */
  message: string
  /** Already-escaped HTML rendered below the message (like `bottomElement`). */
  bottom?: string
  align?: "left" | "center"
  margin?: string
}

/**
 * Email-safe HTML replica of the app's `InfoCard` component:
 * rounded 10px card (`--radius` / rounded-lg), 1px border, 12px/16px padding,
 * 4px rounded left bar, 12px gap, 14px bold title and 14px message in the
 * same color.
 */
export function infoCardHtml({
  color = "orange",
  title,
  message,
  bottom,
  align = "left",
  margin = "20px 0",
}: InfoCardHtmlParams): string {
  const c = INFO_CARD_COLORS[color]
  return `<table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation" style="width: 100%; margin: ${margin}; border-collapse: separate;">
    <tr>
      <td style="background-color: ${c.bg}; border: 1px solid ${c.border}; border-radius: 10px; padding: 12px 16px;">
        <table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation">
          <tr>
            <td width="4" valign="top" style="width: 4px; min-height: 20px; background-color: ${c.bar}; border-radius: 9999px; font-size: 1px; line-height: 1px;">&nbsp;</td>
            <td style="padding-left: 12px; vertical-align: top; text-align: ${align}; color: ${c.text}; font-size: 14px; line-height: 20px;">
              ${title ? `<p style="margin: 0 0 2px; font-size: 14px; font-weight: 700; line-height: 20px; color: ${c.text};">${title}</p>` : ""}
              <div style="margin: 0; font-size: 14px; line-height: 20px; color: ${c.text};">${message}</div>
              ${bottom ? `<div style="margin-top: 8px; font-size: 14px; line-height: 20px; color: ${c.text};">${bottom}</div>` : ""}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>`
}

export interface InfoTableRow {
  /** Already-escaped HTML label. */
  label: string
  /** Already-escaped HTML value. */
  value: string
}

/**
 * Neutral details table matching the email cards (gray surface, subtle border,
 * 8px radius, compact 13px typography).
 */
export function infoTableHtml(
  rows: InfoTableRow[],
  options: { title?: string; margin?: string } = {},
): string {
  if (!rows.length) return ""
  const rowsHtml = rows
    .map(
      (row, index) => `<tr>
        <td style="padding: 10px 14px; font-size: 13px; line-height: 1.5; color: #6B7280; font-weight: 600; width: 38%; vertical-align: top; border-bottom: ${index === rows.length - 1 ? "none" : "1px solid #E5E7EB"};">${row.label}</td>
        <td style="padding: 10px 14px; font-size: 13px; line-height: 1.5; color: #393939; vertical-align: top; word-break: break-word; border-bottom: ${index === rows.length - 1 ? "none" : "1px solid #E5E7EB"};">${row.value}</td>
      </tr>`,
    )
    .join("")

  return `<table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation" style="width: 100%; margin: ${options.margin ?? "20px 0"}; border-collapse: separate;">
    <tr>
      <td style="background-color: #F9FAFB; border: 1px solid #E5E7EB; border-radius: 8px; padding: 4px 0;">
        ${options.title ? `<p style="margin: 12px 14px 4px; font-size: 13px; font-weight: 700; color: #393939;">${options.title}</p>` : ""}
        <table width="100%" border="0" cellpadding="0" cellspacing="0" role="presentation">
          ${rowsHtml}
        </table>
      </td>
    </tr>
  </table>`
}

const SOCIAL_LINKS_HTML = `<div style="margin-top: 25px;">
  <a href="https://instagram.com/usedudit" class="social-link" style="display: inline-block; width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(57, 57, 57, .25); text-align: center; line-height: 40px; margin: 0 5px;"><img src="https://img.dudit.com.br/static/icons/Instagram.svg" alt="Instagram" style="max-width: 20px; max-height: 20px; margin-top: 10px;"></a>
  <a href="https://tiktok.com/@usedudit" class="social-link" style="display: inline-block; width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(57, 57, 57, .25); text-align: center; line-height: 40px; margin: 0 5px;"><img src="https://img.dudit.com.br/static/icons/Tiktok.svg" alt="TikTok" style="max-width: 20px; max-height: 20px; margin-top: 10px;"></a>
  <a href="https://facebook.com/usedudit" class="social-link" style="display: inline-block; width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(57, 57, 57, .25); text-align: center; line-height: 40px; margin: 0 5px;"><img src="https://img.dudit.com.br/static/icons/Facebook.svg" alt="Facebook" style="max-width: 20px; max-height: 20px; margin-top: 10px;"></a>
  <a href="https://x.com/usedudit" class="social-link" style="display: inline-block; width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(57, 57, 57, .25); text-align: center; line-height: 40px; margin: 0 5px;"><img src="https://img.dudit.com.br/static/icons/Twitter.svg" alt="Twitter" style="max-width: 20px; max-height: 20px; margin-top: 10px;"></a>
</div>`

export interface DuditEmailLayoutParams {
  /** `<title>` and accessible document title. */
  title: string
  /** Main `<h1>` rendered inside the body. */
  heading: string
  /** HTML for the body content (after the heading). */
  contentHtml: string
  /** Mascot file name inside /static/mascots (e.g. "HappyDino.png"). */
  mascot?: string
  mascotAlt?: string
  /** Optional closing line/sign-off (already escaped/HTML). */
  signoffHtml?: string
  /** Inner HTML for the footer area. */
  footerHtml?: string
  /** Show the Instagram/TikTok/Facebook/X icons row. Defaults to true. */
  showSocial?: boolean
}

export function renderDuditEmailLayout({
  title,
  heading,
  contentHtml,
  mascot,
  mascotAlt = "Dudit",
  signoffHtml,
  footerHtml,
  showSocial = true,
}: DuditEmailLayoutParams): string {
  const year = new Date().getFullYear()
  const safeTitle = escapeHtml(title)
  const footer =
    footerHtml ??
    `<p style="margin: 0 0 8px;">Caso não tenha sido você, desconsidere este e-mail.</p>
     <p style="margin: 0;">© ${year} Dudit - Comprou, Vendeu, Resolveu!</p>`

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "https://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="https://www.w3.org/1999/xhtml" lang="pt-BR">
<head>
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <style type="text/css">
        @import url('https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&display=swap');
        body, table, td, p, a, li, blockquote {
            -webkit-text-size-adjust: 100%;
            -ms-text-size-adjust: 100%;
            font-family: 'Montserrat', Arial, sans-serif;
        }
        body { margin: 0; padding: 0; background-color: #F4F4F4; width: 100% !important; }
        #bodyCell { padding: 20px; border-top: 4px solid #79c325; }
        #templateContainer { width: 600px; }
        #templateBody { background-color: #ffffff; border-radius: 8px; overflow: hidden; }
        .bodyContent { color: #393939; font-size: 16px; line-height: 1.6; padding: 30px 40px; text-align: center; }
        h1 { color: #111827 !important; font-size: 28px; font-weight: 700; margin: 0 0 20px; }
        .btn { display: inline-block; padding: 14px 28px; border-radius: 30px; font-size: 16px; font-weight: 700; text-decoration: none; color: #ffffff !important; background-color: #79c325; margin: 25px 0; }
        .footerContent { color: #9CA3AF; font-size: 13px; padding: 20px; text-align: center; }
        .social-link { display: inline-block; width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(57, 57, 57, .25); text-align: center; line-height: 40px; margin: 0 5px; }
        .social-link img { max-width: 20px; max-height: 20px; margin-top: 10px; }
        @media only screen and (max-width: 480px) {
            #templateContainer { width: 100% !important; }
            .bodyContent { padding: 20px !important; }
            h1 { font-size: 24px !important; }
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
                            <td align="center" valign="top">
                                <table border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #FFFFFF; padding: 20px 0;">
                                    <tr>
                                        <td align="center">
                                            <img src="https://img.dudit.com.br/static/Logo.png" alt="Dudit" style="max-width: 130px;" />
                                            <hr style="border: 0; border-top: 1px solid #E5E7EB; width: 85%; margin-top: 20px;" />
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                        <tr>
                            <td align="center" valign="top">
                                <table border="0" cellpadding="0" cellspacing="0" width="100%" id="templateBody">
                                    <tr>
                                        <td valign="top" class="bodyContent">
                                            ${mascot ? `<img src="https://img.dudit.com.br/static/mascots/${mascot}" alt="${escapeHtml(mascotAlt)}" style="max-width: 180px; margin-bottom: 20px;" />` : ""}
                                            <h1>${heading}</h1>
                                            ${contentHtml}
                                            ${signoffHtml ?? ""}
                                            ${showSocial ? SOCIAL_LINKS_HTML : ""}
                                        </td>
                                    </tr>
                                </table>
                            </td>
                        </tr>
                        <tr>
                            <td align="center" valign="top">
                                <table border="0" cellpadding="0" cellspacing="0" width="100%" id="templateFooter">
                                    <tr>
                                        <td valign="top" class="footerContent">
                                            ${footer}
                                        </td>
                                    </tr>
                                </table>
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
