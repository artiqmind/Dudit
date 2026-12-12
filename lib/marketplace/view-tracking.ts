const VIEW_DEDUP_TTL_MS = 30 * 60 * 1000 // 30 minutes per browser session

/**
 * Records a marketplace entity view at most once per 30 minutes per browser session.
 * Cuts duplicate /api/marketplace/view POSTs (Redis + Postgres writes) on reloads
 * and back/forward navigations while preserving real unique session views.
 */
export function trackMarketplaceViewOnce(
  entityType: "produto" | "servico" | "plano",
  entityId: string,
): void {
  if (!entityId || typeof window === "undefined") return

  const key = `dudit_viewed:${entityType}:${entityId}`
  try {
    const raw = window.sessionStorage.getItem(key)
    if (raw) {
      const ts = Number(raw)
      if (Number.isFinite(ts) && Date.now() - ts < VIEW_DEDUP_TTL_MS) {
        return
      }
    }
    window.sessionStorage.setItem(key, String(Date.now()))
  } catch {
    // Ignore storage errors (private mode / quota) and still fire the request.
  }

  fetch("/api/marketplace/view", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entityType, entityId }),
  }).catch(() => {})
}
