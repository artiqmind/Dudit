import { describe, it, expect } from "vitest"
import {
  calcCommunityVideoScore,
  applyVideoSellerDiversity,
  rankAndDiversifyCommunityVideos,
  rerankVideosPreservingGeoTier,
  type RankableVideoCandidate,
} from "./video-ranking"

describe("video-ranking", () => {
  const now = new Date("2026-12-16T12:00:00Z").getTime()
  const dayMs = 86_400_000

  it("rewards conversions, clicks, and likes over raw views alone", () => {
    const highIntent: RankableVideoCandidate = {
      id: "v1",
      views_last_30_days: 50,
      clicks_last_30_days: 10,
      orders_origin_count: 3,
      likes_count: 8,
      published_at: new Date(now - 5 * dayMs).toISOString(),
    }
    const passiveViews: RankableVideoCandidate = {
      id: "v2",
      views_last_30_days: 200,
      clicks_last_30_days: 0,
      orders_origin_count: 0,
      likes_count: 0,
      published_at: new Date(now - 5 * dayMs).toISOString(),
    }

    expect(calcCommunityVideoScore(highIntent, now)).toBeGreaterThan(
      calcCommunityVideoScore(passiveViews, now),
    )
  })

  it("gives brand-new videos a cold-start fairness boost over stale zero-engagement videos", () => {
    const brandNew: RankableVideoCandidate = {
      id: "new",
      views_last_30_days: 2,
      clicks_last_30_days: 0,
      orders_origin_count: 0,
      likes_count: 0,
      published_at: new Date(now - 1 * dayMs).toISOString(),
    }
    const stale: RankableVideoCandidate = {
      id: "old",
      views_last_30_days: 20,
      clicks_last_30_days: 0,
      orders_origin_count: 0,
      likes_count: 0,
      published_at: new Date(now - 25 * dayMs).toISOString(),
    }

    expect(calcCommunityVideoScore(brandNew, now)).toBeGreaterThan(
      calcCommunityVideoScore(stale, now),
    )
  })

  it("prevents a single store from occupying consecutive slots or flooding the carousel", () => {
    const videos: RankableVideoCandidate[] = [
      { id: "a1", store_id: "sA" },
      { id: "a2", store_id: "sA" },
      { id: "a3", store_id: "sA" },
      { id: "b1", store_id: "sB" },
      { id: "c1", store_id: "sC" },
    ]
    const diversified = applyVideoSellerDiversity(videos, { maxConsecutive: 1, maxPerStore: 2 })
    expect(diversified[0].store_id).toBe("sA")
    expect(diversified[1].store_id).not.toBe("sA")
    // 3rd video from store A is pushed to overflow tail
    expect(diversified[diversified.length - 1].id).toBe("a3")
  })

  it("preserves city -> state -> national geographic tier order", () => {
    const videos: RankableVideoCandidate[] = [
      {
        id: "nat-viral",
        store_id: "sN",
        geo_scope: "national",
        views_last_30_days: 500,
        clicks_last_30_days: 80,
        orders_origin_count: 20,
        likes_count: 50,
        published_at: new Date(now - dayMs).toISOString(),
      },
      {
        id: "state-1",
        store_id: "sS",
        geo_scope: "state",
        views_last_30_days: 100,
        published_at: new Date(now - 2 * dayMs).toISOString(),
      },
      {
        id: "city-1",
        store_id: "sC",
        geo_scope: "city",
        views_last_30_days: 5,
        published_at: new Date(now - 3 * dayMs).toISOString(),
      },
    ]

    const ranked = rankAndDiversifyCommunityVideos(videos, { now, limit: 10 })
    expect(ranked.map((v) => v.id)).toEqual(["city-1", "state-1", "nat-viral"])

    const reranked = rerankVideosPreservingGeoTier(ranked, (tier) => [...tier].reverse())
    expect(reranked.map((v) => v.geo_scope)).toEqual(["city", "state", "national"])
  })
})
