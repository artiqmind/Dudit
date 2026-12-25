import crypto from 'crypto'
import sharp from 'sharp'
import { redis } from "@/lib/redis"

export interface ImageCache {
  hash: string
  phash?: string | null
  riskLevel: 'low' | 'medium' | 'high'
  confidence: number
  categories: { name: string; confidence: number }[]
  status: 'APPROVED' | 'FLAGGED' | 'BLOCKED'
}

const CACHE_TTL = 60 * 60 * 24 * 30 // 30 dias em segundos
export const DEFAULT_MAX_HAMMING_DISTANCE = 7 // Tolerância para considerar a mesma imagem visualmente (~89% similaridade, limite do pigeonhole de 8 chunks)
const IMAGE_CACHE_VERSION = 'v4'
const PHASH_CACHE_VERSION = 'v2'
const IMG_STATUS_CACHE_VERSION = 'v2'

/**
 * Calcula hash SHA256 de um buffer de imagem (mais rápido e seguro que MD5)
 */
export async function calculateImageHash(buffer: Buffer): Promise<string> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', new Uint8Array(buffer))
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Calcula o Perceptual Hash (dHash) de 64 bits de uma imagem usando sharp.
 * Redimensiona para 9x8 em tons de cinza e compara os gradientes de pixels adjacentes.
 * É imune a recompressão (WhatsApp/JPEG/WebP), leves cortes e redimensionamento.
 * Retorna string hexadecimal de 16 caracteres (64 bits) ou null em caso de erro.
 */
export async function calculatePerceptualHash(buffer: Buffer): Promise<string | null> {
  try {
    const pixels = await sharp(buffer)
      .resize(9, 8, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer()

    let hash = BigInt(0)
    let bitIndex = 0
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const left = pixels[row * 9 + col]
        const right = pixels[row * 9 + (col + 1)]
        if (left > right) {
          hash |= (BigInt(1) << BigInt(bitIndex))
        }
        bitIndex++
      }
    }
    return hash.toString(16).padStart(16, '0')
  } catch (error) {
    console.warn('[PERCEPTUAL HASH] Failed to compute dHash, skipping visual hash:', error instanceof Error ? error.message : error)
    return null
  }
}

/**
 * Calcula a Distância de Hamming entre dois hashes hexadecimais de 64 bits.
 * Retorna o número de bits diferentes (0 a 64).
 */
export function calculateHammingDistance(hex1: string, hex2: string): number {
  try {
    const zero = BigInt(0)
    const one = BigInt(1)
    let x = BigInt('0x' + hex1) ^ BigInt('0x' + hex2)
    let count = 0
    while (x > zero) {
      if (x & one) count++
      x >>= one
    }
    return count
  } catch {
    return 64
  }
}

/**
 * Verifica se imagem já foi moderada antes no Redis (GLOBAL por hash SHA-256)
 * Camada 1: Custo zero, match exato de bytes
 */
export async function getImageFromCache(hash: string): Promise<ImageCache | null> {
  try {
    const cacheKey = `moderation:image:${IMAGE_CACHE_VERSION}:${hash}`
    const cached = await redis.get(cacheKey)

    if (cached) {
      console.log('Image found in Redis cache (SHA256 exact match):', {
        hash: hash.slice(0, 12) + '...',
        status: (cached as any).status,
      })
      return cached as ImageCache
    }

    return null
  } catch (error) {
    console.error('Error reading from Redis cache:', error)
    return null
  }
}

/**
 * Busca por imagem visualmente similar (pHash) no Redis foi desativada para
 * evitar 8x SMEMBERS por upload e 16x comandos de escrita (8 chunks) por imagem.
 * O cache exato por SHA-256 (getImageFromCache) continua ativo.
 */
export async function findSimilarImageInCache(
  _phash: string,
  _maxDistance: number = DEFAULT_MAX_HAMMING_DISTANCE
): Promise<{ cached: ImageCache; distance: number } | null> {
  return null
}

/**
 * Salva resultado de moderação no Redis com TTL (GLOBAL por hash SHA-256).
 * Qualquer upload futuro da mesma imagem reaproveita o resultado com 1 único comando.
 */
export async function cacheImageModeration(
  hash: string,
  riskLevel: 'low' | 'medium' | 'high',
  confidence: number,
  categories: { name: string; confidence: number }[],
  status: 'APPROVED' | 'FLAGGED' | 'BLOCKED',
  phash?: string | null,
): Promise<void> {
  try {
    const cacheKey = `moderation:image:${IMAGE_CACHE_VERSION}:${hash}`

    const cacheData: ImageCache = {
      hash,
      phash: phash || null,
      riskLevel,
      confidence,
      categories,
      status,
    }

    await redis.setex(cacheKey, CACHE_TTL, cacheData)
  } catch (error) {
    console.error('Error writing to Redis cache:', error)
    // Se falhar, não quebra o upload - apenas não cacheou
  }
}

/**
 * Normaliza um caminho ou URL de imagem para chave única de cache no Redis.
 */
export function normalizeImageKey(input: string): string {
  if (!input || typeof input !== "string") return ""
  let clean = input.trim()
  clean = clean.replace(/^https?:\/\/[^\/]+\//i, "")
  clean = clean.replace(/^\/+/, "")
  clean = clean.split("?")[0].split("#")[0]
  return clean.toLowerCase()
}

/**
 * Registra o status de moderação diretamente pela URL/chave da imagem no Redis.
 * Permite checagem instantânea O(1) sem recalcular hash de imagem já enviada.
 */
export async function cacheImageUrlStatus(
  imageUrlOrKey: string,
  status: "APPROVED" | "FLAGGED",
  ttlSeconds: number = CACHE_TTL,
): Promise<void> {
  const normKey = normalizeImageKey(imageUrlOrKey)
  if (!normKey) return
  try {
    const key = `moderation:img_status:${IMG_STATUS_CACHE_VERSION}:${normKey}`
    await redis.setex(key, ttlSeconds, status)
  } catch (err) {
    console.warn("[IMAGE CACHE] Failed to cache image URL status in Redis:", err)
  }
}

/**
 * Consulta se uma URL/chave de imagem já tem decisão de moderação gravada no Redis.
 */
export async function getImageUrlStatus(
  imageUrlOrKey: string,
): Promise<"APPROVED" | "FLAGGED" | null> {
  const normKey = normalizeImageKey(imageUrlOrKey)
  if (!normKey) return null
  try {
    const key = `moderation:img_status:${IMG_STATUS_CACHE_VERSION}:${normKey}`
    const res = await redis.get<string>(key)
    if (res === "APPROVED" || res === "FLAGGED") {
      return res
    }
    return null
  } catch (err) {
    console.warn("[IMAGE CACHE] Failed to get image URL status from Redis:", err)
    return null
  }
}
