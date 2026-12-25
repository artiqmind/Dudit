import "server-only"
import { syncToExploreRedis, removeFromExploreRedis } from "@/lib/redis-sync"
import { TAGS } from "@/lib/utils/revalidation-tags"
import { invalidateInMemoryVersionCache } from "@/app/actions/marketplace/search"
import { invalidateSharedHomeSectionsCache } from "@/app/actions/marketplace/discover"

let localCacheVersion = 1

export async function getCacheVersion(): Promise<number> {
  return localCacheVersion
}

export async function incrementCacheVersion(): Promise<number> {
  localCacheVersion++
  invalidateSharedHomeSectionsCache()
  await invalidateInMemoryVersionCache()
  return localCacheVersion
}

export async function invalidateProductCache(
  productId: string,
  partnerId: string,
  action: 'create' | 'update' | 'delete' = 'update',
  options?: { silent?: boolean }
) {
  console.log(`[CACHE] INVALIDATING product:${productId} (partner:${partnerId}) action:${action} silent:${!!options?.silent}`)

  // Stock, price, and visibility changes must also purge the process-local
  // marketplace result cache. `silent` skips remote index work, not freshness.
  await incrementCacheVersion()

  if (!options?.silent) {
    // 2. Synchronize individual product cache (ZSETs and object cache) for direct requests/FTS
    try {
      if (action === 'delete') {
        await removeFromExploreRedis(productId, "produto", true, false, true)
      } else {
        await syncToExploreRedis({ id: productId, type: "produto", data: {}, silent: true, skipVersionBump: true })
      }
    } catch (error) {
      console.error(`[CACHE] Erro ao sincronizar ZSETs do Redis:`, error)
    }
  }

  // 3. Purge Next.js Cache Layers
  try {
    const { revalidateTag, revalidatePath, updateTag } = await import('next/cache')
    const expireTagImmediately = (tag: string) => {
      try {
        if (typeof updateTag === 'function') {
          updateTag(tag)
          return
        }
      } catch {
        // Fallback below when invoked outside a Server Action (e.g. Route Handler)
      }
      try {
        (revalidateTag as any)(tag, 'max')
      } catch {
        // Silently ignore - Next.js 16 throws if called during render
      }
    }

    // Always revalidate the specific product tag (for vitrine consistency)
    expireTagImmediately(`product-${productId}`)

    // Always revalidate the list tags and path so that the ERP product list updates instantly
    expireTagImmediately(`partner-${partnerId}`)
    expireTagImmediately(TAGS.products(partnerId))
    expireTagImmediately('products')

    // Force the Next.js router cache to refresh the products page
    try {
      revalidatePath('/erp/produtos')
    } catch {
      // Silently ignore if called during render
    }
  } catch (error) {
    console.error(`[CACHE] Erro ao revalidar Next.js cache layers:`, error)
  }

  console.log(`[CACHE] INVALIDATION COMPLETE product:${productId}`)
}

/**
 * Invalida cache para múltiplos produtos de um mesmo parceiro em lote,
 * evitando revalidar tags globais/parceiro/rotas N vezes em loops de sincronização.
 */
export async function invalidateProductsBatchCache(
  productIds: string[],
  partnerId: string,
  options?: { silent?: boolean }
) {
  if (productIds.length === 0) return

  await incrementCacheVersion()

  if (!options?.silent) {
    try {
      await syncToExploreRedis({ id: productIds[0], type: "produto", data: {}, silent: true })
    } catch (error) {
      console.error(`[CACHE] Erro ao sincronizar cache do marketplace em lote:`, error)
    }
  }

  try {
    const { revalidateTag, revalidatePath, updateTag } = await import('next/cache')
    const expireTagImmediately = (tag: string) => {
      try {
        if (typeof updateTag === 'function') {
          updateTag(tag)
          return
        }
      } catch {
        // Fallback below when invoked outside a Server Action
      }
      try {
        (revalidateTag as any)(tag, 'max')
      } catch {
        // Silently ignore - Next.js 16 throws if called during render
      }
    }

    for (const pid of productIds) {
      expireTagImmediately(`product-${pid}`)
    }

    expireTagImmediately(`partner-${partnerId}`)
    expireTagImmediately(TAGS.products(partnerId))
    expireTagImmediately('products')

    try {
      revalidatePath('/erp/produtos')
    } catch {
      // Silently ignore if called during render
    }
  } catch (error) {
    console.error(`[CACHE] Erro ao revalidar Next.js cache layers em lote:`, error)
  }
}

