import { storefrontSupabase, storefrontSupabase as supabase } from '@/lib/supabase/client'
import { STOREFRONT_ORG_SLUG } from '@/config/catalog'
import { createInflightRegistry } from '@/lib/async/share-inflight'
import {
  PRODUCT_IMAGE_BUCKET,
  PRODUCT_IMAGE_SIGNED_URL_TTL_SEC,
  resolveStorageUrl,
  type ProductImagePreset,
} from '@/features/products/repositories/catalog.repository'
import { PRODUCT_IMAGE_PRESET_WIDTH } from '@/lib/images/product-image-presets'
import { createMicroBatcher } from '@/lib/async/micro-batch'
import {
  catalogPageArgs,
  priceChangeTimes,
  PRODUCT_SELECT,
  STOREFRONT_ORG_EMBED,
  type HomeFeedSection,
} from '../../../../shared/storefront-feed'
import { loadSharedMediaUrls } from '../lib/home-feed'
import {
  buildWebsitePriceIndex,
  resolveWebsitePriceFromIndex,
  type BranchPriceRow,
  type WebsitePriceIndex,
} from '@/features/products/lib/resolve-branch-price'

export type CatalogVariantRow = {
  id: string
  sku: string
  barcode: string | null
  name: string | null
  selling_price: number
  /** List/regular price when on sale; otherwise same as selling_price. */
  compare_at_price?: number | null
  /** Always 0 on public catalog — cost never exposed to anon. */
  purchase_price: number
  is_active: boolean
  imagePath: string | null
  optionValues: Array<{ option: string; value: string }>
  stockQty: number
  inStock: boolean
}

export type CatalogProductRow = {
  id: string
  name: string
  description: string | null
  base_sku: string | null
  base_barcode: string | null
  selling_price: number
  /** Always 0 on public catalog — cost never exposed to anon. */
  purchase_price: number
  unit: string
  wholesale_price: number | null
  has_variants: boolean
  product_type: string
  is_active: boolean
  /** DB lifecycle: draft | active | inactive | archived (null treated as active). */
  status: string | null
  is_public_visible: boolean
  published_at: string | null
  created_at: string
  updated_at: string
  category: { id: string; name: string; code: string | null } | null
  brand: { id: string; name: string; code: string | null } | null
  subcategory: { id: string; name: string } | null
  coverPath: string | null
  /** Pre-generated AVIF derivative storage paths when published via AI Public 50. */
  coverDerivatives?: {
    thumb?: string
    card?: string
    detail?: string
  } | null
  galleryPaths: string[]
  /** Product-level images only (variant_id is null) */
  productImagePaths: string[]
  variants: CatalogVariantRow[]
  totalStock: number
  fulfillmentBranchId: string | null
  /** Product-level compare-at when any sellable variant is on sale. */
  compare_at_price?: number | null
}

let cachedOrgId: string | null = null
/** In-flight dedupe — concurrent cold-load callers share one org lookup. */
let orgIdInflight: Promise<string> | null = null

let cachedFulfillment: {
  orgId: string
  branchId: string | null
  locationIds: string[]
  websitePriceIndex: WebsitePriceIndex
  at: number
} | null = null
/** Price, discount and stock-bearing results are only reused this briefly. */
const VOLATILE_TTL_MS = 30_000

const priceTimes = new Set<number>()
const priceListeners = new Set<() => void>()
let priceTimer: ReturnType<typeof setTimeout> | null = null

function armPriceTimer() {
  if (priceTimer) clearTimeout(priceTimer)
  priceTimer = null
  if (priceTimes.size === 0) return
  const next = Math.min(...priceTimes)
  // setTimeout overflows past ~24.8 days.
  const wait = Math.min(Math.max(next - Date.now(), 0), 2_000_000_000)
  priceTimer = setTimeout(() => {
    const now = Date.now()
    const due = [...priceTimes].filter((at) => at <= now)
    for (const at of due) priceTimes.delete(at)
    if (due.length > 0) {
      cachedFulfillment = null
      productRowCache.clear()
      primedCatalogPages.clear()
      for (const listener of priceListeners) listener()
    }
    armPriceTimer()
  }, wait)
}

function watchPriceChanges(times: number[]) {
  if (typeof window === 'undefined' || times.length === 0) return
  for (const at of times) priceTimes.add(at)
  armPriceTimer()
}

/** Called the moment a known price or discount starts or ends. */
export function onPriceChange(listener: () => void): () => void {
  priceListeners.add(listener)
  return () => void priceListeners.delete(listener)
}

/** In-flight dedupe keyed by org — never share across tenants. */
let fulfillmentInflight: Promise<{
  branchId: string | null
  locationIds: string[]
  websitePriceIndex: WebsitePriceIndex
}> | null = null
let fulfillmentInflightOrgId: string | null = null

/**
 * PostgREST embed that scopes a public table to the storefront org by slug, in the same
 * request — no separate organizations lookup round trip first. Same rows as
 * `.eq('organization_id', await resolveStorefrontOrgId())`: it inner-joins the org row the
 * `storefront_organizations_select` RLS policy exposes (this slug, not deleted).
 * Use with filterByStorefrontOrg(). Needs a single FK from the table to organizations.
 */
export { STOREFRONT_ORG_EMBED }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function filterByStorefrontOrg<Q extends { eq: any; is: any }>(query: Q): Q {
  return query.eq('organizations.slug', STOREFRONT_ORG_SLUG).is('organizations.deleted_at', null)
}

