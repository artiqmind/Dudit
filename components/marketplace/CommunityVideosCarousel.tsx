"use client"

import React, { useState, useCallback, useEffect, useMemo, useRef } from "react"
import dynamic from "next/dynamic"
import { useSearchParams } from "next/navigation"
import { HorizontalCarousel } from "./shared-components"
import { CommunityVideoCard } from "./CommunityVideoCard"
import {
  getUserInterestSummary,
  rankCommunityVideosForUser,
  USER_INTERESTS_UPDATED_EVENT,
  type UserInterestSummary,
} from "@/lib/marketplace/user-interests"
import { rerankVideosPreservingGeoTier } from "@/lib/marketplace/video-ranking"
import {
  getCommunityVideoById,
  getCommunityVideos,
  getUserLikedCommunityVideoIds,
  recordVideoView,
} from "@/app/actions/marketplace/community-videos"
import { useSupabase } from "@/providers/supabase-provider"

const VideoModal = dynamic(
  () => import("./VideoModal").then((m) => m.VideoModal),
  { ssr: false }
)

interface CommunityVideosCarouselProps {
  videos: any[]
  title?: string
  citySlug?: string
  initialNextCursor?: string | null
  initialHasMore?: boolean
}

const VIDEOS_PAGE_SIZE = 16

