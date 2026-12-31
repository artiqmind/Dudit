/**
 * QR Code Plaque Growth Program helpers (client- and server-safe).
 *
 * Rules:
 * - Each plaque template appends a `?src=qr_...` query param to the store URL.
 * - Visiting a store with `?src=qr_...` saves a 24h cookie scoped to that partner_id.
 * - Only orders with verified online payment (Mercado Pago webhook, `mp_payment_id` != null)
 *   from distinct buyers (excluding store owner and team members) count toward the boost.
 * - Manual "mark as paid" actions in the ERP never count, preventing self-dealing fraud.
 */

export const QR_SOURCE_COOKIE_NAME = "dudit_qr_src"
export const QR_SOURCE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 // 24 hours

export const QR_BOOST_UNIQUE_BUYERS_TARGET = 3
export const QR_BOOST_DURATION_DAYS = 7
export const QR_BOOST_COOLDOWN_DAYS = 30
export const QR_BOOST_WINDOW_DAYS = 30

export const VALID_QR_SOURCES = ["qr_placa", "qr_display", "qr_cartao"] as const
export type QrAcquisitionSource = (typeof VALID_QR_SOURCES)[number]

export const PLAQUE_ID_TO_QR_SOURCE: Record<string, QrAcquisitionSource> = {
  "placa-porta": "qr_placa",
  "display-acrilico": "qr_display",
  "cartao-pedido": "qr_cartao",
}

export function isValidQrSource(value: string | null | undefined): value is QrAcquisitionSource {
  return Boolean(value && (VALID_QR_SOURCES as readonly string[]).includes(value))
}

/**
 * Appends `?src=qr_...` to a store profile URL for a given plaque template.
 */
export function appendQrSourceToUrl(profileUrl: string, templateId: string): string {
  const src = PLAQUE_ID_TO_QR_SOURCE[templateId] || "qr_placa"
  try {
    const parsed = new URL(profileUrl)
    parsed.searchParams.set("src", src)
    return parsed.toString()
  } catch {
    const sep = profileUrl.includes("?") ? "&" : "?"
    return `${profileUrl}${sep}src=${encodeURIComponent(src)}`
  }
}

/**
 * Serializes the QR attribution cookie value (`<source>:<partnerId>`).
 */
export function serializeQrSourceCookie(source: QrAcquisitionSource, partnerId: string): string {
  return `${source}:${partnerId}`
}

/**
 * Parses the QR attribution cookie and ensures it belongs to `expectedPartnerId`.
 */
export function parseQrSourceCookie(
  rawValue: string | null | undefined,
  expectedPartnerId: string
): QrAcquisitionSource | null {
  if (!rawValue || !expectedPartnerId) return null
  const decoded = decodeURIComponent(rawValue).trim()
  const sepIdx = decoded.indexOf(":")
  if (sepIdx <= 0) return null

  const source = decoded.slice(0, sepIdx)
  const partnerId = decoded.slice(sepIdx + 1)

  if (partnerId !== expectedPartnerId) return null
  if (!isValidQrSource(source)) return null
  return source
}