export async function resolveStorefrontOrgId(): Promise<string> {
  if (cachedOrgId) return cachedOrgId
  if (orgIdInflight) return orgIdInflight

  orgIdInflight = (async () => {
    try {
      const { data, error } = await supabase
        .from('organizations')
        .select('id')
        .eq('slug', STOREFRONT_ORG_SLUG)
        .is('deleted_at', null)
        .maybeSingle()
      if (error) throw error
      if (!data?.id) {
        throw new Error(`Storefront organization "${STOREFRONT_ORG_SLUG}" not found`)
      }
      cachedOrgId = data.id
      return data.id
    } catch (err) {
      // Clear rejected promise so callers can retry; never permanently cache errors.
      orgIdInflight = null
      throw err
    } finally {
      // Success path: drop inflight so later callers use cachedOrgId.
      if (cachedOrgId) orgIdInflight = null
    }
  })()

  return orgIdInflight
}

function toFulfillment(data: unknown): {
  branchId: string | null
  locationIds: string[]
  websitePriceIndex: WebsitePriceIndex
} {
  const payload = (data ?? {}) as {
    branch_id?: string | null
    saleable_location_ids?: string[]
    prices?: Array<{
      product_id: string
      variant_id: string | null
      retail_price: number | null
      discount_price: number | null
      website_discount_enabled?: boolean | null
      website_discount_type?: 'fixed' | 'percent' | null
      website_discount_value?: number | null
      website_discount_starts_at?: string | null
      website_discount_ends_at?: string | null
      effective_from: string
      effective_to: string | null
    }>
  }

  const priceRows: BranchPriceRow[] = (payload.prices ?? []).map((p) => ({
    product_id: p.product_id,
    variant_id: p.variant_id,
    retail_price: p.retail_price,
    discount_price: p.discount_price,
    wholesale_price: null,
    effective_from: p.effective_from,
    effective_to: p.effective_to,
    website_discount_enabled: p.website_discount_enabled ?? false,
    website_discount_type: p.website_discount_type ?? null,
    website_discount_value: p.website_discount_value ?? null,
    website_discount_starts_at: p.website_discount_starts_at ?? null,
    website_discount_ends_at: p.website_discount_ends_at ?? null,
  }))

  watchPriceChanges(priceChangeTimes(priceRows))

  return {
    branchId: payload.branch_id ?? null,
    locationIds: payload.saleable_location_ids ?? [],
    websitePriceIndex: buildWebsitePriceIndex(priceRows),
  }
}

export async function resolveStorefrontFulfillmentContext(orgId?: string): Promise<{
  branchId: string | null
  locationIds: string[]
  websitePriceIndex: WebsitePriceIndex
}> {
  const resolvedOrgId = orgId ?? (await resolveStorefrontOrgId())
  if (
    cachedFulfillment?.orgId === resolvedOrgId &&
    Date.now() - cachedFulfillment.at < VOLATILE_TTL_MS
  ) {
    return {
      branchId: cachedFulfillment.branchId,
      locationIds: cachedFulfillment.locationIds,
      websitePriceIndex: cachedFulfillment.websitePriceIndex,
    }
  }
  if (fulfillmentInflight && fulfillmentInflightOrgId === resolvedOrgId) {
    return fulfillmentInflight
  }

  fulfillmentInflightOrgId = resolvedOrgId
  fulfillmentInflight = (async () => {
    try {
      const { data, error } = await supabase.rpc('get_storefront_fulfillment_context', {
        p_org_id: resolvedOrgId,
      })
      if (error) throw error

      const ctx = {
        orgId: resolvedOrgId,
        ...toFulfillment(data),
        at: Date.now(),
      }
      cachedFulfillment = ctx
      return {
        branchId: ctx.branchId,
        locationIds: ctx.locationIds,
        websitePriceIndex: ctx.websitePriceIndex,
      }
    } catch (err) {
      fulfillmentInflight = null
      fulfillmentInflightOrgId = null
      throw err
    } finally {
      if (cachedFulfillment?.orgId === resolvedOrgId) {
        fulfillmentInflight = null
        fulfillmentInflightOrgId = null
      }
    }
  })()

  return fulfillmentInflight
}

type RawProduct = {
  id: string
  name: string
  description: string | null
  base_sku: string | null
  base_barcode: string | null
  selling_price: number
  unit: string
  has_variants: boolean
  product_type: string
  is_active: boolean
  status?: string | null
  is_public_visible?: boolean
  published_at: string | null
  created_at: string
  updated_at: string
  categories: { id: string; name: string; code: string | null } | null
  brands: { id: string; name: string; code: string | null } | null
  subcategories: { id: string; name: string } | null
  product_images: Array<{
    storage_path: string
    is_cover: boolean
    deleted_at: string | null
    sort_order: number
    variant_id: string | null
    metadata?: Record<string, unknown> | null
  }> | null
  product_variants: Array<{
    id: string
    sku: string
    barcode: string | null
    name: string | null
    selling_price: number
    is_active: boolean
    deleted_at: string | null
    image_path: string | null
    variant_option_values: Array<{
      deleted_at: string | null
      product_options: { name: string; deleted_at: string | null } | null
      product_option_values: { value: string; deleted_at: string | null } | null
    }> | null
    inventory_balances: Array<{
      quantity: number
      qty_reserved?: number
      location_id?: string | null
      deleted_at: string | null
    }> | null
  }> | null
}

