import type { StyleTag } from '@/lib/fashion-catalog'
import {
  fetchPublishedCatalog,
  fetchPublishedCatalogSlice,
  fetchPublishedProductById,
  fetchPublishedProductBySlugHint,
  fetchPublishedProductsByIds,
  fetchStorefrontCatalogPage,
  invalidateStorefrontOrgCache,
  resolveStorefrontImageUrlMap,
  type StorefrontCatalogPageItem,
} from './repositories/storefront-catalog.repository'
import { trackOnlineSale } from './repositories/storefront-orders.repository'
import { fetchProductRatingSummaries } from '@/features/product-reviews/repositories/product-reviews.repository'
import {
  mapCatalogRowsToStorefront,
  mapCatalogToStorefront,
} from './utils/map-catalog-product'
import { createProductSlug } from './utils/product-slug'
import { PRODUCT_PLACEHOLDER } from '@/lib/images/image-utils'
import { ECOMMERCE_STORE_ID, ECOMMERCE_STORE_NAME } from '@/lib/constants'
import type {
  StorefrontFilters,
  StorefrontListResult,
  StorefrontProduct,
  OrderTrackingInfo,
} from './storefront.types'
import type { OrderStatus } from '@/lib/constants'
import { matchesProductSlug } from './utils/product-slug'

const delay = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms))

function applyStorefrontFilters(products: StorefrontProduct[], filters?: StorefrontFilters): StorefrontProduct[] {
  let result = [...products]

  if (filters?.search) {
    const q = filters.search.toLowerCase()
    result = result.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.catalogVariants ?? []).some(
          (v) => v.sku.toLowerCase().includes(q) || v.label.toLowerCase().includes(q),
        ),
    )
  }

  const categorySlugs = filters?.categorySlugs
  if (categorySlugs && categorySlugs.length > 0) {
    const slugSet = new Set(categorySlugs.map((s) => s.toLowerCase()))
    result = result.filter(
      (p) =>
        slugSet.has(p.category.toLowerCase()) ||
        p.tags.some((t) => slugSet.has(t.toLowerCase())),
    )
  } else {
    const categoryFilter = filters?.category
    if (categoryFilter && categoryFilter !== 'all') {
      result = result.filter((p) => p.tags.includes(categoryFilter) || p.category === categoryFilter)
    }
  }

  if (filters?.style && filters.style !== 'all') {
    result = result.filter((p) => p.style === filters.style)
  }

  if (filters?.brand?.trim()) {
    const brand = filters.brand.trim().toLowerCase()
    result = result.filter((p) =>
      p.tags.some((t) => t.toLowerCase() === brand || t.toLowerCase().includes(brand)),
    )
  }

  if (filters?.onSale) {
    result = result.filter((p) => p.onSale || p.tags.includes('sale') || p.category === 'sale')
  }

  if (filters?.minPrice !== undefined) {
    result = result.filter((p) => p.displayPrice >= filters.minPrice!)
  }
  if (filters?.maxPrice !== undefined) {
    result = result.filter((p) => p.displayPrice <= filters.maxPrice!)
  }

  switch (filters?.sort) {
    case 'price-asc':
      result.sort((a, b) => a.displayPrice - b.displayPrice)
      break
    case 'price-desc':
      result.sort((a, b) => b.displayPrice - a.displayPrice)
      break
    case 'popular':
      result.sort((a, b) => b.reviewCount - a.reviewCount || Number(b.isBestSeller) - Number(a.isBestSeller))
      break
    default:
      result.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  }

  return result
}

function isShopVisible(product: StorefrontProduct): boolean {
  if (product.status === 'inactive') return false
  if ((product.displayPrice ?? 0) <= 0) return false
  if (product.catalogVariants?.length) {
    return product.catalogVariants.some((variant) => variant.stock > 0)
  }
  return product.stock > 0
}

function mapSortToCatalogRpc(sort?: StorefrontFilters['sort']): string {
  switch (sort) {
    case 'price-asc':
      return 'price_asc'
    case 'price-desc':
      return 'price_desc'
    case 'popular':
      return 'bestselling'
    case 'newest':
      return 'newest'
    default:
      return 'recommended'
  }
}

