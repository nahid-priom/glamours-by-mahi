import type { StyleTag } from '@/lib/fashion-catalog'
import {
  fetchPublishedCatalog,
  fetchPublishedProductById,
  fetchPublishedProductsByIds,
  fetchStorefrontCatalogPage,
  invalidateStorefrontOrgCache,
  resolveCatalogImageUrls,
  type StorefrontCatalogPageItem,
} from './repositories/storefront-catalog.repository'
import { trackOnlineSale } from './repositories/storefront-orders.repository'
import { mapCatalogToStorefront } from './utils/map-catalog-product'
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
  // RPC supports search / price / sort / pagination. Style, collection, slug-tag,
  // and brand-name heuristics still need the legacy in-memory path until wired by ID.
  if (filters?.styleId?.trim()) return false
  if (filters?.collection) return false
  if (filters?.categorySlugs?.length) return false
  if (filters?.category && filters.category !== 'all') return false
  if (filters?.onSale) return false
  if (filters?.style && filters.style !== 'all') return false
  if (filters?.brand?.trim()) return false
  return true
}

async function mapCatalogPageItemToStorefront(
  item: StorefrontCatalogPageItem,
): Promise<StorefrontProduct> {
  const sku = item.sku
  const slug = item.slug?.trim() || createProductSlug(item.name, sku)
  const stock = Number(item.availableStock ?? 0)
  const displayPrice = Number(item.price ?? 0)
  const compareAt = item.compareAtPrice != null ? Number(item.compareAtPrice) : null
  const onSale = compareAt != null && compareAt > displayPrice

  const [imageUrl] = item.thumbnailPath
    ? await resolveCatalogImageUrls([item.thumbnailPath])
    : []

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

function pickRandomVisible(products: StorefrontProduct[], limit: number): StorefrontProduct[] {
  return shuffle(products.filter(isShopVisible)).slice(0, limit)
}

function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

const STATUS_TIMELINE: OrderStatus[] = ['New', 'Confirmed', 'Packed', 'Courier Booked', 'Shipped', 'Delivered']

// Products manually excluded from the storefront "Best Sellers" section.
const BEST_SELLER_EXCLUDED_NAMES = new Set(['breeze boys twin set', 'heritage wool wrap'])

let cachedCatalog: StorefrontProduct[] | null = null

async function loadCatalog(): Promise<StorefrontProduct[]> {
  if (cachedCatalog) return cachedCatalog
  const rows = await fetchPublishedCatalog()
  cachedCatalog = await Promise.all(rows.map(mapCatalogToStorefront))
  return cachedCatalog
}

export function invalidateStorefrontCache() {
  cachedCatalog = null
  invalidateStorefrontOrgCache()
}

export const storefrontService = {
  async getShopProducts(filters?: StorefrontFilters): Promise<StorefrontListResult> {
    await delay()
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
          categorySlugs: undefined,
          style: 'all',
        })
        return {
          products: filtered.slice(start, start + pageSize),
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

    // Curated homepage collections — same products as Best / New / Trending sections.
    if (filters?.collection) {
      let products: StorefrontProduct[] = []
      if (filters.collection === 'best-selling') {
        products = await this.getBestSellers(100)
      } else if (filters.collection === 'new-arrivals') {
        products = await this.getNewArrivals(100)
      } else if (filters.collection === 'trending') {
        products = await this.getTrending(100)
      }
      const filtered = applyStorefrontFilters(products, {
        ...filters,
        collection: null,
        category: 'all',
        categorySlugs: undefined,
      })
      return {
        products: filtered.slice(start, start + pageSize),
        total: filtered.length,
        page,
        pageSize,
        hasMore: start + pageSize < filtered.length,
      }
    }

    if (canUseStorefrontCatalogRpc(filters)) {
      try {
        const rpc = await fetchStorefrontCatalogPage({
          search: filters?.search ?? null,
          minPrice: filters?.minPrice ?? null,
          maxPrice: filters?.maxPrice ?? null,
          sort: mapSortToCatalogRpc(filters?.sort),
          page,
          pageSize,
        })
        const products = await Promise.all(rpc.items.map(mapCatalogPageItemToStorefront))
        const total = rpc.total_count
        return {
          products,
          total,
          page: rpc.page,
          pageSize: rpc.page_size,
          hasMore: start + pageSize < total,
        }
      } catch {
        /* fall through to legacy catalog loader */
      }
    }

    const all = (await loadCatalog()).filter(isShopVisible)
    const filtered = applyStorefrontFilters(all, filters)
    return {
      products: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
      hasMore: start + pageSize < filtered.length,
    }
  },

  async getProductBySlug(slug: string): Promise<StorefrontProduct | null> {
    await delay(40)
    const trimmed = slug?.trim()
    if (!trimmed) return null

    const all = await loadCatalog()
    const direct = all.find((p) => p.slug === trimmed || matchesProductSlug(p.slug, trimmed))
    if (direct) return direct

    return all.find((p) => p.id === trimmed) ?? null
  },

  async getProductById(id: string): Promise<StorefrontProduct | null> {
    await delay(40)
    const row = await fetchPublishedProductById(id)
    if (!row) return null
    return mapCatalogToStorefront(row)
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
      const products = await Promise.all(rows.map(mapCatalogToStorefront))
      return products.filter(isShopVisible)
    }

    // Auto New Arrivals = newest catalog products (not random).
    const all = (await loadCatalog()).filter(isShopVisible)
    return [...all]
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      )
      .slice(0, limit)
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
      const products = await Promise.all(rows.map(mapCatalogToStorefront))
      return products.filter(isShopVisible)
    }

    return pickRandomVisible(await loadCatalog(), limit)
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
      const products = await Promise.all(rows.map(mapCatalogToStorefront))
      return products.filter(isShopVisible)
    }

    return pickRandomVisible(await loadCatalog(), limit)
  },

  async getProductsByIds(
    selectedIds: string[],
    limit = 16,
  ): Promise<StorefrontProduct[]> {
    const productIds = selectedIds.map((id) => id.trim()).filter(Boolean)
    if (productIds.length === 0) return []
    const rows = await fetchPublishedProductsByIds(productIds.slice(0, limit))
    const byId = new Map(
      (
        await Promise.all(rows.map(async (row) => mapCatalogToStorefront(row)))
      )
        .filter(isShopVisible)
        .map((p) => [p.id, p] as const),
    )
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
      const products = await Promise.all(rows.map(mapCatalogToStorefront))
      return products.filter(isShopVisible)
    }

    const all = await loadCatalog()
    const eligible = all.filter(
      (p) => isShopVisible(p) && !BEST_SELLER_EXCLUDED_NAMES.has(p.name.trim().toLowerCase()),
    )
    return shuffle(eligible).slice(0, limit)
  },

  async getLimited(limit = 6): Promise<StorefrontProduct[]> {
    return pickRandomVisible(await loadCatalog(), limit)
  },

  async getRecentlyAdded(limit = 12): Promise<StorefrontProduct[]> {
    return pickRandomVisible(await loadCatalog(), limit)
  },

  async getRandomProducts(limit = 12): Promise<StorefrontProduct[]> {
    return pickRandomVisible(await loadCatalog(), limit)
  },

  async getByStyle(style: StyleTag, limit = 12): Promise<StorefrontProduct[]> {
    const all = (await loadCatalog()).filter(isShopVisible)
    return all.filter((p) => p.style === style).slice(0, limit)
  },

  async getRelated(product: StorefrontProduct, limit = 4): Promise<StorefrontProduct[]> {
    const all = (await loadCatalog()).filter(isShopVisible)
    return all.filter((p) => p.id !== product.id && p.category === product.category).slice(0, limit)
  },

  async getRecentlyViewedProducts(
    ids: string[],
    excludeId: string,
    limit = 4,
  ): Promise<StorefrontProduct[]> {
    const results: StorefrontProduct[] = []
    for (const id of ids) {
      if (id === excludeId) continue
      const product = await this.getProductById(id)
      if (product) results.push(product)
      if (results.length >= limit) break
    }
    return results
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
