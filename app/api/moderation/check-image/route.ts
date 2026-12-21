import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser, requirePartnerAccess } from '@/lib/auth/authorization'
import { checkRateLimitForAPI } from '@/lib/security/require-rate-limit'
import { RateLimitCategory } from '@/lib/rate-limiter'
import { moderateImageWithBase64 } from '@/lib/moderation/sightengine-moderation'
import {
  calculateImageHash,
  calculatePerceptualHash,
  findSimilarImageInCache,
  getImageFromCache,
  cacheImageModeration,
} from '@/lib/moderation/image-cache'
import { decideImageStatus } from '@/lib/moderation/image-decision'
import { sendModerationImageFlagged } from '@/lib/services/discord-marketplace-webhook.service'
import { Buffer } from 'buffer'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024 // 10 MB
const MAX_BASE64_CHARS = 15 * 1024 * 1024

/**
 * Endpoint para moderar imagem via Sightengine (com fail-open se indisponível)
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
    }

    const rateLimit = await checkRateLimitForAPI(
      RateLimitCategory.API_GENERAL,
      `moderation-check-image:${user.id}`,
    )
    if (rateLimit.limited) {
      return NextResponse.json(rateLimit.body, { status: rateLimit.status })
    }

    const body = await req.json().catch(() => ({}))
    const base64 = body.base64 || body.image
    if (!base64 || typeof base64 !== 'string') {
      return NextResponse.json({
        success: true,
        fromCache: false,
        analysis: { riskLevel: 'low', confidence: 0, categories: [] },
      })
    }

    if (base64.length > MAX_BASE64_CHARS) {
      return NextResponse.json(
        { error: 'Imagem excede o tamanho máximo permitido (10 MB).' },
        { status: 413 },
      )
    }

    const imageBuffer = Buffer.from(base64.replace(/^data:image\/\w+;base64,/, ''), 'base64')
    if (imageBuffer.length === 0 || imageBuffer.length > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: 'Imagem inválida ou excede o tamanho máximo permitido (10 MB).' },
        { status: 413 },
      )
    }
    const [hash, phash] = await Promise.all([
      calculateImageHash(imageBuffer),
      calculatePerceptualHash(imageBuffer),
    ])

    let cached = await getImageFromCache(hash)
    if (!cached && phash) {
      const visualMatch = await findSimilarImageInCache(phash)
      if (visualMatch && (visualMatch.cached.status === 'FLAGGED' || visualMatch.cached.status === 'BLOCKED')) {
        cached = visualMatch.cached
      }
    }
    if (cached) {
      return NextResponse.json({
        success: true,
        fromCache: true,
        status: cached.status === 'BLOCKED' ? 'FLAGGED' : cached.status,
        analysis: {
          riskLevel: cached.riskLevel,
          confidence: cached.confidence,
          categories: cached.categories,
        },
      })
    }

    const analysis = await moderateImageWithBase64(base64)
    const decision = analysis.isUnavailable
      ? { status: 'APPROVED' as const, message: 'Imagem aprovada.', shouldSaveToR2: true }
      : decideImageStatus(analysis)

    if (!analysis.isUnavailable) {
      await cacheImageModeration(
        hash,
        analysis.riskLevel,
        analysis.confidence,
        analysis.categories,
        decision.status === 'FLAGGED' ? 'FLAGGED' : 'APPROVED',
        phash,
      )
    }

    // Webhook Discord: notificar quando imagem é marcada (fail-open, não bloqueia fluxo)
    if (decision.status === 'FLAGGED' && !analysis.isUnavailable) {
      let verifiedPartnerId: string | undefined
      if (typeof body.partnerId === 'string' && body.partnerId.trim()) {
        try {
          await requirePartnerAccess(body.partnerId.trim(), user)
          verifiedPartnerId = body.partnerId.trim()
        } catch {
          verifiedPartnerId = undefined
        }
      }

      sendModerationImageFlagged({
        imageUrl: `hash:${hash.slice(0, 16)}`,
        imageHash: hash,
        categories: analysis.categories.map(c => c.name),
        confidence: analysis.confidence,
        riskLevel: analysis.riskLevel as "medium" | "high",
        entityType: typeof body.entityType === 'string' ? body.entityType.slice(0, 64) : undefined,
        entityId: typeof body.entityId === 'string' ? body.entityId.slice(0, 128) : undefined,
        partnerId: verifiedPartnerId,
        userId: user.id,
      }).catch(err => console.warn('[CHECK-IMAGE] Discord webhook failed (non-blocking):', err))
    }

    return NextResponse.json({
      success: true,
      fromCache: false,
      status: decision.status,
      analysis,
    })
  } catch (err) {
    console.warn('[CHECK-IMAGE] Error during check, failing open:', err)
    return NextResponse.json({
      success: true,
      fromCache: false,
      status: 'APPROVED',
      analysis: { riskLevel: 'low', confidence: 0, categories: [] },
    })
  }
}