function canUseStorefrontCatalogRpc(filters?: StorefrontFilters): boolean {
  // RPC supports search / price / sort / categoryId / pagination.
  // Style, collection, slug-only category, onSale, style-tag, and brand-name
  // heuristics still need the legacy in-memory path until wired by ID.
  if (filters?.styleId?.trim()) return false
  if (filters?.collection) return false
  if (filters?.onSale) return false
  if (filters?.style && filters.style !== 'all') return false
  if (filters?.brand?.trim()) return false
  const hasCategoryId = Boolean(filters?.categoryId?.trim())
  if (filters?.categorySlugs?.length && !hasCategoryId) return false
  if (filters?.category && filters.category !== 'all' && !hasCategoryId) return false
  return true
}

function mapCatalogPageItemToStorefront(
  item: StorefrontCatalogPageItem,
  imageUrl: string | null,
): StorefrontProduct {
  const sku = item.sku
  const slug = item.slug?.trim() || createProductSlug(item.name, sku)
  const stock = Number(item.availableStock ?? 0)
  const displayPrice = Number(item.price ?? 0)
  const compareAt = item.compareAtPrice != null ? Number(item.compareAtPrice) : null
  const onSale = compareAt != null && compareAt > displayPrice

  const categoryLabel = item.categoryName?.trim() || ''
  const filterSlug = categoryLabel
    ? categoryLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
    : null

  return {
    id: item.productId,
    name: item.name,
    sku,
    price: compareAt && compareAt > displayPrice ? compareAt : displayPrice,
    stock,
    store_id: ECOMMERCE_STORE_ID,
    store_name: ECOMMERCE_STORE_NAME,
    status: stock > 0 ? 'active' : 'out_of_stock',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    deleted_at: null,
    slug,
    category: 'new-arrival',
    catalogCategory: categoryLabel,
    tags: [
      ...new Set(
        [filterSlug, item.brandName?.trim()].filter((tag): tag is string => Boolean(tag)),
      ),
    ],
    style: 'casual',
    description: '',
    image: imageUrl ?? PRODUCT_PLACEHOLDER,
    hoverImage: imageUrl ?? PRODUCT_PLACEHOLDER,
    gallery: imageUrl ? [imageUrl] : [PRODUCT_PLACEHOLDER],
    alt: item.name,
    isNew: false,
    isTrending: false,
    isFeatured: false,
    isBestSeller: false,
    isLimited: false,
    onSale,
    salePrice: onSale ? displayPrice : undefined,
    displayPrice,
    rating: 0,
    reviewCount: 0,
    hasVariants: item.hasVariants,
    catalogVariants: item.hasVariants
      ? [{ id: item.productId, sku, label: 'Default', sellingPrice: displayPrice, stock, optionValues: [] }]
      : undefined,
  }
}

/** Map RPC page items with batched signed image URLs (cached). */
async function mapCatalogPageItemsToStorefront(
  items: StorefrontCatalogPageItem[],
): Promise<StorefrontProduct[]> {
  const paths = items
    .map((item) => item.thumbnailPath?.trim())
    .filter((path): path is string => Boolean(path))
  const urlByPath = await resolveStorefrontImageUrlMap(paths)
  return items.map((item) => {
    const path = item.thumbnailPath?.trim() || ''
    return mapCatalogPageItemToStorefront(
      item,
      path ? (urlByPath.get(path) ?? null) : null,
    )
  })
}

async function enrichProductsWithReviewRatings(
  products: StorefrontProduct[],
): Promise<StorefrontProduct[]> {
  if (products.length === 0) return products
  try {
    const map = await fetchProductRatingSummaries(products.map((p) => p.id))
    return products.map((p) => {
      const sum = map[p.id]
      if (!sum) return p
      return { ...p, rating: sum.average, reviewCount: sum.count }
    })
  } catch {
    return products
  }
}

async function listFastShopProducts(
  sort: StorefrontFilters['sort'],
  limit: number,
): Promise<StorefrontProduct[]> {
  try {
    const page = await listShopProductsViaRpcPage({ sort, pageSize: limit }, 1, limit)
    if (page?.products.length) {
      return enrichProductsWithReviewRatings(page.products.slice(0, limit))
    }
  } catch {
    /* ignore */
  }
  try {
    const slice = await listShopProductsViaSlice({ sort: 'newest', pageSize: limit }, 1, limit)
    return enrichProductsWithReviewRatings(slice.products.slice(0, limit))
  } catch {
    return []
  }
}

