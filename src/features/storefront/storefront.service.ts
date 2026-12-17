import type { StyleTag } from '@/lib/fashion-catalog'
import {
  fetchPublishedCatalog,
  fetchHqSaleablePublishedCatalog,
  fetchPublishedCatalogSlice,
  fetchPublishedProductById,
  fetchPublishedProductBySlugHint,
  fetchPublishedProductsByIds,
  fetchStorefrontCatalogPage,
  invalidateStorefrontOrgCache,
  peekStorefrontCoverMedia,
  primeCatalogPage,
  primeProductRows,
  resolveStorefrontCoverMedia,
  type CatalogProductRow,
  type StorefrontCatalogPageItem,
  type StorefrontCoverMedia,
} from './repositories/storefront-catalog.repository'
import { trackOnlineSale } from './repositories/storefront-orders.repository'
import { fetchProductRatingSummaries } from '@/features/product-reviews/repositories/product-reviews.repository'
import {
  catalogRowImagePaths,
  mapCatalogRowWithoutImages,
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
import {
  isBestSellingEligible,
  isListingEligible,
} from './utils/storefront-eligibility'
import {
  getCachedHomepageAutoRank,
  invalidateHomepageAutoRankCache,
  mergeManualThenAuto,
  orderProductsByIds,
  setCachedHomepageAutoRank,
  type HomepageAutoRankSort,
} from './lib/homepage-smart-selection'
import { createInflightRegistry } from '@/lib/async/share-inflight'
import { createMicroBatcher } from '@/lib/async/micro-batch'
import {
  autoFetchLimit as sectionAutoFetchLimit,
  type HomeSectionName,
} from '../../../shared/storefront-feed'
import { readFeedSection } from './lib/home-feed'

const delay = (ms = 80) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Warm-up, homepage bootstrap and HomePage queries ask for the same sections at the
 * same time. These registries make concurrent identical calls share one pipeline
 * (catalog RPC + images + ratings). Nothing is cached after settle — see share-inflight.
 */
const shareAutoRank = createInflightRegistry<StorefrontProduct[]>()
const shareSection = createInflightRegistry<StorefrontProduct[]>()

function sectionKey(name: string, limit: number, selectedIds?: string[]): string {
  return `${name}|${limit}|${selectedIds === undefined ? '*' : JSON.stringify(selectedIds)}`
}

export { invalidateHomepageAutoRankCache }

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

/** Normal public listings — Active + public + HQ saleable stock. */
function isShopVisible(product: StorefrontProduct): boolean {
  return isListingEligible(product)
}

function mapSortToCatalogRpc(
  sort?: StorefrontFilters['sort'] | HomepageAutoRankSort,
): string {
  switch (sort) {
    case 'price-asc':
      return 'price_asc'
    case 'price-desc':
      return 'price_desc'
    case 'popular':
      return 'bestselling'
    case 'newest':
      return 'newest'
    case 'new_arrivals':
      return 'new_arrivals'
    case 'homepage_bestselling':
      return 'homepage_bestselling'
    case 'trending':
      return 'trending'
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
  media: { card: string | null; srcSet: string | null; premium: string | null },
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
    lifecycleStatus: 'active',
    isPublicVisible: true,
    publishedAt: item.publishedAt ?? undefined,
    created_at: item.publishedAt ?? new Date().toISOString(),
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
    ...storefrontCoverMediaFields(media),
    alt: item.name,
    isNew: (() => {
      if (!item.publishedAt) return false
      const publishedMs = new Date(item.publishedAt).getTime()
      if (Number.isNaN(publishedMs)) return false
      return Date.now() - publishedMs <= 30 * 86_400_000
    })(),
    isTrending: false,
    isFeatured: false,
    isBestSeller: Number(item.unitsSold ?? 0) > 0,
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

const EMPTY_COVER_MEDIA: StorefrontCoverMedia = { card: null, srcSet: null, premium: null }

/** The image fields of a storefront product for a resolved cover (placeholder when missing). */
export function storefrontCoverMediaFields(media: StorefrontCoverMedia) {
  const imageUrl = media.card
  const premiumUrl = media.premium ?? imageUrl
  return {
    image: imageUrl ?? PRODUCT_PLACEHOLDER,
    imageSrcSet: media.srcSet,
    imagePremium: premiumUrl ?? PRODUCT_PLACEHOLDER,
    hoverImage: imageUrl ?? PRODUCT_PLACEHOLDER,
    gallery: imageUrl ? [imageUrl] : [PRODUCT_PLACEHOLDER],
    galleryPremium: premiumUrl ? [premiumUrl] : imageUrl ? [imageUrl] : [PRODUCT_PLACEHOLDER],
  }
}

/** Sign (or reuse) the cover for a product that was returned with pendingImagePath. */
export async function resolvePendingProductImage(
  product: StorefrontProduct,
): Promise<StorefrontProduct> {
  if (!product.pendingImagePath) return product
  const full = pendingFullMappings.get(product.id)
  if (full) {
    const mapped = await full
    if (mapped) {
      // Exactly what the curated path would have returned without the time budget.
      return { ...mapped, rating: product.rating, reviewCount: product.reviewCount }
    }
  }
  let media = EMPTY_COVER_MEDIA
  try {
    media = await resolveStorefrontCoverMedia(product.pendingImagePath)
  } catch {
    /* keep placeholder — one failed image never affects other products */
  }
  const { pendingImagePath: _done, ...rest } = product
  return { ...rest, ...storefrontCoverMediaFields(media) }
}

/**
 * Never waits for signing: cached URLs are used at once, everything else renders with its
 * placeholder and pendingImagePath, and the pending-image hydrator fills it in.
 */
function mapCatalogPageItemsToStorefront(
  items: StorefrontCatalogPageItem[],
): StorefrontProduct[] {
  return items.map((item) => {
    const path = item.thumbnailPath?.trim() || ''
    if (!path) return mapCatalogPageItemToStorefront(item, EMPTY_COVER_MEDIA)
    const media = peekStorefrontCoverMedia(path)
    if (media) return mapCatalogPageItemToStorefront(item, media)
    return { ...mapCatalogPageItemToStorefront(item, EMPTY_COVER_MEDIA), pendingImagePath: path }
  })
}

/** Rating lookups from all sections in the same tick go out as one RPC. */
const loadRatingSummaries = createMicroBatcher<{ average: number; count: number }>(
  async (ids) => new Map(Object.entries(await fetchProductRatingSummaries(ids))),
  { maxBatchSize: 200 },
)

type RatingSummaryMap = Map<string, { average: number; count: number }>

function applyReviewRatings(
  products: StorefrontProduct[],
  map: RatingSummaryMap | null,
): StorefrontProduct[] {
  if (!map) return products
  return products.map((p) => {
    const sum = map.get(p.id)
    if (!sum) return p
    const { pendingRating: _done, ...rest } = p
    return { ...rest, rating: sum.average, reviewCount: sum.count }
  })
}

/**
 * Ratings only need product ids. Starting them together with image signing (instead of
 * after it) removes one network round trip before a product list can render.
 * Soft-fails to null — products then keep their unrated values, as before.
 */
function startReviewRatings(ids: string[]): Promise<RatingSummaryMap | null> {
  if (ids.length === 0) return Promise.resolve(null)
  return loadRatingSummaries(ids).catch(() => null)
}

async function enrichProductsWithReviewRatings(
  products: StorefrontProduct[],
): Promise<StorefrontProduct[]> {
  if (products.length === 0) return products
  return applyReviewRatings(products, await startReviewRatings(products.map((p) => p.id)))
}

const RATING_TTL_MS = 60_000
const ratingCache = new Map<string, { average: number; count: number; at: number }>()

/** Cached ratings are applied at once; the rest are marked and filled in afterwards. */
function withDeferredRatings(products: StorefrontProduct[]): StorefrontProduct[] {
  const now = Date.now()
  return products.map((p) => {
    const hit = ratingCache.get(p.id)
    if (hit && now - hit.at < RATING_TTL_MS) {
      return { ...p, rating: hit.average, reviewCount: hit.count }
    }
    return { ...p, pendingRating: true }
  })
}

/** Rating for a card returned with pendingRating. Soft-fails to the unrated values. */
export async function resolvePendingRating(
  productId: string,
): Promise<{ rating: number; reviewCount: number } | null> {
  const map = await startReviewRatings([productId])
  if (!map) return null
  const sum = map.get(productId) ?? { average: 0, count: 0 }
  ratingCache.set(productId, { ...sum, at: Date.now() })
  return { rating: sum.average, reviewCount: sum.count }
}

/** Catalog RPC items → cards. Neither images nor ratings delay the result. */
function mapCatalogPageItemsWithRatings(
  items: StorefrontCatalogPageItem[],
  keep: (product: StorefrontProduct) => boolean = () => true,
): StorefrontProduct[] {
  return withDeferredRatings(mapCatalogPageItemsToStorefront(items).filter(keep))
}

async function listFastShopProducts(
  sort: StorefrontFilters['sort'],
  limit: number,
): Promise<StorefrontProduct[]> {
  try {
    const page = await listShopProductsViaRpcPage({ sort, pageSize: limit }, 1, limit)
    // Trust successful RPC including empty — avoid slow PostgREST waterfall.
    return enrichProductsWithReviewRatings(page.products.slice(0, limit))
  } catch {
    /* genuine RPC failure → one bounded slice */
  }
  try {
    const slice = await listShopProductsViaSlice({ sort: 'newest', pageSize: limit }, 1, limit)
    return enrichProductsWithReviewRatings(slice.products.slice(0, limit))
  } catch {
    return []
  }
}

async function listHomepageAutoRankedProducts(
  sort: HomepageAutoRankSort,
  limit: number,
): Promise<StorefrontProduct[]> {
  const cached = getCachedHomepageAutoRank(sort, limit)
  if (cached) return cached

  return shareAutoRank(`${sort}|${limit}`, () => loadHomepageAutoRankedProducts(sort, limit))
}

async function loadHomepageAutoRankedProducts(
  sort: HomepageAutoRankSort,
  limit: number,
): Promise<StorefrontProduct[]> {
  try {
    const rpc = await fetchStorefrontCatalogPage({
      sort: mapSortToCatalogRpc(sort),
      page: 1,
      pageSize: Math.min(Math.max(limit, 1), 48),
    })
    const products = mapCatalogPageItemsWithRatings(rpc.items, isListingEligible)
    const sliced = products.slice(0, limit)
    setCachedHomepageAutoRank(sort, limit, sliced)
    return sliced
  } catch {
    /* fall through */
  }

  // Soft fallback: never invent rankings — newest HQ listing only for new_arrivals.
  if (sort === 'new_arrivals') {
    try {
      const fallback = await listFastShopProducts('newest', limit)
      return fallback.filter(isListingEligible).slice(0, limit)
    } catch {
      return []
    }
  }
  return []
}

async function hydrateCuratedSectionProducts(
  productIds: string[],
  limit: number,
  eligible: (product: StorefrontProduct) => boolean = isListingEligible,
): Promise<StorefrontProduct[]> {
  if (productIds.length === 0 || limit <= 0) return []
  // Fetch all saved pins (capped) so early HQ-OOS IDs do not skip later eligible pins.
  const rows = await fetchPublishedProductsByIds(productIds.slice(0, 48))
  const mapped = (await mapCatalogRowsWithoutWaiting(rows)).filter(eligible)
  const curated = withDeferredRatings(mapped)
  return orderProductsByIds(curated, productIds).slice(0, limit)
}

/**
 * Full mappings still signing after the time budget, by product id. The pending-image
 * hydrator swaps each placeholder card for its finished mapping (see
 * resolvePendingProductImage). Entries expire shortly after they settle.
 */
const pendingFullMappings = new Map<string, Promise<StorefrontProduct | null>>()
const PENDING_FULL_MAPPING_TTL_MS = 60_000

/**
 * Curated (manually pinned) rows sign every gallery + variant image before they map.
 * Same rule as catalog RPC items: never wait for signing over the network; render the
 * cards (name, price, stock, discount) with placeholders and fill images in.
 * With every URL already cached the result is identical to mapCatalogRowsToStorefront.
 */
async function mapCatalogRowsWithoutWaiting(
  rows: CatalogProductRow[],
): Promise<StorefrontProduct[]> {
  if (rows.length === 0) return []
  const full = mapCatalogRowsToStorefront(rows)
  let budget: ReturnType<typeof setTimeout> | undefined
  const inTime = await Promise.race([
    full.catch(() => null),
    new Promise<null>((resolve) => {
      // Zero: cached URLs settle in microtasks, anything needing the network does not.
      budget = setTimeout(() => resolve(null), 0)
    }),
  ])
  clearTimeout(budget)
  if (inTime) return inTime

  const byId = full
    .then((list) => new Map(list.map((product) => [product.id, product] as const)))
    .catch(() => new Map<string, StorefrontProduct>())
  return rows.map((row) => {
    const product = mapCatalogRowWithoutImages(row)
    const firstPath = catalogRowImagePaths(row)[0]
    if (!firstPath) return product // no image at all — placeholder is final
    const settled = byId.then((map) => map.get(row.id) ?? null)
    pendingFullMappings.set(row.id, settled)
    void settled.finally(() => {
      setTimeout(() => {
        if (pendingFullMappings.get(row.id) === settled) pendingFullMappings.delete(row.id)
      }, PENDING_FULL_MAPPING_TTL_MS)
    })
    return { ...product, pendingImagePath: firstPath }
  })
}

async function resolveUnifiedHomepageSection(opts: {
  selectedIds: string[]
  limit: number
  autoSort: HomepageAutoRankSort
  /**
   * Manual + auto both default to ListingEligible (HQ saleable).
   * OOS manual pins stay saved in CMS but are omitted from the website response.
   */
  manualEligible?: (product: StorefrontProduct) => boolean
  excludeNames?: Set<string>
  /** Called with the manual pins (a prefix of the final list) while auto-rank still runs. */
  onPartial?: (products: StorefrontProduct[]) => void
}): Promise<StorefrontProduct[]> {
  const {
    selectedIds,
    limit,
    autoSort,
    excludeNames,
    manualEligible = isListingEligible,
    onPartial,
  } = opts
  const ids = selectedIds.map((id) => id.trim()).filter(Boolean)
  const autoFetchLimit = sectionAutoFetchLimit(limit, ids.length)

  // Manual hydrate + auto rank are independent — run concurrently on cold load.
  // If manual already fills `limit`, auto work is discarded (merge still correct).
  const manualPromise: Promise<StorefrontProduct[]> =
    ids.length === 0
      ? Promise.resolve([])
      : hydrateCuratedSectionProducts(ids, limit, manualEligible).catch(() => [])

  const autoPromise = listHomepageAutoRankedProducts(autoSort, autoFetchLimit).catch(
    () => [] as StorefrontProduct[],
  )

  const notExcluded = (p: StorefrontProduct) =>
    !excludeNames?.size || !excludeNames.has(p.name.trim().toLowerCase())

  const manual = (await manualPromise).filter(notExcluded)
  // Pins already fill the section: auto-rank cannot change the result, so don't wait for it.
  if (manual.length >= limit) return manual.slice(0, limit)

  // mergeManualThenAuto keeps the pins first, in order, so they are an exact prefix of
  // the final list — they can be shown now and the auto fill appended when it arrives.
  if (manual.length > 0) onPartial?.(manual)

  const automatic = (await autoPromise).filter(notExcluded)
  return mergeManualThenAuto(manual, automatic, limit)
}

export type HomepageSectionOptions = {
  /**
   * Receives the section's manual pins as soon as they are ready, while the auto-ranked
   * fill is still loading. Only the caller that starts the section receives it (identical
   * concurrent calls share one run).
   */
  onPartial?: (products: StorefrontProduct[]) => void
}

/** Move a home-feed section (if one was requested and is still fresh) into the caches. */
async function primeHomeSection(name: HomeSectionName): Promise<void> {
  const part = await readFeedSection(name)
  if (!part) return
  try {
    const { rpc } = part.data
    if (rpc) primeCatalogPage(rpc.args, rpc.data, part.asOf)
    await primeProductRows(part.data, part.asOf)
  } catch {
    /* the section loads directly instead */
  }
}

/**
 * Warm org/fulfillment + auto-rank caches without waiting on homepage settings.
 * The catalog RPC resolves org + HQ branch server-side (by slug) and returns final
 * website prices, so the auto-rank requests start immediately instead of queueing
 * behind the org → fulfillment round trips.
 */
export async function warmHomepageCriticalPath(): Promise<void> {
  const fulfillment = (async () => {
    const { resolveStorefrontOrgId, resolveStorefrontFulfillmentContext } =
      await import('./repositories/storefront-catalog.repository')
    const orgId = await resolveStorefrontOrgId()
    await resolveStorefrontFulfillmentContext(orgId)
  })()

  await Promise.allSettled([
    fulfillment, // soft-fail — section loaders still resolve independently
    listHomepageAutoRankedProducts('new_arrivals', 20),
    listHomepageAutoRankedProducts('homepage_bestselling', 20),
    listHomepageAutoRankedProducts('trending', 24),
  ])
}

async function listShopProductsViaRpcPage(
  filters: StorefrontFilters | undefined,
  page: number,
  pageSize: number,
): Promise<StorefrontListResult> {
  const rpc = await fetchStorefrontCatalogPage({
    search: filters?.search ?? null,
    categoryId: filters?.categoryId?.trim() || null,
    minPrice: filters?.minPrice ?? null,
    maxPrice: filters?.maxPrice ?? null,
    sort: mapSortToCatalogRpc(filters?.sort),
    page,
    pageSize,
  })
  // Successful RPC (including empty) is authoritative — map/enrich soft-fail only.
  let products: StorefrontProduct[] = []
  try {
    products = mapCatalogPageItemsWithRatings(rpc.items)
  } catch {
    products = []
  }
  const total = rpc.total_count
  return {
    products,
    total,
    page: rpc.page,
    pageSize: rpc.page_size,
    hasMore: (page - 1) * pageSize + pageSize < total,
  }
}

/**
 * Bounded multi-page RPC scan + client filters.
 * Replaces cold-path full `loadCatalog()` for onSale / brand / style / slug refine
 * so first-time visitors never wait on a multi-thousand-row dump.
 */
const BOUNDED_SCAN_PAGE_SIZE = 48
const BOUNDED_SCAN_MAX_PAGES = 6

async function listShopProductsViaBoundedScan(
  filters: StorefrontFilters | undefined,
  page: number,
  pageSize: number,
): Promise<StorefrontListResult> {
  const start = (page - 1) * pageSize

  if (cachedCatalog && Date.now() - cachedCatalogAt < CATALOG_TTL_MS) {
    const filtered = applyStorefrontFilters(cachedCatalog.filter(isShopVisible), filters)
    return {
      products: await enrichProductsWithReviewRatings(filtered.slice(start, start + pageSize)),
      total: filtered.length,
      page,
      pageSize,
      hasMore: start + pageSize < filtered.length,
    }
  }

  const collected: StorefrontProduct[] = []
  let exhausted = false

  for (let p = 1; p <= BOUNDED_SCAN_MAX_PAGES; p++) {
    try {
      const rpc = await fetchStorefrontCatalogPage({
        search: filters?.search ?? null,
        categoryId: filters?.categoryId?.trim() || null,
        minPrice: filters?.minPrice ?? null,
        maxPrice: filters?.maxPrice ?? null,
        sort: mapSortToCatalogRpc(filters?.sort),
        page: p,
        pageSize: BOUNDED_SCAN_PAGE_SIZE,
      })
      const mapped = mapCatalogPageItemsToStorefront(rpc.items)
      collected.push(...mapped.filter(isShopVisible))
      const reachedEnd =
        rpc.items.length < BOUNDED_SCAN_PAGE_SIZE ||
        p * BOUNDED_SCAN_PAGE_SIZE >= rpc.total_count
      if (reachedEnd) {
        exhausted = true
        break
      }
    } catch {
      break
    }
  }

  if (collected.length === 0) {
    try {
      return await listShopProductsViaSlice(filters, page, pageSize)
    } catch {
      return { products: [], total: 0, page, pageSize, hasMore: false }
    }
  }

  let filtered = applyStorefrontFilters(collected, filters)

  // Deep pagination beyond the bounded window only — never on first cold page.
  if (!exhausted && start + pageSize > filtered.length) {
    try {
      const all = (await loadCatalog()).filter(isShopVisible)
      filtered = applyStorefrontFilters(all, filters)
      exhausted = true
    } catch {
      /* keep bounded results */
    }
  }

  // When the scan was truncated, totals are a lower bound — never invent counts.
  const total = exhausted
    ? filtered.length
    : Math.max(filtered.length, start + filtered.slice(start, start + pageSize).length)
  return {
    products: await enrichProductsWithReviewRatings(filtered.slice(start, start + pageSize)),
    total,
    page,
    pageSize,
    hasMore: start + pageSize < filtered.length || (!exhausted && filtered.length > 0),
  }
}

/**
 * Fast fallback: PostgREST publication pages → listing-eligibility filter.
 * Walks multiple windows so HQ-stock filtering cannot leave the shop on a
 * single arbitrary product when several sellable rows exist further down.
 */
async function listShopProductsViaSlice(
  filters: StorefrontFilters | undefined,
  page: number,
  pageSize: number,
): Promise<StorefrontListResult> {
  const start = (page - 1) * pageSize

  // Prefer HQ-stock → published (finds every sellable SKU). Never scan 277
  // published-OOS rows then hope HQ items appear in the first windows.
  try {
    const hqRows = await fetchHqSaleablePublishedCatalog({
      categoryId: filters?.categoryId ?? null,
      search: filters?.search ?? null,
    })
    const mapped = (await mapCatalogRowsToStorefront(hqRows)).filter(isShopVisible)
    const filtered = applyStorefrontFilters(mapped, {
      ...filters,
      categoryId: null,
      search: undefined,
      category: 'all',
      categorySlugs: filters?.categorySlugs,
    })
    const pageProducts = await enrichProductsWithReviewRatings(
      filtered.slice(start, start + pageSize),
    )
    return {
      products: pageProducts,
      total: filtered.length,
      page,
      pageSize,
      hasMore: start + pageSize < filtered.length,
    }
  } catch {
    /* fall through to published-window scan */
  }

  const need = start + pageSize
  const scanPageSize = Math.min(48, Math.max(pageSize, 24))
  const maxScanPages = 8
  const collected: StorefrontProduct[] = []
  let exhausted = false

  for (let scanPage = 1; scanPage <= maxScanPages; scanPage++) {
    const slice = await fetchPublishedCatalogSlice({
      page: scanPage,
      pageSize: scanPageSize,
      categoryId: filters?.categoryId ?? null,
      search: filters?.search ?? null,
    })
    const mapped = (await mapCatalogRowsToStorefront(slice.rows)).filter(isShopVisible)
    const filtered = applyStorefrontFilters(mapped, {
      ...filters,
      categoryId: null,
      search: undefined,
      category: 'all',
      categorySlugs: filters?.categorySlugs,
    })
    collected.push(...filtered)
    if (slice.rows.length < scanPageSize || scanPage * scanPageSize >= slice.total) {
      exhausted = true
      break
    }
    if (collected.length >= need) break
  }

  const seen = new Set<string>()
  const unique = collected.filter((product) => {
    if (seen.has(product.id)) return false
    seen.add(product.id)
    return true
  })

  const pageProducts = await enrichProductsWithReviewRatings(
    unique.slice(start, start + pageSize),
  )
  // Never surface publicationTotal (e.g. 277) as shop total after HQ-stock filter.
  const total = unique.length
  return {
    products: pageProducts,
    total,
    page,
    pageSize,
    hasMore: start + pageSize < unique.length || (!exhausted && unique.length >= need),
  }
}

function needsFullCatalogScan(filters?: StorefrontFilters): boolean {
  // Prefer RPC/slice for price + popular sorts (RPC supports sort). Full scan
  // only for filters the RPC cannot express by ID.
  if (filters?.categorySlugs?.length && !filters?.categoryId?.trim()) return true
  // Slug-only category (unresolved id) must never hit the unfiltered slice path.
  if (filters?.category && filters.category !== 'all' && !filters?.categoryId?.trim()) {
    return true
  }
  if (filters?.onSale) return true
  if (filters?.style && filters.style !== 'all') return true
  if (filters?.brand?.trim()) return true
  return false
}

function hasCategoryFilterIntent(filters?: StorefrontFilters): boolean {
  return (
    Boolean(filters?.category && filters.category !== 'all') ||
    Boolean(filters?.categorySlugs?.length) ||
    Boolean(filters?.categoryId?.trim())
  )
}

/**
 * True when the caller asked for a category but did not bind categoryId or
 * categorySlugs. Serving the unfiltered catalog in that state is a product bug.
 */
function hasUnboundCategoryFilter(filters?: StorefrontFilters): boolean {
  if (!hasCategoryFilterIntent(filters)) return false
  return !filters?.categoryId?.trim() && !filters?.categorySlugs?.length
}

const STATUS_TIMELINE: OrderStatus[] = ['New', 'Confirmed', 'Packed', 'Courier Booked', 'Shipped', 'Delivered']

// Products manually excluded from the storefront "Best Sellers" section.
const BEST_SELLER_EXCLUDED_NAMES = new Set(['breeze boys twin set', 'heritage wool wrap'])

let cachedCatalog: StorefrontProduct[] | null = null
let cachedCatalogAt = 0
const CATALOG_TTL_MS = 30_000

async function loadCatalog(): Promise<StorefrontProduct[]> {
  if (cachedCatalog && Date.now() - cachedCatalogAt < CATALOG_TTL_MS) return cachedCatalog
  const rows = await fetchPublishedCatalog()
  cachedCatalog = await mapCatalogRowsToStorefront(rows)
  cachedCatalogAt = Date.now()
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

    // Never dump the full shop catalog when a category was requested but not bound.
    // Empty category → empty state (not "all products").
    if (hasUnboundCategoryFilter(filters) && !needsFullCatalogScan(filters)) {
      return { products: [], total: 0, page, pageSize, hasMore: false }
    }

    // Client refine only when RPC cannot express the filter alone.
    // Important: categoryId + categorySlugs together must NOT force refine for
    // parent categories — callers should omit categorySlugs when categoryId is set.
    // Slug-only / onSale / brand / style → bounded scan (never full cold dump).
    const needsClientRefine =
      Boolean(filters?.categorySlugs?.length && !filters?.categoryId?.trim()) ||
      Boolean(filters?.onSale) ||
      Boolean(filters?.style && filters.style !== 'all') ||
      Boolean(filters?.brand?.trim())

    if (canUseStorefrontCatalogRpc(filters) && !needsClientRefine) {
      try {
        // Trust successful RPC including empty — do not trigger ~25s full catalog.
        // fetchStorefrontCatalogPage already retries once on statement_timeout.
        return await listShopProductsViaRpcPage(filters, page, pageSize)
      } catch {
        /* genuine RPC failure → bounded slice (listing totals, not publication 277) */
      }

      try {
        // Slice still applies categoryId; never use it without a bound category filter.
        if (filters?.categoryId?.trim() || !hasCategoryFilterIntent(filters)) {
          return await listShopProductsViaSlice(filters, page, pageSize)
        }
      } catch {
        /* fall through to bounded scan */
      }
    } else if (!needsFullCatalogScan(filters) && !filters?.categorySlugs?.length) {
      try {
        return await listShopProductsViaSlice(filters, page, pageSize)
      } catch {
        /* fall through */
      }
    }

    // Bounded RPC pages + client filters (warm in-memory catalog if already loaded).
    return listShopProductsViaBoundedScan(filters, page, pageSize)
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
    if (cachedCatalog && Date.now() - cachedCatalogAt < CATALOG_TTL_MS) {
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
    options?: HomepageSectionOptions,
  ): Promise<StorefrontProduct[]> {
    return shareSection(sectionKey('getNewArrivals', limit, selectedIds), async () => {
      await primeHomeSection('newArrivals')
      // Explicit selectedIds (even []) skips settings re-fetch — caller already resolved CMS.
      let productIds = (selectedIds ?? []).map((id) => id.trim()).filter(Boolean)
      let enabled = true

      if (selectedIds === undefined) {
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

      return resolveUnifiedHomepageSection({
        selectedIds: productIds,
        limit,
        autoSort: 'new_arrivals',
        onPartial: options?.onPartial,
      })
    })
  },

  async getTrending(
    limit = 12,
    selectedIds?: string[],
    options?: HomepageSectionOptions,
  ): Promise<StorefrontProduct[]> {
    return shareSection(sectionKey('getTrending', limit, selectedIds), async () => {
      await primeHomeSection('trending')
      let productIds = (selectedIds ?? []).map((id) => id.trim()).filter(Boolean)
      let enabled = true

      if (selectedIds === undefined) {
        try {
          const { homepageService } = await import(
            '@/features/website-settings/services/homepage.service'
          )
          const settings = await homepageService.fetchPublic()
          enabled = settings.trendingEnabled
          // Manual pins only — HOT badges are labels, not selection IDs.
          productIds = settings.trendingProductIds.map((id) => id.trim()).filter(Boolean)
        } catch {
          /* fall through to auto when settings unavailable */
        }
      }

      if (!enabled) return []

      return resolveUnifiedHomepageSection({
        selectedIds: productIds,
        limit,
        autoSort: 'trending',
        onPartial: options?.onPartial,
      })
    })
  },

  async getFeatured(
    limit = 4,
    selectedIds?: string[],
  ): Promise<StorefrontProduct[]> {
    return shareSection(sectionKey('getFeatured', limit, selectedIds), async () => {
      await primeHomeSection('featured')
      let productIds = (selectedIds ?? []).map((id) => id.trim()).filter(Boolean)
      let enabled = true

      if (selectedIds === undefined) {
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

      // Curated pins win when any is eligible; only then is the newest-fallback RPC needed.
      // (Previously the fallback catalog RPC ran on every load and was discarded.)
      if (productIds.length > 0) {
        const curated = await hydrateCuratedSectionProducts(
          productIds,
          limit,
          isListingEligible,
        ).catch(() => [] as StorefrontProduct[])
        if (curated.length > 0) return curated
      }

      return listFastShopProducts('newest', limit)
    })
  },

  async getProductsByIds(
    selectedIds: string[],
    limit = 16,
  ): Promise<StorefrontProduct[]> {
    const productIds = selectedIds.map((id) => id.trim()).filter(Boolean)
    if (productIds.length === 0) return []
    const rows = await fetchPublishedProductsByIds(productIds.slice(0, limit))
    const mapped = withDeferredRatings(
      (await mapCatalogRowsWithoutWaiting(rows)).filter(isListingEligible),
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
    options?: HomepageSectionOptions,
  ): Promise<StorefrontProduct[]> {
    return shareSection(sectionKey('getBestSellers', limit, selectedIds), async () => {
      await primeHomeSection('bestSellers')
      let productIds = (selectedIds ?? []).map((id) => id.trim()).filter(Boolean)
      let enabled = true

      if (selectedIds === undefined) {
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

      // Best Selling exception: manual pins stay visible without HQ stock
      // (Currently Unavailable). Auto fill remains HQ in-stock only.
      return resolveUnifiedHomepageSection({
        selectedIds: productIds,
        limit,
        autoSort: 'homepage_bestselling',
        manualEligible: isBestSellingEligible,
        excludeNames: BEST_SELLER_EXCLUDED_NAMES,
        onPartial: options?.onPartial,
      })
    })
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