async function mapRawProduct(
  row: RawProduct,
  fulfillment: {
    branchId: string | null
    locationIds: string[]
    websitePriceIndex: WebsitePriceIndex
  },
): Promise<CatalogProductRow> {
  const allImages = (row.product_images ?? []).filter((i) => !i.deleted_at).sort((a, b) => {
    if (a.is_cover && !b.is_cover) return -1
    if (!a.is_cover && b.is_cover) return 1
    return a.sort_order - b.sort_order
  })
  const productImages = allImages.filter((i) => !i.variant_id)
  const imagesByVariant = new Map<string, string>()
  for (const image of allImages) {
    if (!image.variant_id) continue
    if (!imagesByVariant.has(image.variant_id)) {
      imagesByVariant.set(image.variant_id, image.storage_path)
    }
  }
  const cover = productImages.find((i) => i.is_cover) ?? productImages[0] ?? allImages[0]

  const locationSet = new Set(fulfillment.locationIds)
  const canClaimStock = Boolean(fulfillment.branchId && locationSet.size > 0)

  const variants = (row.product_variants ?? [])
    .filter((v) => !v.deleted_at && v.is_active)
    .map((v) => {
      const stockQty = canClaimStock
        ? (v.inventory_balances ?? [])
            .filter(
              (b) =>
                !b.deleted_at &&
                b.location_id != null &&
                locationSet.has(b.location_id),
            )
            .reduce((sum, b) => {
              const available =
                Number(b.quantity ?? 0) - Number(b.qty_reserved ?? 0)
              return sum + Math.max(available, 0)
            }, 0)
        : 0
      const optionValues = (v.variant_option_values ?? [])
        .filter((ov) => !ov.deleted_at)
        .map((ov) => ({
          option: ov.product_options?.name ?? 'Option',
          value: ov.product_option_values?.value ?? '',
        }))
        .filter((ov) => ov.value)
      const priced = resolveWebsitePriceFromIndex(fulfillment.websitePriceIndex, {
        productId: row.id,
        variantId: v.id,
        variantSellingPrice: Number(v.selling_price),
        productSellingPrice: Number(row.selling_price),
      })
      return {
        id: v.id,
        sku: v.sku,
        barcode: v.barcode,
        name: v.name,
        selling_price: priced.unitPrice,
        compare_at_price: priced.compareAtPrice,
        purchase_price: 0,
        is_active: v.is_active,
        imagePath: v.image_path ?? imagesByVariant.get(v.id) ?? null,
        optionValues,
        stockQty,
        inStock: stockQty > 0,
      }
    })

  const totalStock = variants.reduce((sum, v) => sum + v.stockQty, 0)
  const productImagePaths = productImages.map((i) => i.storage_path)
  const productPrice =
    variants.length > 0
      ? Math.min(...variants.map((v) => v.selling_price))
      : Number(row.selling_price)
  const compareAtCandidate = variants
    .filter(
      (v) =>
        v.compare_at_price != null &&
        Number(v.compare_at_price) > Number(v.selling_price),
    )
    .sort((a, b) => a.selling_price - b.selling_price)[0]?.compare_at_price ?? null

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    base_sku: row.base_sku,
    base_barcode: row.base_barcode,
    selling_price: productPrice,
    purchase_price: 0,
    unit: row.unit,
    wholesale_price: null,
    has_variants: row.has_variants,
    product_type: row.product_type,
    is_active: row.is_active,
    status: row.status ?? null,
    is_public_visible: row.is_public_visible !== false,
    published_at: row.published_at,
    created_at: row.created_at,
    updated_at: row.updated_at,
    category: row.categories,
    brand: row.brands,
    subcategory: row.subcategories,
    coverPath: cover?.storage_path ?? null,
    coverDerivatives: (() => {
      const raw = cover?.metadata?.derivatives
      if (!raw || typeof raw !== 'object') return null
      const d = raw as Record<string, unknown>
      return {
        thumb: typeof d.thumb === 'string' ? d.thumb : undefined,
        card: typeof d.card === 'string' ? d.card : undefined,
        detail: typeof d.detail === 'string' ? d.detail : undefined,
      }
    })(),
    galleryPaths: productImagePaths.length
      ? productImagePaths
      : cover?.storage_path
        ? [cover.storage_path]
        : [],
    productImagePaths,
    variants,
    totalStock,
    fulfillmentBranchId: fulfillment.branchId,
    compare_at_price: compareAtCandidate,
  }
}

/**
 * Publication gates shared by PostgREST catalog reads.
 * Mirrors get_storefront_catalog_page: active + public + coalesce(status,'active')
 * + published_at present. Stock is applied separately (listing vs Best Selling).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyPublicationFilters(query: any) {
  return query
    .is('deleted_at', null)
    .eq('is_active', true)
    .eq('is_public_visible', true)
    .or('status.eq.active,status.is.null')
    .not('published_at', 'is', null)
}

export async function fetchPublishedCatalog(): Promise<CatalogProductRow[]> {
  const orgId = await resolveStorefrontOrgId()
  const fulfillment = await resolveStorefrontFulfillmentContext(orgId)
  const pageSize = 1_000
  const rows: RawProduct[] = []

  // PostgREST caps a single response (often 1000). Page until we have every active product.
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await applyPublicationFilters(
      supabase
        .from('products')
        .select(PRODUCT_SELECT)
        .eq('organization_id', orgId),
    )
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1)

    if (error) throw error
    const page = (data ?? []) as unknown as RawProduct[]
    rows.push(...page)
    if (page.length < pageSize) break
  }

  return Promise.all(rows.map((row) => mapRawProduct(row, fulfillment)))
}

/**
 * HQ-saleable → published product path for shop fallback.
 * Avoids scanning hundreds of published-but-OOS rows when catalog RPC times out.
 */