async function listShopProductsViaRpcPage(
  filters: StorefrontFilters | undefined,
  page: number,
  pageSize: number,
): Promise<StorefrontListResult | null> {
  const rpc = await fetchStorefrontCatalogPage({
    search: filters?.search ?? null,
    categoryId: filters?.categoryId?.trim() || null,
    minPrice: filters?.minPrice ?? null,
    maxPrice: filters?.maxPrice ?? null,
    sort: mapSortToCatalogRpc(filters?.sort),
    page,
    pageSize,
  })
  if (rpc.total_count <= 0 && rpc.items.length === 0) return null
  const products = await enrichProductsWithReviewRatings(
    await mapCatalogPageItemsToStorefront(rpc.items),
  )
  const total = rpc.total_count
  return {
    products,
    total,
    page: rpc.page,
    pageSize: rpc.page_size,
    hasMore: (page - 1) * pageSize + pageSize < total,
  }
}

/** Fast fallback: one PostgREST page only (never the whole catalog). */
async function listShopProductsViaSlice(
  filters: StorefrontFilters | undefined,
  page: number,
  pageSize: number,
): Promise<StorefrontListResult> {
  const slice = await fetchPublishedCatalogSlice({
    page,
    pageSize,
    categoryId: filters?.categoryId ?? null,
    search: filters?.search ?? null,
  })
  const products = await enrichProductsWithReviewRatings(
    (await mapCatalogRowsToStorefront(slice.rows)).filter(isShopVisible),
  )
  // When visibility filters drop rows, totals can be slightly high — acceptable vs full scan.
  return {
    products,
    total: slice.total,
    page,
    pageSize,
    hasMore: (page - 1) * pageSize + pageSize < slice.total,
  }
}

function needsFullCatalogScan(filters?: StorefrontFilters): boolean {
  // Prefer RPC/slice for price + popular sorts (RPC supports sort). Full scan
  // only for filters the RPC cannot express by ID.
  if (filters?.categorySlugs?.length && !filters?.categoryId?.trim()) return true
  if (filters?.onSale) return true
  if (filters?.style && filters.style !== 'all') return true
  if (filters?.brand?.trim()) return true
  return false
}

const STATUS_TIMELINE: OrderStatus[] = ['New', 'Confirmed', 'Packed', 'Courier Booked', 'Shipped', 'Delivered']

// Products manually excluded from the storefront "Best Sellers" section.
const BEST_SELLER_EXCLUDED_NAMES = new Set(['breeze boys twin set', 'heritage wool wrap'])

let cachedCatalog: StorefrontProduct[] | null = null

async function loadCatalog(): Promise<StorefrontProduct[]> {
  if (cachedCatalog) return cachedCatalog
  const rows = await fetchPublishedCatalog()
  cachedCatalog = await mapCatalogRowsToStorefront(rows)
  return cachedCatalog
}

export function invalidateStorefrontCache() {
  cachedCatalog = null
  invalidateStorefrontOrgCache()
}

