import "server-only"

import { unstable_cache } from "next/cache"

const erpPageInFlight = new Map<string, Promise<any>>()

/**
 * Shared cache wrapper for ERP read models.
 *
 * Authorization is intentionally performed by the caller before invoking this
 * helper. The cached function only receives tenant-scoped, read-only data and
 * is invalidated by the entity tag whenever a mutation succeeds.
 *
 * Coalesces concurrent in-flight misses on the same cache key to prevent
 * stampedes when multiple RSC renders/prefetches hit an expired entry.
 */
export function getCachedErpPage<T>(
  keyParts: string[],
  tags: string[],
  loader: () => Promise<T>,
  revalidate = 60,
): Promise<T> {
  const inflightKey = keyParts.join(":")
  const existing = erpPageInFlight.get(inflightKey)
  if (existing) return existing as Promise<T>

  const pending = unstable_cache(loader, keyParts, { tags, revalidate })().finally(() => {
    if (erpPageInFlight.get(inflightKey) === pending) {
      erpPageInFlight.delete(inflightKey)
    }
  })

  erpPageInFlight.set(inflightKey, pending)
  return pending
}