export async function fetchHqSaleablePublishedCatalog(params: {
  categoryId?: string | null
  search?: string | null
} = {}): Promise<CatalogProductRow[]> {
  const orgId = await resolveStorefrontOrgId()
  const fulfillment = await resolveStorefrontFulfillmentContext(orgId)
  if (!fulfillment.locationIds.length) return []

  const balancePageSize = 1_000
  const productIds = new Set<string>()
  for (let from = 0; from < 8_000; from += balancePageSize) {
    const { data, error } = await supabase
      .from('inventory_balances')
      .select(
        'quantity, qty_reserved, product_variants!inner(product_id, is_active, deleted_at)',
      )
      .eq('organization_id', orgId)
      .in('location_id', fulfillment.locationIds)
      .is('deleted_at', null)
      .range(from, from + balancePageSize - 1)

    if (error) throw error
    const rows = data ?? []
    for (const row of rows as Array<{
      quantity: number | null
      qty_reserved?: number | null
      product_variants:
        | { product_id: string; is_active: boolean; deleted_at: string | null }
        | { product_id: string; is_active: boolean; deleted_at: string | null }[]
        | null
    }>) {
      const available = Number(row.quantity ?? 0) - Number(row.qty_reserved ?? 0)
      if (available <= 0) continue
      const pv = Array.isArray(row.product_variants)
        ? row.product_variants[0]
        : row.product_variants
      if (!pv || pv.deleted_at || pv.is_active === false) continue
      productIds.add(pv.product_id)
    }
    if (rows.length < balancePageSize) break
  }

  const ids = [...productIds]
  if (ids.length === 0) return []

  const publishedIds: string[] = []
  for (let i = 0; i < ids.length; i += 80) {
    const chunk = ids.slice(i, i + 80)
    let query = applyPublicationFilters(
      supabase
        .from('products')
        .select('id')
        .eq('organization_id', orgId)
        .in('id', chunk),
    )
    const categoryId = params.categoryId?.trim()
    if (categoryId) query = query.eq('category_id', categoryId)
    const search = params.search?.trim().replace(/%/g, '')
    if (search) {
      query = query.or(`name.ilike.%${search}%,base_sku.ilike.%${search}%`)
    }
    const { data, error } = await query
    if (error) throw error
    for (const row of (data ?? []) as Array<{ id: string }>) {
      publishedIds.push(row.id)
    }
  }

  if (publishedIds.length === 0) return []
  return fetchPublishedProductsByIds(publishedIds)
}

/**
 * One page of published products (no full-catalog scan). Used when the
 * storefront RPC returns empty but product/variant prices still exist.
 */
export async function fetchPublishedCatalogSlice(params: {
  page?: number
  pageSize?: number
  categoryId?: string | null
  search?: string | null
}): Promise<{ rows: CatalogProductRow[]; total: number }> {
  const page = Math.max(1, params.page ?? 1)
  const pageSize = Math.min(Math.max(params.pageSize ?? 24, 1), 80)
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  const orgId = await resolveStorefrontOrgId()
  const fulfillment = await resolveStorefrontFulfillmentContext(orgId)

  let query = applyPublicationFilters(
    supabase
      .from('products')
      .select(PRODUCT_SELECT, { count: 'exact' })
      .eq('organization_id', orgId),
  )

  const categoryId = params.categoryId?.trim()
  if (categoryId) query = query.eq('category_id', categoryId)

  const search = params.search?.trim().replace(/%/g, '')
  if (search) {
    query = query.or(`name.ilike.%${search}%,base_sku.ilike.%${search}%`)
  }

  // Secondary id order keeps pagination stable when created_at ties — without
  // it, PostgREST can return a different window each request and shop appears
  // to "swap" which single HQ-sellable product is visible after stock filter.
  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to)

  if (error) throw error

  const rows = await Promise.all(
    ((data ?? []) as unknown as RawProduct[]).map((row) => mapRawProduct(row, fulfillment)),
  )
  return { rows, total: Number(count ?? rows.length) }
}

