import "server-only"
import sharp from "sharp"
import { randomBytes } from "crypto"
import { uploadBufferToR2 } from "@/lib/r2/server"
import { R2_PREFIXES } from "@/lib/r2/config"
import { getR2PublicUrl, validateR2Config } from "@/lib/r2/r2-server-config"

const IMAGE_FETCH_TIMEOUT_MS = 5_000
const MAX_EXTERNAL_IMAGE_BYTES = 8 * 1024 * 1024 // 8 MB
const MAX_CONCURRENT_DOWNLOADS = 3

const MULTI_IMAGE_HEADER_REGEX =
  /^(url\s*imagem|imagem|foto|image|image\s*src|link\s*(da\s*)?imagem|url\s*foto|imagem\s*de\s*capa|fotos|imagens|url\s*das\s*imagens)(\s*\d+)?$/i

/**
 * Blocks SSRF targets (localhost, private IPv4/IPv6 ranges, link-local, metadata endpoints).
 */
function isSafeExternalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim()
  if (!lower) return false
  if (
    lower === "localhost" ||
    lower === "0.0.0.0" ||
    lower === "::1" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower.endsWith(".localhost")
  ) {
    return false
  }
  // Block IPv4 private / link-local / loopback ranges
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4Match) {
    const a = Number(ipv4Match[1])
    const b = Number(ipv4Match[2])
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31)
    ) {
      return false
    }
  }
  // Block bracketed IPv6 literals
  if (lower.startsWith("[") || lower.includes(":")) {
    return false
  }
  return true
}

/**
 * Normalizes common share links (Google Drive, Dropbox) into direct downloadable image URLs.
 */
export function normalizeExternalImageUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null
  }
  if (!isSafeExternalHostname(parsed.hostname)) {
    return null
  }

  // Google Drive: https://drive.google.com/file/d/<ID>/view... -> direct download
  if (parsed.hostname.toLowerCase() === "drive.google.com") {
    const fileMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/)
    const idParam = parsed.searchParams.get("id")
    const fileId = fileMatch?.[1] || idParam
    if (fileId) {
      return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
    }
  }

  // Dropbox: ?dl=0 -> ?dl=1
  if (parsed.hostname.toLowerCase().endsWith("dropbox.com")) {
    parsed.searchParams.set("dl", "1")
    return parsed.toString()
  }

  return parsed.toString()
}

function splitRawUrls(raw: string | undefined | null): string[] {
  if (!raw || !raw.trim()) return []
  return raw
    .split(/[\n;|,]+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s))
}

/**
 * Extracts deduplicated external image URLs from both the mapped `images` field
 * and any numbered/standard image columns in `rawRow` (e.g. `URL imagem 1..6`, `Imagem de Capa`, `Image Src`),
 * capped at `maxImages`.
 */
export function extractImageUrlsFromRow(
  row: Record<string, string>,
  rawRow: Record<string, string> | undefined,
  maxImages: number,
): string[] {
  const cap = Math.max(0, Math.min(20, Math.floor(maxImages || 5)))
  if (cap === 0) return []

  const seen = new Set<string>()
  const collected: string[] = []

  const addCandidate = (candidate: string) => {
    if (collected.length >= cap) return
    const normalized = normalizeExternalImageUrl(candidate)
    if (!normalized || seen.has(normalized)) return
    seen.add(normalized)
    collected.push(normalized)
  }

  // 1. Explicitly mapped `images` column
  for (const url of splitRawUrls(row["images"])) {
    addCandidate(url)
  }

  // 2. Multi-column image headers in rawRow (Tiny/Bling/Shopee/ML/Shopify/Elo7)
  if (rawRow && collected.length < cap) {
    for (const [header, val] of Object.entries(rawRow)) {
      if (collected.length >= cap) break
      if (!val || typeof val !== "string") continue
      const normHeader = header
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[-_.:()]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
      if (!MULTI_IMAGE_HEADER_REGEX.test(normHeader)) continue
      for (const url of splitRawUrls(val)) {
        addCandidate(url)
      }
    }
  }

  return collected
}

async function downloadAndUploadSingleImage(
  url: string,
  partnerId: string,
  prefix: string,
): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "DuditImporter/1.0 (+https://dudit.com.br)",
        Accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
      },
    })
    if (!res.ok) return null

    // Re-check final URL hostname after redirects against SSRF
    try {
      const finalUrl = new URL(res.url || url)
      if (!isSafeExternalHostname(finalUrl.hostname)) return null
    } catch {
      return null
    }

    const contentLength = Number(res.headers.get("content-length") || 0)
    if (contentLength > MAX_EXTERNAL_IMAGE_BYTES) return null

    const arrayBuf = await res.arrayBuffer()
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > MAX_EXTERNAL_IMAGE_BYTES) {
      return null
    }

    const rawBuffer = Buffer.from(arrayBuf)
    // Verify it is actually a valid raster image (rejects HTML login pages / 404 pages)
    const meta = await sharp(rawBuffer).metadata().catch(() => null)
    if (!meta || !meta.width || !meta.height) {
      return null
    }

    const optimizedBuffer = await sharp(rawBuffer)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer()

    const rand = randomBytes(6).toString("hex")
    const key = `${prefix}/${partnerId}/import-${Date.now()}-${rand}.webp`

    await uploadBufferToR2({
      buffer: optimizedBuffer,
      key,
      contentType: "image/webp",
    })

    const baseUrl = getR2PublicUrl().replace(/\/+$/, "")
    return `${baseUrl}/${key}`
  } catch {
    return null
  }
}

/**
 * Downloads external image URLs, validates/optimizes them to WebP, and uploads them to R2.
 * Respects `maxImages` (from partner's plan limit) and caches results across rows in the same import.
 * Broken/private URLs fail silently so the product/service row still imports cleanly.
 */
export async function importExternalImagesToR2(
  urls: string[],
  options: {
    partnerId: string
    entityType: "products" | "services"
    maxImages: number
    urlCache?: Map<string, string | null>
  },
): Promise<string[]> {
  if (!urls || urls.length === 0) return []
  const configValidation = validateR2Config()
  if (!configValidation.valid) return []

  const cap = Math.max(0, Math.min(20, Math.floor(options.maxImages || 5)))
  const targetUrls = urls.slice(0, cap)
  if (targetUrls.length === 0) return []

  const prefix = options.entityType === "services" ? R2_PREFIXES.services : R2_PREFIXES.products
  const cache = options.urlCache
  const uploaded: string[] = []

  for (let i = 0; i < targetUrls.length; i += MAX_CONCURRENT_DOWNLOADS) {
    const chunk = targetUrls.slice(i, i + MAX_CONCURRENT_DOWNLOADS)
    const results = await Promise.all(
      chunk.map(async (url) => {
        if (cache && cache.has(url)) {
          return cache.get(url) ?? null
        }
        const r2Url = await downloadAndUploadSingleImage(url, options.partnerId, prefix)
        if (cache) cache.set(url, r2Url)
        return r2Url
      }),
    )
    for (const r2Url of results) {
      if (r2Url && uploaded.length < cap) {
        uploaded.push(r2Url)
      }
    }
  }

  return uploaded
}
