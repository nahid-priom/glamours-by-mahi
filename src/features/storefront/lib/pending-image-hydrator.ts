import type { Query, QueryClient } from '@tanstack/react-query'
import type { StorefrontProduct } from '../storefront.types'
import { resolvePendingProductImage } from '../storefront.service'
import {
  resolvePendingCategoryImage,
  type MenuCategory,
} from '../repositories/menu-categories.repository'

/**
 * Product and category lists render before their images are signed (placeholder +
 * pendingImagePath / pendingCategoryImagePath). This fills the images in afterwards for
 * every storefront query that holds such items — Homepage sections, categories, Navbar
 * menu, Shop, Search, Related, etc. — so no consumer has to opt in.
 *
 * The query's dataUpdatedAt is preserved: filling in image URLs never extends freshness
 * of stock / price / discount data.
 */

const MAX_DEPTH = 4

type PendingItem = StorefrontProduct | MenuCategory

/** Identity of a pending item, or null when the value is not waiting for an image. */
function pendingKey(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null
  const item = value as { id?: unknown; pendingImagePath?: unknown; pendingCategoryImagePath?: unknown }
  if (typeof item.id !== 'string') return null
  if (typeof item.pendingImagePath === 'string') return 'p|' + item.pendingImagePath + '|' + item.id
  if (typeof item.pendingCategoryImagePath === 'string') {
    return 'c|' + item.pendingCategoryImagePath + '|' + item.id
  }
  return null
}

function resolvePendingItem(item: PendingItem): Promise<PendingItem> {
  if (typeof (item as StorefrontProduct).pendingImagePath === 'string') {
    return resolvePendingProductImage(item as StorefrontProduct)
  }
  return resolvePendingCategoryImage(item as MenuCategory)
}

function collectPending(data: unknown, out: PendingItem[], depth = 0): void {
  if (depth > MAX_DEPTH || !data || typeof data !== 'object') return
  if (Array.isArray(data)) {
    for (const item of data) {
      if (pendingKey(item)) out.push(item as PendingItem)
      else collectPending(item, out, depth + 1)
    }
    return
  }
  if (Object.getPrototypeOf(data) !== Object.prototype) return
  for (const value of Object.values(data as Record<string, unknown>)) {
    collectPending(value, out, depth + 1)
  }
}

function replacePending(
  data: unknown,
  resolved: Map<string, PendingItem>,
  depth = 0,
): unknown {
  if (depth > MAX_DEPTH || !data || typeof data !== 'object') return data
  if (Array.isArray(data)) {
    let changed = false
    const next = data.map((item) => {
      const key = pendingKey(item)
      if (key && resolved.has(key)) {
        changed = true
        return resolved.get(key)
      }
      const inner = replacePending(item, resolved, depth + 1)
      if (inner !== item) changed = true
      return inner
    })
    return changed ? next : data
  }
  if (Object.getPrototypeOf(data) !== Object.prototype) return data
  let changed = false
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const inner = replacePending(value, resolved, depth + 1)
    if (inner !== value) changed = true
    next[key] = inner
  }
  return changed ? next : data
}

export function installPendingImageHydrator(queryClient: QueryClient): () => void {
  const cache = queryClient.getQueryCache()
  const working = new Set<string>()

  const hydrate = (query: Query) => {
    const pending: PendingItem[] = []
    collectPending(query.state.data, pending)
    if (pending.length === 0) return
    const token = query.queryHash + '::' + pending.map((p) => p.id).join(',')
    if (working.has(token)) return
    working.add(token)

    void Promise.all(pending.map((item) => resolvePendingItem(item)))
      .then((done) => {
        const resolved = new Map<string, PendingItem>()
        done.forEach((item, i) => {
          resolved.set(pendingKey(pending[i])!, item)
        })
        const current = cache.find({ queryKey: query.queryKey, exact: true })
        if (!current || current.state.data === undefined) return
        const next = replacePending(current.state.data, resolved)
        if (next === current.state.data) return // already refetched / replaced
        queryClient.setQueryData(query.queryKey, next, {
          updatedAt: current.state.dataUpdatedAt,
        })
      })
      .finally(() => {
        working.delete(token)
      })
  }

  for (const query of cache.getAll()) hydrate(query)

  return cache.subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success') hydrate(event.query)
  })
}