export async function fetchPublishedProductById(id: string): Promise<CatalogProductRow | null> {
  const rows = await fetchPublishedProductsByIds([id])
  return rows[0] ?? null
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Resolve one published product without loading the full catalog. */
export async function fetchPublishedProductBySlugHint(
  slug: string,
): Promise<CatalogProductRow | null> {
  const trimmed = slug.trim()
  if (!trimmed) return null
  if (UUID_RE.test(trimmed)) {
    return fetchPublishedProductById(trimmed)
  }

  const orgId = await resolveStorefrontOrgId()
  const fulfillment = await resolveStorefrontFulfillmentContext(orgId)

  // Prefer SKU suffix match (slug is created as normalize(name-sku)).
  const segments = trimmed.split('-').filter(Boolean)
  for (let i = Math.max(1, segments.length - 4); i < segments.length; i++) {
    const skuCandidate = segments.slice(i).join('-')
    if (skuCandidate.length < 2) continue
    const { data, error } = await applyPublicationFilters(
      supabase
        .from('products')
        .select(PRODUCT_SELECT)
        .eq('organization_id', orgId),
    )
      .ilike('base_sku', skuCandidate)
      .limit(5)
    if (error) throw error
    if (data?.length) {
      const mapped = await Promise.all(
        (data as unknown as RawProduct[]).map((row) => mapRawProduct(row, fulfillment)),
      )
      return mapped[0] ?? null
    }
  }

  // Search RPC page — small bounded set, then match computed slug client-side.
  const search = trimmed.replace(/-/g, ' ')
  try {
    const page = await fetchStorefrontCatalogPage({
      search,
      page: 1,
      pageSize: 24,
    })
    if (page.items.length > 0) {
      const ids = page.items
        .map((item) => item.productId || (item as { product_id?: string }).product_id)
        .filter((id): id is string => Boolean(id))
      const rows = await fetchPublishedProductsByIds(ids)
      // Prefer exact slug match among candidates once mapped by caller
      return rows[0] ?? null
    }
  } catch {
    /* fall through */
  }

  // Name prefix heuristic from leading slug tokens
  const nameHint = segments.slice(0, Math.min(4, segments.length)).join(' ')
  if (nameHint.length >= 3) {
    const { data, error } = await applyPublicationFilters(
      supabase
        .from('products')
        .select(PRODUCT_SELECT)
        .eq('organization_id', orgId),
    )
      .ilike('name', `%${nameHint}%`)
      .limit(8)
    if (!error && data?.length) {
      const mapped = await Promise.all(
        (data as unknown as RawProduct[]).map((row) => mapRawProduct(row, fulfillment)),
      )
      return mapped[0] ?? null
    }
  }

  return null
}

const productRowCache = new Map<string, { row: CatalogProductRow | null; at: number }>()
/** Per-id in-flight dedupe — overlapping callers never fetch the same product twice. */
const productRowInflight = new Map<string, Promise<CatalogProductRow | null>>()

/**
 * Pinned-product rows requested in the same tick (e.g. Best Selling, New Arrivals,
 * Trending and Featured pins on a cold Homepage) go out as ONE products query instead of
 * one heavy embedded query per section. The query starts together with the HQ
 * fulfillment lookup (both only need the org id); rows are mapped once both are back.
 */
const loadProductRowsBatch = createMicroBatcher<CatalogProductRow>(
  async (ids) => {
    const orgId = await resolveStorefrontOrgId()
    const [fulfillment, { data, error }] = await Promise.all([
      resolveStorefrontFulfillmentContext(orgId),
      applyPublicationFilters(
        supabase.from('products').select(PRODUCT_SELECT).eq('organization_id', orgId).in('id', ids),
      ),
    ])
    if (error) throw error
    const mapped = await Promise.all(
      ((data ?? []) as unknown as RawProduct[]).map((row) => mapRawProduct(row, fulfillment)),
    )
    const fetchedAt = Date.now()
    const byId = new Map<string, CatalogProductRow>()
    for (const row of mapped) {
      productRowCache.set(row.id, { row, at: fetchedAt })
      byId.set(row.id, row)
    }
    return byId
  },
  { maxBatchSize: 60 },
)

export async function fetchPublishedProductsByIds(ids: string[]): Promise<CatalogProductRow[]> {
  const uniqueIds = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  if (uniqueIds.length === 0) return []

  const now = Date.now()
  const missing: string[] = []
  const fromCache = new Map<string, CatalogProductRow>()
  for (const id of uniqueIds) {
    const hit = productRowCache.get(id)
    if (hit && now - hit.at < VOLATILE_TTL_MS) {
      if (hit.row) fromCache.set(id, hit.row)
    } else {
      missing.push(id)
    }
  }

  if (missing.length > 0) {
    const toFetch = missing.filter((id) => !productRowInflight.has(id))
    if (toFetch.length > 0) {
      const batch = loadProductRowsBatch(toFetch)
      for (const id of toFetch) {
        const pending = batch.then((rows) => rows.get(id) ?? null)
        productRowInflight.set(id, pending)
        void pending
          .finally(() => {
            if (productRowInflight.get(id) === pending) productRowInflight.delete(id)
          })
          .catch(() => {
            // Rejection is delivered to the awaiting caller below.
          })
      }
    }
    const fetched = await Promise.all(missing.map((id) => productRowInflight.get(id) ?? null))
    for (const row of fetched) {
      if (row) fromCache.set(row.id, row)
    }
  }

  return uniqueIds
    .map((id) => fromCache.get(id) ?? productRowCache.get(id)?.row)
    .filter((row): row is CatalogProductRow => Boolean(row))
}

/** Seed the row cache with pinned products delivered by the home feed. */
export async function primeProductRows(feed: HomeFeedSection, asOf: number): Promise<void> {
  if (feed.nextPriceChangeAt) watchPriceChanges([feed.nextPriceChangeAt])
  if (feed.productIds.length === 0) return
  const fulfillment = toFulfillment(feed.fulfillment)
  const rows = await Promise.all(
    (feed.rows as unknown as RawProduct[]).map((row) => mapRawProduct(row, fulfillment)),
  )
  const byId = new Map(rows.map((row) => [row.id, row] as const))
  for (const id of feed.productIds) {
    productRowCache.set(id, { row: byId.get(id) ?? null, at: asOf })
  }
}

/** Catalog pages delivered by the home feed, keyed like the in-flight registry. */
const primedCatalogPages = new Map<string, { data: unknown; asOf: number }>()

export function primeCatalogPage(args: object, data: unknown, asOf: number): void {
  primedCatalogPages.set(JSON.stringify(args), { data, asOf })
}

/**
 * Signed URL cache — product-images is private, so cards need signed URLs.
 * Entries are kept until 10 min before the real 60 min expiry (`expiresAt`).
 * The cache is mirrored to localStorage so a normal refresh can reuse still-valid
 * URLs (no re-signing, and the browser image cache hits because the URL is identical).
 * Only signed URLs of storefront catalog images are stored — never session/customer data.
 */
const SIGNED_URL_REUSE_MS = 50 * 60 * 1000
const SIGNED_URL_STORE_KEY = 'ggbm-sf-signed-urls:v1'
const SIGNED_URL_STORE_MAX = 600
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>()
/** Concurrent sign requests for the same path+preset share one Storage call. */
const signedUrlInflight = new Map<string, Promise<string | null>>()

function browserStore(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

;(function restoreSignedUrlCache() {
  const store = browserStore()
  if (!store) return
  try {
    const raw = store.getItem(SIGNED_URL_STORE_KEY)
    if (!raw) return
    const entries = JSON.parse(raw) as Record<string, [string, number]>
    const now = Date.now()
    for (const [key, [url, expiresAt]] of Object.entries(entries)) {
      if (typeof url === 'string' && typeof expiresAt === 'number' && expiresAt > now) {
        signedUrlCache.set(key, { url, expiresAt })
      }
    }
  } catch {
    /* corrupt / unavailable storage — start empty */
  }
})()

let persistTimer: ReturnType<typeof setTimeout> | null = null
function persistSignedUrlCache() {
  if (persistTimer || !browserStore()) return
  persistTimer = setTimeout(() => {
    persistTimer = null
    const store = browserStore()
    if (!store) return
    const now = Date.now()
    const live = [...signedUrlCache.entries()]
      .filter(([, v]) => v.expiresAt > now)
      .sort((a, b) => b[1].expiresAt - a[1].expiresAt)
      .slice(0, SIGNED_URL_STORE_MAX)
    try {
      store.setItem(
        SIGNED_URL_STORE_KEY,
        JSON.stringify(Object.fromEntries(live.map(([k, v]) => [k, [v.url, v.expiresAt]]))),
      )
    } catch {
      /* quota exceeded / private mode — in-memory cache still works */
    }
  }, 500)
}

/** Real expiry of URLs that another visitor's request may have signed earlier. */
const sharedExpiry = new Map<string, number>()

function rememberSignedUrl(key: string, url: string) {
  const shared = sharedExpiry.get(url)
  const expiresAt = shared ? shared - 10 * 60 * 1000 : Date.now() + SIGNED_URL_REUSE_MS
  signedUrlCache.set(key, { url, expiresAt })
  persistSignedUrlCache()
}

function peekSignedUrl(key: string): string | null {
  const hit = signedUrlCache.get(key)
  if (!hit) return null
  if (hit.expiresAt <= Date.now()) {
    signedUrlCache.delete(key)
    return null
  }
  return hit.url
}

/**
 * AVIF paths are never transformed (see resolveStorageUrl), so every preset of an AVIF
 * path yields the same object URL — sign it once, without a transform.
 */
function effectivePreset(path: string, preset: ProductImagePreset): ProductImagePreset {
  return path.toLowerCase().endsWith('.avif') ? 'original' : preset
}

function cacheKey(path: string, preset: ProductImagePreset): string {
  const p = effectivePreset(path, preset)
  return p === 'original' ? path : `${path}::${p}`
}

/**
 * Untransformed signing for many paths in one Storage request (createSignedUrls).
 * Same bucket, same expiry, same authorization as single createSignedUrl.
 */
const signUntransformedBatch = createMicroBatcher<string>(
  async (paths) => {
    const out = new Map<string, string>()
    const { data, error } = await storefrontSupabase.storage
      .from(PRODUCT_IMAGE_BUCKET)
      .createSignedUrls(paths, PRODUCT_IMAGE_SIGNED_URL_TTL_SEC)
    if (error || !data) return out // callers fall back to single signing
    for (const row of data) {
      if (!row.error && row.signedUrl && row.path) out.set(row.path, row.signedUrl)
    }
    return out
  },
  { maxBatchSize: 100 },
)

async function signStorefrontPath(path: string, preset: ProductImagePreset): Promise<string | null> {
  const sharedKey = `${effectivePreset(path, preset)}|${path}`
  try {
    const shared = (await loadSharedMediaUrls([sharedKey])).get(sharedKey)
    // Only take a URL with enough life left for the client-side reuse window.
    if (shared && shared.expiresAt - Date.now() > 15 * 60 * 1000) {
      sharedExpiry.set(shared.url, shared.expiresAt)
      return shared.url
    }
  } catch {
    /* sign directly below */
  }
  if (effectivePreset(path, preset) === 'original') {
    try {
      const signed = (await signUntransformedBatch([path])).get(path)
      if (signed) return signed
    } catch {
      /* fall through to the single-path signer (keeps its public-URL fallback) */
    }
    return resolveStorageUrl(path, 'original', storefrontSupabase)
  }
  return resolveStorageUrl(path, preset, storefrontSupabase)
}

/**
 * Resolve a storefront image path via signed URL (cached ~50 min, shared across refreshes).
 * Default preset `card` keeps grid/list payloads small via Storage transforms.
 * Do not use getPublicUrl — product-images is private.
 */
export async function resolveStorefrontImageUrl(
  path: string | null | undefined,
  preset: ProductImagePreset = 'card',
): Promise<string | null> {
  if (!path) return null
  if (path.startsWith('/')) return path
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('blob:')
  ) {
    return path
  }

  const key = cacheKey(path, preset)
  const cached = peekSignedUrl(key)
  if (cached) return cached

  const existing = signedUrlInflight.get(key)
  if (existing) return existing

  const pending = (async () => {
    try {
      const url = await signStorefrontPath(path, preset)
      if (url) rememberSignedUrl(key, url)
      return url
    } finally {
      signedUrlInflight.delete(key)
    }
  })()
  signedUrlInflight.set(key, pending)
  return pending
}

/** Batch-resolve unique paths in parallel (shared cache). */
export async function resolveStorefrontImageUrlMap(
  paths: string[],
  preset: ProductImagePreset = 'card',
): Promise<Map<string, string>> {
  const unique = [...new Set(paths.map((p) => p.trim()).filter(Boolean))]
  const map = new Map<string, string>()
  await Promise.all(
    unique.map(async (path) => {
      const url = await resolveStorefrontImageUrl(path, preset)
      if (url) map.set(path, url)
    }),
  )
  return map
}

export type CoverDerivatives = {
  thumb?: string
  card?: string
  detail?: string
}

export type StorefrontCoverMedia = {
  card: string | null
  srcSet: string | null
  premium: string | null
}

const SRCSET_PRESETS: Array<Exclude<ProductImagePreset, 'original'>> = ['thumb', 'card', 'premium']

function isDirectUrl(path: string): boolean {
  return (
    path.startsWith('/') ||
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('blob:')
  )
}

/** Same output as resolveProductImageSrcSet(path, 'card'), built from the shared cache. */
function buildSrcSet(urls: Array<string | null>): string | null {
  const ok = SRCSET_PRESETS.map((preset, i) =>
    urls[i] ? `${urls[i]} ${PRODUCT_IMAGE_PRESET_WIDTH[preset]}w` : null,
  ).filter((part): part is string => Boolean(part))
  return ok.length < 2 ? null : ok.join(', ')
}

function buildDerivativeMedia(
  card: string | null,
  premium: string | null,
  thumb: string | null,
): StorefrontCoverMedia {
  const parts: string[] = []
  if (thumb) parts.push(`${thumb} 320w`)
  if (card) parts.push(`${card} 640w`)
  if (premium) parts.push(`${premium} 1200w`)
  return {
    card: card ?? premium,
    srcSet: parts.length > 1 ? parts.join(', ') : null,
    premium: premium ?? card,
  }
}

/**
 * Cover media from the signed-URL cache only (no network). Returns null when any
 * part still needs signing — callers then render the card with its placeholder.
 */
export function peekStorefrontCoverMedia(
  path: string | null | undefined,
  derivatives?: CoverDerivatives | null,
): StorefrontCoverMedia | null {
  if (!path?.trim() && !derivatives?.card && !derivatives?.detail) {
    return { card: null, srcSet: null, premium: null }
  }
  const trimmed = path?.trim() ?? ''
  if (isDirectUrl(trimmed)) return { card: trimmed, srcSet: null, premium: trimmed }

  if (derivatives?.card || derivatives?.detail || derivatives?.thumb) {
    const cardPath = derivatives?.card || trimmed
    const premiumPath = derivatives?.detail || derivatives?.card || trimmed
    const thumbPath = derivatives?.thumb || derivatives?.card || trimmed
    const urls = [cardPath, premiumPath, thumbPath].map((p) => peekSignedUrl(cacheKey(p, 'original')))
    if (urls.some((u) => !u)) return null
    return buildDerivativeMedia(urls[0], urls[1], urls[2])
  }

  const urls = SRCSET_PRESETS.map((preset) => peekSignedUrl(cacheKey(trimmed, preset)))
  if (urls.some((u) => !u)) return null
  return { card: urls[1], srcSet: buildSrcSet(urls), premium: urls[2] }
}

/** Card URL + responsive srcset + premium URL for PDP. Prefers prebuilt AVIF derivatives when present. */
export async function resolveStorefrontCoverMedia(
  path: string | null | undefined,
  derivatives?: CoverDerivatives | null,
): Promise<StorefrontCoverMedia> {
  if (!path?.trim() && !derivatives?.card && !derivatives?.detail) {
    return { card: null, srcSet: null, premium: null }
  }
  const trimmed = path?.trim() ?? ''
  if (isDirectUrl(trimmed)) return { card: trimmed, srcSet: null, premium: trimmed }

  const cardPath = derivatives?.card || trimmed
  const premiumPath = derivatives?.detail || derivatives?.card || trimmed
  const thumbPath = derivatives?.thumb || derivatives?.card || trimmed

  // Prebuilt AVIF: sign without Storage image transforms (original preset).
  if (derivatives?.card || derivatives?.detail || derivatives?.thumb) {
    const [card, premium, thumb] = await Promise.all([
      resolveStorefrontImageUrl(cardPath, 'original'),
      resolveStorefrontImageUrl(premiumPath, 'original'),
      resolveStorefrontImageUrl(thumbPath, 'original'),
    ])
    return buildDerivativeMedia(card, premium, thumb)
  }

  try {
    // thumb/card/premium in parallel through the shared cache: an AVIF path signs once,
    // a transformable path signs each size once (srcset reuses card + premium).
    const urls = await Promise.all(
      SRCSET_PRESETS.map((preset) => resolveStorefrontImageUrl(trimmed, preset)),
    )
    return { card: urls[1], srcSet: buildSrcSet(urls), premium: urls[2] }
  } catch {
    // Prefer a product card with placeholder over failing the whole shop page.
    return { card: null, srcSet: null, premium: null }
  }
}

export async function resolveCatalogImageUrls(paths: string[]): Promise<string[]> {
  const map = await resolveStorefrontImageUrlMap(paths)
  return paths.map((path) => map.get(path.trim()) ?? '').filter(Boolean)
}

export function invalidateStorefrontOrgCache() {
  cachedOrgId = null
  orgIdInflight = null
  cachedFulfillment = null
  fulfillmentInflight = null
  fulfillmentInflightOrgId = null
  productRowCache.clear()
  productRowInflight.clear()
  primedCatalogPages.clear()
}

export type StorefrontCatalogPageItem = {
  productId: string
  name: string
  slug?: string
  sku: string
  brandName?: string | null
  categoryId?: string | null
  categoryName?: string | null
  price: number
  compareAtPrice?: number | null
  thumbnailPath?: string | null
  availableStock: number
  hasVariants: boolean
  /** First website publication timestamp when returned by catalog RPC. */
  publishedAt?: string | null
  unitsSold?: number | null
}

export type StorefrontCatalogPageResult = {
  items: StorefrontCatalogPageItem[]
  total_count: number
  page: number
  page_size: number
  fulfillment_branch_id: string | null
  asOf: string
}

export type StorefrontMediaHealth = {
  total_products: number
  active_products: number
  with_images: number
  missing_images: number
  sellable_missing_images: number
  categories_total: number
  categories_missing_image: number
  publicly_sellable: number
  asOf: string
}

export type FetchStorefrontCatalogPageParams = {
  orgSlug?: string
  search?: string | null
  categoryId?: string | null
  brandId?: string | null
  minPrice?: number | null
  maxPrice?: number | null
  sort?: string | null
  page?: number
  pageSize?: number
}

function isStatementTimeoutError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  if (error.code === '57014') return true
  const msg = (error.message ?? '').toLowerCase()
  return msg.includes('statement timeout') || msg.includes('canceling statement')
}

