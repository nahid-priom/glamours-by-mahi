import type { Query, QueryClient } from '@tanstack/react-query'
import type { StorefrontProduct } from '../storefront.types'
import { resolvePendingProductImage, resolvePendingRating } from '../storefront.service'
import {
  resolvePendingCategoryImage,
  type MenuCategory,
} from '../repositories/menu-categories.repository'

/**
 * Product and category lists render before their images are signed and before ratings
 * arrive. This fills both in afterwards for every storefront query that holds such items —
 * Homepage sections, categories, Navbar menu, Shop, Search, Related, etc. Each image is
 * applied as soon as it is ready, so one slow or failed image never holds back another.
 *
 * The query's dataUpdatedAt is preserved: filling these in never extends the freshness of
 * stock / price / discount data.
 */

const MAX_DEPTH = 4

type Item = Partial<Omit<StorefrontProduct, 'id'>> &
  Partial<Omit<MenuCategory, 'id'>> & { id: string }

type Patch = (item: Item) => Item

function asItem(value: object): Item | null {
  return typeof (value as Item).id === 'string' ? (value as Item) : null
}

/** The pieces an item still waits for, each with a stable key and a resolver. */
function pendingTasks(item: Item): Array<{ key: string; run: () => Promise<Patch | null> }> {
  const tasks: Array<{ key: string; run: () => Promise<Patch | null> }> = []
  const { id, pendingImagePath, pendingCategoryImagePath, pendingRating } = item

  if (typeof pendingImagePath === 'string') {
    tasks.push({
      key: `p|${pendingImagePath}|${id}`,
      run: async () => {
        const done = await resolvePendingProductImage(item as unknown as StorefrontProduct)
        return (current) => {
          if (current.pendingImagePath !== pendingImagePath) return current
          const { pendingImagePath: _done, ...rest } = current
          const { rating: _r, reviewCount: _c, pendingRating: _p, ...images } = done
          return { ...rest, ...images }
        }
      },
    })
  }
  if (typeof pendingCategoryImagePath === 'string') {
    tasks.push({
      key: `c|${pendingCategoryImagePath}|${id}`,
      run: async () => {
        const done = await resolvePendingCategoryImage(item as unknown as MenuCategory)
        return (current) => {
          if (current.pendingCategoryImagePath !== pendingCategoryImagePath) return current
          const { pendingCategoryImagePath: _done, ...rest } = current
          return { ...rest, imageUrl: done.imageUrl }
        }
      },
    })
  }
  if (pendingRating) {
    tasks.push({
      key: `r|${id}`,
      run: async () => {
        const rating = await resolvePendingRating(id)
        if (!rating) return null
        return (current) => {
          if (!current.pendingRating) return current
          const { pendingRating: _done, ...rest } = current
          return { ...rest, ...rating }
        }
      },
    })
  }
  return tasks
}

/** Walk query data (including a root item) and replace the items `fn` changes. */
function visit(data: unknown, fn: (item: Item) => Item, depth = 0): unknown {
  if (depth > MAX_DEPTH || !data || typeof data !== 'object') return data

  if (Array.isArray(data)) {
    let changed = false
    const next = data.map((value) => {
      const inner = visit(value, fn, depth + 1)
      if (inner !== value) changed = true
      return inner
    })
    return changed ? next : data
  }
  if (Object.getPrototypeOf(data) !== Object.prototype) return data

  const item = asItem(data)
  if (item) {
    const patched = fn(item)
    if (patched !== item) return patched
  }
  let changed = false
  const next: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const inner = visit(value, fn, depth + 1)
    if (inner !== value) changed = true
    next[key] = inner
  }
  return changed ? next : data
}

export function installPendingImageHydrator(queryClient: QueryClient): () => void {
  const cache = queryClient.getQueryCache()
  const working = new Set<string>()
  /** Resolved patches per query, applied together when several land in the same tick. */
  const queued = new Map<
    string,
    { queryKey: readonly unknown[]; patches: Map<string, Patch[]>; tokens: string[] }
  >()

  const flush = (queryHash: string) => {
    const batch = queued.get(queryHash)
    queued.delete(queryHash)
    if (!batch) return
    const current = cache.find({ queryKey: batch.queryKey, exact: true })
    if (current && current.state.data !== undefined) {
      const next = visit(current.state.data, (item) => {
        const patches = batch.patches.get(item.id)
        return patches ? patches.reduce((value, patch) => patch(value), item) : item
      })
      if (next !== current.state.data) {
        queryClient.setQueryData(batch.queryKey, next, {
          updatedAt: current.state.dataUpdatedAt,
        })
      }
    }
    for (const token of batch.tokens) working.delete(token)
  }

  const hydrate = (query: Query) => {
    const items: Item[] = []
    visit(query.state.data, (item) => {
      items.push(item)
      return item
    })
    for (const item of items) {
      for (const task of pendingTasks(item)) {
        const token = `${query.queryHash}::${task.key}`
        if (working.has(token)) continue
        working.add(token)
        void task
          .run()
          .then((patch) => {
            if (!patch) {
              working.delete(token)
              return
            }
            let batch = queued.get(query.queryHash)
            if (!batch) {
              batch = { queryKey: query.queryKey, patches: new Map(), tokens: [] }
              queued.set(query.queryHash, batch)
              setTimeout(() => flush(query.queryHash), 0)
            }
            batch.patches.set(item.id, [...(batch.patches.get(item.id) ?? []), patch])
            batch.tokens.push(token)
          })
          .catch(() => working.delete(token))
      }
    }
  }

  for (const query of cache.getAll()) hydrate(query)

  return cache.subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'success') hydrate(event.query)
  })
}