export async function invalidateStoreCache(
  storeId: string,
  partnerId: string,
  slug?: string,
  options?: { silent?: boolean }
) {
  console.log(`[CACHE] INVALIDATING store:${storeId} (partner:${partnerId}) slug:${slug}`)
  // Search cache entries include store names, status, and marketplace visibility.
  // Bump the shared search version even for silent mutations; silent only skips
  // optional remote index work.
  await incrementCacheVersion()

  try {
    const { revalidateTag, revalidatePath } = await import('next/cache')
    const safeRevalidateTag = (tag: string) => {
      try {
        (revalidateTag as any)(tag, 'max')
      } catch {
        // Silently ignore
      }
    }

    safeRevalidateTag(`store-${storeId}`)
    safeRevalidateTag(TAGS.storeProfile(storeId))
    safeRevalidateTag("store-profile")
    safeRevalidateTag("store-products")
    // Expira imediatamente o cache do parceiro (read-your-own-writes no checklist/dashboard do ERP)
    try {
      (revalidateTag as any)(TAGS.partner(partnerId), { expire: 0 })
    } catch {
      safeRevalidateTag(TAGS.partner(partnerId))
    }
    safeRevalidateTag(TAGS.products(partnerId))
    safeRevalidateTag(TAGS.storeProducts(partnerId, storeId))

    if (slug) {
      safeRevalidateTag(`store-${slug}`)
      try {
        revalidatePath(`/${slug}`)
      } catch { }
    }

    try {
      revalidatePath("/sacola")
      revalidatePath("/erp/lojas")
      revalidatePath("/erp/inicio")
    } catch { }
  } catch (error) {
    console.error(`[CACHE] Erro ao revalidar store cache:`, error)
  }
}

export async function invalidateServiceCache(
  serviceId: string,
  partnerId: string,
  action: 'create' | 'update' | 'delete' = 'update',
  options?: { silent?: boolean }
) {
  console.log(`[CACHE] INVALIDATING service:${serviceId} (partner:${partnerId}) action:${action} silent:${!!options?.silent}`)
  // Search cache entries are shared across app instances, so every service
  // mutation invalidates them. Silent only skips optional Redis index sync.
  await incrementCacheVersion()

  if (!options?.silent) {
    try {
      if (action === 'delete') {
        await removeFromExploreRedis(serviceId, "servico", true, false, true)
      } else {
        await syncToExploreRedis({ id: serviceId, type: "servico", data: {}, silent: true, skipVersionBump: true })
      }
    } catch (error) {
      console.error(`[CACHE] Erro ao sincronizar servico no Redis:`, error)
    }
  }

  try {
    const { revalidateTag, revalidatePath, updateTag } = await import('next/cache')
    const expireTagImmediately = (tag: string) => {
      try {
        if (typeof updateTag === 'function') {
          updateTag(tag)
          return
        }
      } catch {
        // Fallback below when invoked outside a Server Action (e.g. Route Handler)
      }
      try {
        (revalidateTag as any)(tag, 'max')
      } catch {
        // Silently ignore
      }
    }

    expireTagImmediately(`service-${serviceId}`)
    expireTagImmediately(`partner-${partnerId}`)
    expireTagImmediately(TAGS.services(partnerId))
    expireTagImmediately('services')
    expireTagImmediately(TAGS.marketplace)

    try {
      revalidatePath('/erp/servicos')
    } catch { }
  } catch (error) {
    console.error(`[CACHE] Erro ao revalidar Next.js cache layers para servico:`, error)
  }
}

export async function invalidateRecurringPlanCache(
  planId: string,
  partnerId: string,
  action: 'create' | 'update' | 'delete' = 'update',
  options?: { silent?: boolean }
) {
  console.log(`[CACHE] INVALIDATING recurring_plan:${planId} (partner:${partnerId}) action:${action} silent:${!!options?.silent}`)
  await incrementCacheVersion()

  try {
    const { revalidateTag, revalidatePath, updateTag } = await import('next/cache')
    const expireTagImmediately = (tag: string) => {
      try {
        if (typeof updateTag === 'function') {
          updateTag(tag)
          return
        }
      } catch {
        // Fallback below when invoked outside a Server Action (e.g. Route Handler)
      }
      try {
        (revalidateTag as any)(tag, 'max')
      } catch {
        // Silently ignore
      }
    }

    expireTagImmediately(`recurring-plan-${planId}`)
    expireTagImmediately(`partner-${partnerId}`)
    expireTagImmediately(TAGS.partner(partnerId))
    expireTagImmediately('recurring-plans')
    expireTagImmediately('marketplace-search')
    expireTagImmediately(TAGS.marketplace)

    try {
      revalidatePath('/erp/recorrentes/planos')
    } catch { }
  } catch (error) {
    console.error(`[CACHE] Erro ao revalidar Next.js cache layers para plano recorrente:`, error)
  }
}
