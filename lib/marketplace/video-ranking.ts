/**
 * Fair, meritocratic ranking & seller diversity helpers for community videos.
 * Pure functions (server + client safe, zero external dependencies).
 */

export type CommunityVideoGeoScope = "city" | "state" | "national"

export interface RankableVideoCandidate {
  id: string
  partner_id?: string | null
  store_id?: string | null
  views_count?: number | null
  views_last_30_days?: number | null
  clicks_count?: number | null
  clicks_last_30_days?: number | null
  orders_origin_count?: number | null
  likes_count?: number | null
  published_at?: string | null
  created_at?: string | null
  geo_scope?: CommunityVideoGeoScope
}

function logNorm(value: number, cap: number): number {
  const safeVal = Math.max(0, Number(value) || 0)
  const safeCap = Math.max(1, Number(cap) || 1)
  return Math.min(Math.log(1 + safeVal) / Math.log(1 + safeCap), 1)
}

function getVideoStoreKey(video: RankableVideoCandidate): string | null {
  return video.store_id || video.partner_id || null
}

/**
 * Fair meritocratic score [0..1] for community videos:
 * - 30% orders originated (logarithmic, prevents runaway monopoly)
 * - 15% recent 30d product clicks (logarithmic)
 * - 10% Bayesian-smoothed CTR (rewards high-intent videos from small stores)
 * - 15% likes (logarithmic)
 * - 10% recent 30d views (logarithmic)
 * - 20% smooth freshness + cold-start fairness for brand-new videos (<=3d & <30 views)
 */
export function calcCommunityVideoScore(
  video: RankableVideoCandidate,
  now = Date.now(),
): number {
  const views30d = Math.max(0, Number(video.views_last_30_days ?? video.views_count ?? 0))
  const clicks30d = Math.max(0, Number(video.clicks_last_30_days ?? video.clicks_count ?? 0))
  const orders = Math.max(0, Number(video.orders_origin_count ?? 0))
  const likes = Math.max(0, Number(video.likes_count ?? 0))

  // Bayesian-smoothed CTR: prior of 1 click per 20 views (5% baseline), capped at 15%
  const smoothedCtr = (clicks30d + 1) / (views30d + 20)
  const ctrNorm = Math.min(smoothedCtr / 0.15, 1)

  const refDate = video.published_at || video.created_at
  let freshnessNorm = 0
  let coldStartBoost = 0
  if (refDate) {
    const ageDays = Math.max(0, (now - new Date(refDate).getTime()) / 86_400_000)
    if (Number.isFinite(ageDays)) {
      freshnessNorm = Math.max(0, 1 - ageDays / 21)
      // Give brand-new videos with low impressions a fair initial window
      if (ageDays <= 3 && views30d < 30) {
        coldStartBoost = 0.08 * (1 - views30d / 30)
      }
    }
  }

  const score =
    0.30 * logNorm(orders, 15) +
    0.15 * logNorm(clicks30d, 60) +
    0.10 * ctrNorm +
    0.15 * logNorm(likes, 40) +
    0.10 * logNorm(views30d, 300) +
    0.20 * freshnessNorm +
    coldStartBoost

  return Math.min(Math.max(score, 0), 1)
}

/**
 * Diversifies videos by store so no single seller dominates consecutive slots
 * or floods the carousel.
 * - maxConsecutive: default 1 (never 2 videos from the same store back-to-back if avoidable)
 * - maxPerStore: default 2 in the primary pass (extra videos go to tail only if needed to fill limit)
 */