/** Identical concurrent catalog-page RPCs (same org/filters/sort/page/size) share one call. */
const shareCatalogPage = createInflightRegistry<StorefrontCatalogPageResult>()

export async function fetchStorefrontCatalogPage(
  params: FetchStorefrontCatalogPageParams = {},
): Promise<StorefrontCatalogPageResult> {
  const args = catalogPageArgs({ ...params, orgSlug: params.orgSlug ?? STOREFRONT_ORG_SLUG })
  const key = JSON.stringify(args)
  const primed = primedCatalogPages.get(key)
  // Used once, so a later refetch always asks the database.
  primedCatalogPages.delete(key)
  if (primed && Date.now() - primed.asOf < VOLATILE_TTL_MS) {
    return toCatalogPage(primed.data, params)
  }

  return shareCatalogPage(key, () => runCatalogPageRpc(args, params))
}

function toCatalogPage(
  data: unknown,
  params: FetchStorefrontCatalogPageParams,
): StorefrontCatalogPageResult {
  const payload = (data ?? {}) as Partial<StorefrontCatalogPageResult> & {
    items?: StorefrontCatalogPageItem[]
  }
  return {
    items: payload.items ?? [],
    total_count: Number(payload.total_count ?? 0),
    page: Number(payload.page ?? params.page ?? 1),
    page_size: Number(payload.page_size ?? params.pageSize ?? 24),
    fulfillment_branch_id: payload.fulfillment_branch_id ?? null,
    asOf: payload.asOf ?? new Date().toISOString(),
  }
}

