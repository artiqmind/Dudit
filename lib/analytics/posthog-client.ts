import type { PostHog } from "posthog-js"

type QueuedEvent = {
  event: string
  properties?: Record<string, any>
}

const MAX_QUEUED_EVENTS = 50

let posthogInstance: PostHog | null = null
let loadPromise: Promise<PostHog | null> | null = null
const pendingEvents: QueuedEvent[] = []

export function getLoadedPostHog(): PostHog | null {
  return posthogInstance
}

export async function loadPostHog(): Promise<PostHog | null> {
  if (typeof window === "undefined") return null
  if (posthogInstance) return posthogInstance
  if (!loadPromise) {
    loadPromise = import("posthog-js")
      .then((mod) => {
        posthogInstance = mod.default
        return posthogInstance
      })
      .catch((err) => {
        loadPromise = null
        console.warn("[PostHog] Failed to lazy-load posthog-js:", err)
        return null
      })
  }
  return loadPromise
}

export function flushQueuedPostHogEvents(): void {
  if (!posthogInstance || !(posthogInstance as any).__loaded) return
  if (pendingEvents.length === 0) return

  const toFlush = pendingEvents.splice(0, pendingEvents.length)
  for (const item of toFlush) {
    try {
      posthogInstance.capture(item.event, item.properties)
    } catch (err) {
      console.warn("[PostHog] Failed to flush queued event:", item.event, err)
    }
  }
}

export function capturePostHogEvent(
  event: string,
  properties?: Record<string, any>,
): void {
  if (typeof window === "undefined") return

  if (posthogInstance && (posthogInstance as any).__loaded) {
    try {
      posthogInstance.capture(event, properties)
    } catch (err) {
      console.warn("[PostHog] Failed to capture event:", event, err)
    }
    return
  }

  if (pendingEvents.length < MAX_QUEUED_EVENTS) {
    pendingEvents.push({ event, properties })
  }
}