export function applyVideoSellerDiversity<T extends RankableVideoCandidate>(
  videos: T[],
  options: { maxConsecutive?: number; maxPerStore?: number } = {},
): T[] {
  const maxConsecutive = options.maxConsecutive ?? 1
  const maxPerStore = options.maxPerStore ?? 2
  if (videos.length <= 1) return videos

  const primary: T[] = []
  const overflow: T[] = []
  const storeCounts = new Map<string, number>()

  for (const video of videos) {
    const key = getVideoStoreKey(video)
    if (!key) {
      primary.push(video)
      continue
    }
    const count = storeCounts.get(key) || 0
    if (count < maxPerStore) {
      storeCounts.set(key, count + 1)
      primary.push(video)
    } else {
      overflow.push(video)
    }
  }

  const spreadConsecutive = (list: T[]): T[] => {
    if (list.length <= maxConsecutive) return list
    const result: T[] = []
    const deferred: T[] = []

    const countTail = (key: string | null): number => {
      if (!key) return 0
      let count = 0
      for (let i = result.length - 1; i >= 0; i--) {
        if (getVideoStoreKey(result[i]) === key) count++
        else break
      }
      return count
    }

    const drain = () => {
      let placed = true
      while (placed && deferred.length > 0) {
        placed = false
        for (let i = 0; i < deferred.length; i++) {
          const key = getVideoStoreKey(deferred[i])
          if (countTail(key) < maxConsecutive) {
            result.push(deferred.splice(i, 1)[0])
            placed = true
            break
          }
        }
      }
    }

    for (const item of list) {
      drain()
      const key = getVideoStoreKey(item)
      if (!key || countTail(key) < maxConsecutive) {
        result.push(item)
        drain()
      } else {
        deferred.push(item)
      }
    }

    drain()
    return [...result, ...deferred]
  }

  return [...spreadConsecutive(primary), ...spreadConsecutive(overflow)]
}

const GEO_PRIORITY: Record<CommunityVideoGeoScope, number> = {
  city: 0,
  state: 1,
  national: 2,
}

/**
 * Ranks videos fairly within each geographic tier (city -> state -> national),
 * applies per-store diversity, and returns up to `limit` items.
 */
export function rankAndDiversifyCommunityVideos<T extends RankableVideoCandidate>(
  videos: T[],
  options: { limit?: number; now?: number; maxConsecutive?: number; maxPerStore?: number } = {},
): T[] {
  if (!Array.isArray(videos) || videos.length === 0) return []
  const now = options.now ?? Date.now()
  const limit = options.limit ?? videos.length

  const tiers: Record<CommunityVideoGeoScope, T[]> = {
    city: [],
    state: [],
    national: [],
  }

  for (const v of videos) {
    const scope: CommunityVideoGeoScope = v.geo_scope || "national"
    tiers[scope].push(v)
  }

  const sortTier = (list: T[]) => {
    const scored = list.map((video) => ({
      video,
      score: calcCommunityVideoScore(video, now),
      ts: new Date(video.published_at || video.created_at || 0).getTime() || 0,
    }))
    scored.sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.0001) return b.score - a.score
      return b.ts - a.ts
    })
    return applyVideoSellerDiversity(
      scored.map((s) => s.video),
      {
        maxConsecutive: options.maxConsecutive ?? 1,
        maxPerStore: options.maxPerStore ?? 2,
      },
    )
  }

  const combined = [
    ...sortTier(tiers.city),
    ...sortTier(tiers.state),
    ...sortTier(tiers.national),
  ]

  return combined.slice(0, limit)
}

/**
 * Reranks videos using a personalizer while strictly preserving geographic tier order
 * (city videos always stay ahead of state/national fallbacks).
 */
export function rerankVideosPreservingGeoTier<T extends RankableVideoCandidate>(
  videos: T[],
  rerankTier: (tierVideos: T[]) => T[],
): T[] {
  if (videos.length <= 1) return videos
  const grouped: Record<number, T[]> = { 0: [], 1: [], 2: [] }
  for (const v of videos) {
    const p = GEO_PRIORITY[v.geo_scope || "national"] ?? 2
    grouped[p].push(v)
  }
  return [
    ...rerankTier(grouped[0]),
    ...rerankTier(grouped[1]),
    ...rerankTier(grouped[2]),
  ]
}