export function CommunityVideosCarousel({
  videos,
  title = "Vídeos da comunidade",
  citySlug,
  initialNextCursor = null,
  initialHasMore = false,
}: CommunityVideosCarouselProps) {
  const { user } = useSupabase()
  const searchParams = useSearchParams()
  const videoParam = searchParams?.get("video") || null
  const deepLinkedRef = useRef<string | null>(null)
  const openedViaPushStateRef = useRef(false)
  const viewedInSessionRef = useRef<Set<string>>(new Set())
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null)
  const [videoDataCache, setVideoDataCache] = useState<Map<string, any>>(new Map())
  const [interestSummary, setInterestSummary] = useState<UserInterestSummary | null>(null)
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set())
  const [likesCountOverrides, setLikesCountOverrides] = useState<Map<string, number>>(new Map())

  // Infinite scroll pagination state
  const [extraVideos, setExtraVideos] = useState<any[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor)
  const [hasMore, setHasMore] = useState<boolean>(Boolean(initialHasMore))
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const loadingRef = useRef(false)
  const requestEpochRef = useRef(0)

  const initialIdsKey = useMemo(() => videos.map((v) => v.id).join(","), [videos])

  // Reset pagination when the initial video list or location changes
  useEffect(() => {
    requestEpochRef.current += 1
    loadingRef.current = false
    setExtraVideos([])
    setNextCursor(initialNextCursor ?? null)
    setHasMore(Boolean(initialHasMore))
    setIsLoadingMore(false)
  }, [initialIdsKey, citySlug, initialNextCursor, initialHasMore])

  useEffect(() => {
    const refresh = () => setInterestSummary(getUserInterestSummary())
    refresh()
    window.addEventListener(USER_INTERESTS_UPDATED_EVENT, refresh)
    return () => window.removeEventListener(USER_INTERESTS_UPDATED_EVENT, refresh)
  }, [])

  useEffect(() => {
    if (!user?.id || !initialIdsKey) {
      setLikedIds(new Set())
      return
    }
    let cancelled = false
    const ids = initialIdsKey.split(",").filter(Boolean)
    getUserLikedCommunityVideoIds(ids)
      .then((liked) => {
        if (!cancelled) setLikedIds(new Set(liked))
      })
      .catch(() => { })
    return () => {
      cancelled = true
    }
  }, [user?.id, initialIdsKey])

  const rankedInitialVideos = useMemo(() => {
    if (!interestSummary || !interestSummary.hasSignals) return videos
    return rerankVideosPreservingGeoTier(videos, (tier) =>
      rankCommunityVideosForUser(tier, interestSummary),
    )
  }, [videos, interestSummary])

  const orderedVideos = useMemo(() => {
    if (extraVideos.length === 0) return rankedInitialVideos
    return [...rankedInitialVideos, ...extraVideos]
  }, [rankedInitialVideos, extraVideos])

  const handleLoadMore = useCallback(async () => {
    if (loadingRef.current || !hasMore) return
    loadingRef.current = true
    setIsLoadingMore(true)
    const epoch = requestEpochRef.current

    try {
      const loadedIds = orderedVideos.map((v) => v.id).filter(Boolean)
      const loadedIdSet = new Set<string>(loadedIds)

      const res = await getCommunityVideos(
        citySlug || undefined,
        nextCursor || undefined,
        VIDEOS_PAGE_SIZE,
        loadedIds,
      )

      if (requestEpochRef.current !== epoch) return

      const freshItems = (res.items || []).filter((item) => item?.id && !loadedIdSet.has(item.id))

      if (freshItems.length > 0) {
        const rankedBatch =
          interestSummary && interestSummary.hasSignals
            ? rerankVideosPreservingGeoTier(freshItems, (tier) =>
                rankCommunityVideosForUser(tier, interestSummary),
              )
            : freshItems

        setExtraVideos((prev) => [...prev, ...rankedBatch])

        if (user?.id) {
          const newIds = freshItems.map((v) => v.id)
          getUserLikedCommunityVideoIds(newIds)
            .then((liked) => {
              if (requestEpochRef.current !== epoch || liked.length === 0) return
              setLikedIds((prev) => {
                const next = new Set(prev)
                for (const id of liked) next.add(id)
                return next
              })
            })
            .catch(() => { })
        }
      }

      setNextCursor(res.nextCursor)
      setHasMore(Boolean(res.hasMore && freshItems.length > 0))
    } catch (err) {
      console.error("[CommunityVideosCarousel] Error loading more videos:", err)
      if (requestEpochRef.current === epoch) {
        setHasMore(false)
      }
    } finally {
      if (requestEpochRef.current === epoch) {
        loadingRef.current = false
        setIsLoadingMore(false)
      }
    }
  }, [hasMore, orderedVideos, citySlug, nextCursor, interestSummary, user?.id])

  const renderLoadingPlaceholder = useCallback(
    () => (
      <>
        {Array.from({ length: 2 }).map((_, i) => (
          <div
            key={`video-skeleton-${i}`}
            className="snap-start shrink-0 w-[176px] animate-pulse"
            aria-hidden="true"
          >
            <div className="w-full aspect-[9/16] rounded-[16px] bg-brand-gray dark:bg-dark-border/30 mb-2.5" />
            <div className="px-0.5 flex items-center gap-2">
              <div className="w-10 h-10 rounded-[8px] bg-brand-gray dark:bg-dark-border/30 shrink-0" />
              <div className="flex-1 space-y-1.5 min-w-0">
                <div className="h-3 w-4/5 rounded bg-brand-gray dark:bg-dark-border/30" />
                <div className="h-3.5 w-1/2 rounded bg-brand-gray dark:bg-dark-border/30" />
              </div>
            </div>
          </div>
        ))}
      </>
    ),
    [],
  )

  const selectedVideo = useMemo(() => {
    if (!selectedVideoId) return null
    const base =
      videoDataCache.get(selectedVideoId) ||
      orderedVideos.find((v) => v.id === selectedVideoId) ||
      null
    if (!base) return null
    const overrideCount = likesCountOverrides.get(base.id)
    return overrideCount !== undefined ? { ...base, likes_count: overrideCount } : base
  }, [selectedVideoId, videoDataCache, orderedVideos, likesCountOverrides])

  const handleOpen = useCallback(
    (videoId: string) => {
      const video = orderedVideos.find((v) => v.id === videoId)
      if (video) {
        setVideoDataCache((prev) => new Map(prev).set(videoId, video))
      }
      viewedInSessionRef.current.add(videoId)
      deepLinkedRef.current = videoId
      setSelectedVideoId(videoId)
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href)
        url.searchParams.set("video", videoId)
        const nextUrl = `${url.pathname}${url.search}${url.hash}`
        if (!openedViaPushStateRef.current) {
          openedViaPushStateRef.current = true
          window.history.pushState(
            { ...(window.history.state || {}), duditVideoModal: true, videoId },
            "",
            nextUrl,
          )
        } else {
          window.history.replaceState(
            { ...(window.history.state || {}), duditVideoModal: true, videoId },
            "",
            nextUrl,
          )
        }
      }
    },
    [orderedVideos],
  )

  const handleSelectVideo = useCallback(
    (videoId: string) => {
      const video = orderedVideos.find((v) => v.id === videoId)
      if (video) {
        setVideoDataCache((prev) => new Map(prev).set(videoId, video))
      }
      if (!viewedInSessionRef.current.has(videoId)) {
        viewedInSessionRef.current.add(videoId)
        recordVideoView(videoId).catch(() => { })
      }
      deepLinkedRef.current = videoId
      setSelectedVideoId(videoId)
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href)
        if (url.searchParams.get("video") !== videoId) {
          url.searchParams.set("video", videoId)
          window.history.replaceState(
            { ...(window.history.state || {}), duditVideoModal: openedViaPushStateRef.current, videoId },
            "",
            `${url.pathname}${url.search}${url.hash}`,
          )
        }
      }
    },
    [orderedVideos],
  )

  // Close video modal when user taps browser/mobile Back button
  useEffect(() => {
    if (typeof window === "undefined") return
    const handlePopState = () => {
      const urlVideo = new URLSearchParams(window.location.search).get("video")
      if (!urlVideo) {
        openedViaPushStateRef.current = false
        deepLinkedRef.current = null
        setSelectedVideoId(null)
      } else {
        deepLinkedRef.current = urlVideo
        setSelectedVideoId(urlVideo)
      }
    }
    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [])

  // Auto-open video when accessed via shared link (?video=<id>)
  useEffect(() => {
    if (!videoParam) {
      deepLinkedRef.current = null
      return
    }
    if (deepLinkedRef.current === videoParam) return
    deepLinkedRef.current = videoParam

    const found = orderedVideos.find((v) => v.id === videoParam)
    if (found) {
      setVideoDataCache((prev) => new Map(prev).set(found.id, found))
      setSelectedVideoId(found.id)
      if (!viewedInSessionRef.current.has(found.id)) {
        viewedInSessionRef.current.add(found.id)
        recordVideoView(found.id).catch(() => { })
      }
      return
    }

    let cancelled = false
    getCommunityVideoById(videoParam)
      .then((fetched) => {
        if (cancelled || !fetched) return
        setVideoDataCache((prev) => new Map(prev).set(fetched.id, fetched))
        setSelectedVideoId(fetched.id)
        if (!viewedInSessionRef.current.has(fetched.id)) {
          viewedInSessionRef.current.add(fetched.id)
          recordVideoView(fetched.id).catch(() => { })
        }
        if (user?.id) {
          getUserLikedCommunityVideoIds([fetched.id])
            .then((liked) => {
              if (!cancelled && liked.includes(fetched.id)) {
                setLikedIds((prev) => new Set(prev).add(fetched.id))
              }
            })
            .catch(() => { })
        }
      })
      .catch(() => { })

    return () => {
      cancelled = true
    }
  }, [videoParam, orderedVideos, user?.id])

  const handleClose = useCallback(() => {
    setSelectedVideoId(null)
    if (typeof window !== "undefined") {
      if (openedViaPushStateRef.current) {
        openedViaPushStateRef.current = false
        window.history.back()
      } else {
        const url = new URL(window.location.href)
        if (url.searchParams.has("video")) {
          url.searchParams.delete("video")
          window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
        }
      }
    }
  }, [])

  const handleLikeChanged = useCallback((videoId: string, liked: boolean, likesCount: number) => {
    setLikedIds((prev) => {
      const next = new Set(prev)
      if (liked) next.add(videoId)
      else next.delete(videoId)
      return next
    })
    setLikesCountOverrides((prev) => new Map(prev).set(videoId, likesCount))
  }, [])

  if ((!orderedVideos || orderedVideos.length === 0) && !selectedVideoId) return null

  return (
    <>
      {orderedVideos.length > 0 && (
        <HorizontalCarousel
          title={title}
          items={orderedVideos}
          itemWidthClass="w-[176px]"
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          onLoadMore={handleLoadMore}
          renderLoadingPlaceholder={renderLoadingPlaceholder}
          renderItem={(video: any, idx?: number) => (
            <CommunityVideoCard
              video={video}
              onOpen={handleOpen}
              priority={(idx ?? orderedVideos.indexOf(video)) < 4}
            />
          )}
        />
      )}
      <VideoModal
        video={selectedVideo}
        videos={orderedVideos}
        isOpen={!!selectedVideoId}
        onClose={handleClose}
        onSelectVideo={handleSelectVideo}
        initialLiked={selectedVideo ? likedIds.has(selectedVideo.id) : false}
        likedIds={likedIds}
        likesCountOverrides={likesCountOverrides}
        onLikeChanged={handleLikeChanged}
        hasMore={hasMore}
        isLoadingMore={isLoadingMore}
        onLoadMore={handleLoadMore}
      />
    </>
  )
}