async function runCatalogPageRpc(
  args: Record<string, unknown>,
  params: FetchStorefrontCatalogPageParams,
): Promise<StorefrontCatalogPageResult> {
  // Cold plans occasionally hit statement_timeout; one short retry usually hits a warm plan
  // and returns the full HQ-sellable page instead of falling back to the 277-row slice.
  const maxAttempts = 2
  let lastError: { code?: string; message?: string } | null = null
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const { data, error } = await (
      supabase.rpc as (
        fn: 'get_storefront_catalog_page',
        args: Record<string, unknown>,
      ) => ReturnType<typeof supabase.rpc>
    )('get_storefront_catalog_page', args)

    if (!error) return toCatalogPage(data, params)

    lastError = error
    if (!isStatementTimeoutError(error) || attempt >= maxAttempts) break
    await new Promise((resolve) => setTimeout(resolve, 150 * attempt))
  }

  throw lastError ?? new Error('get_storefront_catalog_page failed')
}

export async function fetchMediaHealth(
  orgSlug: string = STOREFRONT_ORG_SLUG,
): Promise<StorefrontMediaHealth> {
  const { data, error } = await (
    supabase.rpc as (
      fn: 'get_storefront_media_health',
      args: Record<string, unknown>,
    ) => ReturnType<typeof supabase.rpc>
  )('get_storefront_media_health', {
    p_org_slug: orgSlug,
  })
  if (error) throw error

  const payload = (data ?? {}) as Partial<StorefrontMediaHealth>
  return {
    total_products: Number(payload.total_products ?? 0),
    active_products: Number(payload.active_products ?? 0),
    with_images: Number(payload.with_images ?? 0),
    missing_images: Number(payload.missing_images ?? 0),
    sellable_missing_images: Number(payload.sellable_missing_images ?? 0),
    categories_total: Number(payload.categories_total ?? 0),
    categories_missing_image: Number(payload.categories_missing_image ?? 0),
    publicly_sellable: Number(payload.publicly_sellable ?? 0),
    asOf: payload.asOf ?? new Date().toISOString(),
  }
}