export const storefrontService = {
  async getShopProducts(filters?: StorefrontFilters): Promise<StorefrontListResult> {
    const page = filters?.page ?? 1
    const pageSize = filters?.pageSize ?? 24
    const start = (page - 1) * pageSize

    // Shop by Style — products picked for a style card in POS.
    if (filters?.styleId?.trim()) {
      try {
        const { homepageService } = await import(
          '@/features/website-settings/services/homepage.service'
        )
        const settings = await homepageService.fetchPublic()
        const style = (settings.shopByStyles ?? []).find(
          (s) => s.id === filters.styleId?.trim(),
        )
        const products = style?.productIds?.length
          ? await this.getProductsByIds(style.productIds, 100)
          : []
        const filtered = applyStorefrontFilters(products, {
          ...filters,
          styleId: null,
          collection: null,
          category: 'all',
          categoryId: null,
          categorySlugs: undefined,
          style: 'all',
        })
        return {
          products: await enrichProductsWithReviewRatings(
            filtered.slice(start, start + pageSize),
          ),
          total: filtered.length,
          page,
          pageSize,
          hasMore: start + pageSize < filtered.length,
        }
      } catch {
        return {
          products: [],
          total: 0,
          page,
          pageSize,
          hasMore: false,
        }
      }
    }

    // Curated homepage collections — same products as Best / New / Trending / Featured.
    if (filters?.collection) {
      let products: StorefrontProduct[] = []
      if (filters.collection === 'best-selling') {
        products = await this.getBestSellers(100)
      } else if (filters.collection === 'new-arrivals') {
        products = await this.getNewArrivals(100)
      } else if (filters.collection === 'trending') {
        products = await this.getTrending(100)
      } else if (filters.collection === 'featured') {
        products = await this.getFeatured(100)
      }
      // Keep category filters so Collection + Category can refine together.
      const filtered = applyStorefrontFilters(products, {
        ...filters,
        collection: null,
      })
      return {
        products: await enrichProductsWithReviewRatings(
          filtered.slice(start, start + pageSize),
        ),
        total: filtered.length,
        page,
        pageSize,
        hasMore: start + pageSize < filtered.length,
      }
    }

    if (canUseStorefrontCatalogRpc(filters)) {
      try {
        const fromRpc = await listShopProductsViaRpcPage(filters, page, pageSize)
        // Only trust RPC when it actually returns rows (empty can mean missing
        // branch prices while legacy product prices still sell).
        if (fromRpc && fromRpc.products.length > 0) return fromRpc
      } catch {
        /* try slice / legacy below */
      }

      try {
        const fromSlice = await listShopProductsViaSlice(filters, page, pageSize)
        if (fromSlice.products.length > 0) return fromSlice
      } catch {
        /* fall through to full catalog */
      }
    } else if (!needsFullCatalogScan(filters)) {
      try {
        const fromSlice = await listShopProductsViaSlice(filters, page, pageSize)
        if (fromSlice.products.length > 0) return fromSlice
      } catch {
        /* fall through */
      }
    }

    // Reliable path: in-memory filter over published catalog (cached after first load).
    const all = (await loadCatalog()).filter(isShopVisible)
    const filtered = applyStorefrontFilters(all, filters)
    return {
      products: await enrichProductsWithReviewRatings(
        filtered.slice(start, start + pageSize),
      ),
      total: filtered.length,
      page,
      pageSize,
      hasMore: start + pageSize < filtered.length,
    }
  },

  async getProductBySlug(slug: string): Promise<StorefrontProduct | null> {
    const trimmed = slug?.trim()
    if (!trimmed) return null

    // Fast path: never pull the full catalog for a single PDP.
    try {
      const row = await fetchPublishedProductBySlugHint(trimmed)
      if (row) {
        const mapped = await mapCatalogToStorefront(row)
        if (
          matchesProductSlug(mapped.slug, trimmed) ||
          mapped.id === trimmed ||
          mapped.sku.toLowerCase() === trimmed.toLowerCase()
        ) {
          const [enriched] = await enrichProductsWithReviewRatings([mapped])
          return enriched
        }
      }
    } catch {
      /* fall through to cached catalog */
    }

    // Rare fallback for odd slug shapes: scan in-memory cache only if already warm.
    if (cachedCatalog) {
      const direct = cachedCatalog.find(
        (p) => p.slug === trimmed || matchesProductSlug(p.slug, trimmed) || p.id === trimmed,
      )
      if (direct) {
        const [enriched] = await enrichProductsWithReviewRatings([direct])
        return enriched
      }
    }

    // Last resort: bounded search page via shop filters (still not full catalog).
    const searchResult = await this.getShopProducts({
      search: trimmed.replace(/-/g, ' '),
      page: 1,
      pageSize: 24,
    })
    const found =
      searchResult.products.find(
        (p) => matchesProductSlug(p.slug, trimmed) || p.id === trimmed,
      ) ?? null
    if (!found) return null
    const [enriched] = await enrichProductsWithReviewRatings([found])
    return enriched
  },

  async getProductById(id: string): Promise<StorefrontProduct | null> {
    const row = await fetchPublishedProductById(id)
    if (!row) return null
    const [enriched] = await enrichProductsWithReviewRatings([
      await mapCatalogToStorefront(row),
    ])
    return enriched
  },

  async getNewArrivals(
    limit = 12,
    selectedIds?: string[],
  ): Promise<StorefrontProduct[]> {
    let productIds = (selectedIds ?? []).map((id) => id.trim()).filter(Boolean)
    let enabled = true

    if (productIds.length === 0) {
      try {
        const { homepageService } = await import(
          '@/features/website-settings/services/homepage.service'
        )
        const settings = await homepageService.fetchPublic()
        enabled = settings.newArrivalsEnabled
        productIds = settings.newArrivalsProductIds.map((id) => id.trim()).filter(Boolean)
      } catch {
        /* fall through to auto when settings unavailable */
      }
    }

    if (!enabled) return []

    if (productIds.length > 0) {
      const rows = await fetchPublishedProductsByIds(productIds.slice(0, limit))
      return enrichProductsWithReviewRatings(
        (await mapCatalogRowsToStorefront(rows)).filter(isShopVisible),
      )
    }

    return listFastShopProducts('newest', limit)
  },

  async getTrending(
    limit = 12,
    selectedIds?: string[],
  ): Promise<StorefrontProduct[]> {
    let productIds = (selectedIds ?? []).map((id) => id.trim()).filter(Boolean)
    let enabled = true

    if (productIds.length === 0) {
      try {
        const { homepageService } = await import(
          '@/features/website-settings/services/homepage.service'
        )
        const settings = await homepageService.fetchPublic()
        enabled = settings.trendingEnabled
        productIds = settings.trendingProductIds.map((id) => id.trim()).filter(Boolean)

        // Auto: products already marked HOT in badge assignments.
        if (productIds.length === 0) {
          const hotIds = Object.entries(settings.productBadgeAssignments)
            .filter(([, badges]) => badges.includes('hot'))
            .map(([id]) => id)
          productIds = hotIds
        }
      } catch {
        /* fall through to auto when settings unavailable */
      }
    }

    if (!enabled) return []

    if (productIds.length > 0) {
      const rows = await fetchPublishedProductsByIds(productIds.slice(0, limit))
      return enrichProductsWithReviewRatings(
        (await mapCatalogRowsToStorefront(rows)).filter(isShopVisible),
      )
    }

    return listFastShopProducts('popular', limit)
  },

  async getFeatured(
    limit = 4,
    selectedIds?: string[],
  ): Promise<StorefrontProduct[]> {
    let productIds = (selectedIds ?? []).map((id) => id.trim()).filter(Boolean)
    let enabled = true

    if (productIds.length === 0) {
      try {
        const { homepageService } = await import(
          '@/features/website-settings/services/homepage.service'
        )
        const settings = await homepageService.fetchPublic()
        enabled = settings.featuredEnabled
        productIds = settings.featuredProductIds.map((id) => id.trim()).filter(Boolean)
      } catch {
        /* fall through to auto when settings unavailable */
      }
    }

    if (!enabled) return []

    if (productIds.length > 0) {
      const rows = await fetchPublishedProductsByIds(productIds.slice(0, limit))
      return enrichProductsWithReviewRatings(
        (await mapCatalogRowsToStorefront(rows)).filter(isShopVisible),
      )
    }

    return listFastShopProducts('newest', limit)
  },

  async getProductsByIds(
    selectedIds: string[],
    limit = 16,
  ): Promise<StorefrontProduct[]> {
    const productIds = selectedIds.map((id) => id.trim()).filter(Boolean)
    if (productIds.length === 0) return []
    const rows = await fetchPublishedProductsByIds(productIds.slice(0, limit))
    const mapped = await enrichProductsWithReviewRatings(
      (await mapCatalogRowsToStorefront(rows)).filter(isShopVisible),
    )
    const byId = new Map(mapped.map((p) => [p.id, p] as const))
    return productIds
      .map((id) => byId.get(id))
      .filter((p): p is StorefrontProduct => Boolean(p))
      .slice(0, limit)
  },

  async getBestSellers(
    limit = 16,
    selectedIds?: string[],
  ): Promise<StorefrontProduct[]> {
    let productIds = (selectedIds ?? []).map((id) => id.trim()).filter(Boolean)
    let enabled = true

    if (productIds.length === 0) {
      try {
        const { homepageService } = await import(
          '@/features/website-settings/services/homepage.service'
        )
        const settings = await homepageService.fetchPublic()
        enabled = settings.bestSellingEnabled
        productIds = settings.bestSellingProductIds.map((id) => id.trim()).filter(Boolean)
      } catch {
        /* fall through to auto when settings unavailable */
      }
    }

    if (!enabled) return []

    // POS-selected products: fetch by ID in saved order. Never shuffle these.
    if (productIds.length > 0) {
      const rows = await fetchPublishedProductsByIds(productIds.slice(0, limit))
      return enrichProductsWithReviewRatings(
        (await mapCatalogRowsToStorefront(rows))
          .filter(isShopVisible)
          .filter((p) => !BEST_SELLER_EXCLUDED_NAMES.has(p.name.trim().toLowerCase())),
      )
    }

    const products = await listFastShopProducts('popular', limit)
    return products.filter(
      (p) => !BEST_SELLER_EXCLUDED_NAMES.has(p.name.trim().toLowerCase()),
    )
  },

  async getLimited(limit = 6): Promise<StorefrontProduct[]> {
    return listFastShopProducts('newest', limit)
  },

  async getRecentlyAdded(limit = 12): Promise<StorefrontProduct[]> {
    return listFastShopProducts('newest', limit)
  },

  async getRandomProducts(limit = 12): Promise<StorefrontProduct[]> {
    return listFastShopProducts('newest', limit)
  },

  async getByStyle(style: StyleTag, limit = 12): Promise<StorefrontProduct[]> {
    const products = await listFastShopProducts('newest', Math.max(limit * 3, 24))
    const matched = products.filter((p) => p.style === style).slice(0, limit)
    return matched.length > 0 ? matched : products.slice(0, limit)
  },

  async getRelated(product: StorefrontProduct, limit = 4): Promise<StorefrontProduct[]> {
    if (product.category && product.category !== 'new-arrival') {
      // Prefer same-category via shop filters without full catalog.
      const { products } = await this.getShopProducts({
        category: product.category,
        pageSize: limit + 4,
        page: 1,
      })
      const related = products.filter((p) => p.id !== product.id).slice(0, limit)
      if (related.length > 0) return related
    }
    const products = await listFastShopProducts('newest', limit + 4)
    return products.filter((p) => p.id !== product.id).slice(0, limit)
  },

  async getRecentlyViewedProducts(
    ids: string[],
    excludeId: string,
    limit = 4,
  ): Promise<StorefrontProduct[]> {
    const wanted = ids.filter((id) => id && id !== excludeId).slice(0, limit)
    return this.getProductsByIds(wanted, limit)
  },

  async search(query: string, limit = 24): Promise<StorefrontProduct[]> {
    const { products } = await this.getShopProducts({ search: query, pageSize: limit })
    return products
  },

  async trackOrder(query: string): Promise<OrderTrackingInfo | null> {
    await delay(150)
    const q = query.trim()
    if (!q) return null

    const rows = await trackOnlineSale(q)
    if (!rows.length) return null

    const matched = rows.map((sale) => {
      const customer = sale.customers as { name?: string; phone?: string } | null
      return {
        id: sale.id,
        order_id: sale.invoice_no,
        customer_name: customer?.name ?? '',
        customer_phone: customer?.phone ?? '',
        product_name: 'Online order',
        sku: '',
        quantity: 1,
        unit_price: Number(sale.grand_total),
        cod_amount: Number(sale.due_total ?? sale.grand_total),
        status: (sale.status === 'completed' ? 'Confirmed' : 'New') as OrderStatus,
        store_id: '',
        delivery_address: '',
        delivery_area: '',
        created_at: sale.completed_at ?? new Date().toISOString(),
        updated_at: sale.completed_at ?? new Date().toISOString(),
        deleted_at: null as string | null,
      }
    })

    const primary = matched[0]
    const currentIdx = STATUS_TIMELINE.indexOf(primary.status)
    const timeline = STATUS_TIMELINE.map((status, idx) => ({
      status,
      date: idx <= currentIdx ? primary.updated_at : '',
      done: idx <= currentIdx,
    }))

    return { orders: matched as unknown as OrderTrackingInfo['orders'], timeline }
  },
}
