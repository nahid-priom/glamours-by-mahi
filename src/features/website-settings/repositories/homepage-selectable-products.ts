/**
 * Homepage Management product pickers — HQ saleable + website-eligible only.
 * Reuses storefront fulfillment context / catalog RPC (no hardcoded branch IDs).
 */

import { resolveStorageUrl } from '@/features/products/repositories/catalog.repository'
import {
  fetchPublishedCatalogSlice,
  fetchPublishedProductsByIds,
  fetchStorefrontCatalogPage,
} from '@/features/storefront/repositories/storefront-catalog.repository'

export type HomepageSelectableProduct = {
  id: string
  name: string
  coverUrl?: string | null
  base_sku?: string | null
  sku?: string | null
  totalStock?: number | null
  status?: string | null
  is_active?: boolean | null
  is_public_visible?: boolean | null
  categories?: { name?: string | null } | null
}

export type HomepageSelectableProductsPage = {
  items: HomepageSelectableProduct[]
  total: number
  page: number
  pageSize: number
}

function productIdFromCatalogItem(item: {
  productId?: string
  product_id?: string
}): string | null {
  const id = (item.productId || item.product_id || '').trim()
  return id || null
}

/**
 * Manual picker options: active + website-eligible.
 * Default: HQ saleable stock > 0 (branch-only stock never appears).
 * Best Selling: `requireHqStock: false` keeps HQ OOS rows selectable.
 */
export async function listHomepageSelectableProducts(params: {
  search?: string
  categoryId?: string | null
  pageSize?: number
  page?: number
  sort?: 'newest' | 'new_arrivals' | 'name'
  /** When false (Best Selling), include publication-eligible HQ OOS products. */
  requireHqStock?: boolean
} = {}): Promise<HomepageSelectableProductsPage> {
  const page = Math.max(1, params.page ?? 1)
  const pageSize = Math.min(Math.max(params.pageSize ?? 80, 1), 80)
  const requireHqStock = params.requireHqStock !== false

  if (!requireHqStock) {
    const slice = await fetchPublishedCatalogSlice({
      page,
      pageSize,
      search: params.search?.trim() || null,
      categoryId: params.categoryId?.trim() || null,
    })
    let items: HomepageSelectableProduct[] = await Promise.all(
      slice.rows.map(async (row) => {
        const cover = row.coverPath
        return {
          id: row.id,
          name: row.name,
          coverUrl: cover ? await resolveStorageUrl(cover, 'thumb') : null,
          base_sku: row.base_sku,
          sku: row.base_sku,
          totalStock: row.totalStock,
          status: row.status ?? 'active',
          is_active: row.is_active,
          is_public_visible: row.is_public_visible,
          categories: row.category?.name ? { name: row.category.name } : null,
        }
      }),
    )
    if (params.sort === 'name') {
      items = [...items].sort((a, b) => a.name.localeCompare(b.name))
    }
    return { items, total: slice.total, page, pageSize }
  }

  // RPC has no explicit "name" alias — recommended sorts by lower(name) ASC.
  const sort =
    params.sort === 'new_arrivals'
      ? 'new_arrivals'
      : params.sort === 'name'
        ? 'recommended'
        : 'newest'

  const rpc = await fetchStorefrontCatalogPage({
    search: params.search?.trim() || null,
    categoryId: params.categoryId?.trim() || null,
    sort,
    page,
    pageSize,
  })

  const items: HomepageSelectableProduct[] = await Promise.all(
    rpc.items.map(async (item) => {
      const id = productIdFromCatalogItem(item) ?? ''
      const stock = Number(item.availableStock ?? 0)
      const coverUrl = item.thumbnailPath
        ? await resolveStorageUrl(item.thumbnailPath, 'thumb')
        : null
      return {
        id,
        name: item.name,
        coverUrl,
        base_sku: item.sku,
        sku: item.sku,
        totalStock: stock,
        status: 'active',
        is_active: true,
        is_public_visible: true,
        categories: item.categoryName ? { name: item.categoryName } : null,
      }
    }),
  )

  return {
    items: items.filter((p) => p.id && Number(p.totalStock ?? 0) > 0),
    total: rpc.total_count,
    page: rpc.page,
    pageSize: rpc.page_size,
  }
}

/** Quick-pin helper: newest HQ listing-eligible product IDs. */
export async function listHomepageSelectableNewestIds(limit = 10): Promise<string[]> {
  const take = Math.max(1, Math.min(limit, 40))
  const rpc = await fetchStorefrontCatalogPage({
    sort: 'new_arrivals',
    page: 1,
    pageSize: take,
  })
  const ids: string[] = []
  for (const item of rpc.items) {
    if (Number(item.availableStock ?? 0) <= 0) continue
    const id = productIdFromCatalogItem(item)
    if (!id || ids.includes(id)) continue
    ids.push(id)
    if (ids.length >= take) break
  }
  if (ids.length >= take) return ids

  // Soft fallback when new_arrivals window is empty — still HQ listing only.
  const newest = await fetchStorefrontCatalogPage({
    sort: 'newest',
    page: 1,
    pageSize: take,
  })
  for (const item of newest.items) {
    if (Number(item.availableStock ?? 0) <= 0) continue
    const id = productIdFromCatalogItem(item)
    if (!id || ids.includes(id)) continue
    ids.push(id)
    if (ids.length >= take) break
  }
  return ids
}

/**
 * Resolve saved manual pins for admin UI (HQ stock labels).
 * OOS / ineligible rows may be missing — selection IDs stay in settings unchanged.
 */
export async function listHomepageSelectedProductsByIds(
  ids: string[],
): Promise<HomepageSelectableProduct[]> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  if (unique.length === 0) return []

  const rows = await fetchPublishedProductsByIds(unique)
  const mapped: HomepageSelectableProduct[] = await Promise.all(
    rows.map(async (row) => {
      const cover = row.coverPath
      return {
        id: row.id,
        name: row.name,
        coverUrl: cover ? await resolveStorageUrl(cover, 'thumb') : null,
        base_sku: row.base_sku,
        sku: row.base_sku,
        totalStock: row.totalStock,
        status: row.status,
        is_active: row.is_active,
        is_public_visible: row.is_public_visible,
        categories: row.category?.name ? { name: row.category.name } : null,
      }
    }),
  )

  const byId = new Map(mapped.map((p) => [p.id, p] as const))
  return unique
    .map((id) => byId.get(id))
    .filter((p): p is HomepageSelectableProduct => Boolean(p))
}
