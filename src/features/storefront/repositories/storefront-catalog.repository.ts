import { storefrontSupabase, storefrontSupabase as supabase } from '@/lib/supabase/client'
import { STOREFRONT_ORG_SLUG } from '@/config/catalog'
import {
  resolveProductImageSrcSet,
  resolveStorageUrl,
  type ProductImagePreset,
} from '@/features/products/repositories/catalog.repository'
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
} | null = null
/** In-flight dedupe keyed by org — never share across tenants. */
let fulfillmentInflight: Promise<{
  branchId: string | null
  locationIds: string[]
  websitePriceIndex: WebsitePriceIndex
}> | null = null
let fulfillmentInflightOrgId: string | null = null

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

export async function resolveStorefrontFulfillmentContext(orgId?: string): Promise<{
  branchId: string | null
  locationIds: string[]
  websitePriceIndex: WebsitePriceIndex
}> {
  const resolvedOrgId = orgId ?? (await resolveStorefrontOrgId())
  if (cachedFulfillment?.orgId === resolvedOrgId) {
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

      const ctx = {
        orgId: resolvedOrgId,
        branchId: payload.branch_id ?? null,
        locationIds: payload.saleable_location_ids ?? [],
        websitePriceIndex: buildWebsitePriceIndex(priceRows),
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

const PRODUCT_SELECT = `
  id,
  name,
  description,
  base_sku,
  base_barcode,
  selling_price,
  unit,
  has_variants,
  product_type,
  is_active,
  status,
  is_public_visible,
  published_at,
  created_at,
  updated_at,
  categories(id, name, code),
  brands(id, name, code),
  subcategories(id, name),
  product_images(storage_path, is_cover, deleted_at, sort_order, variant_id, metadata),
  product_variants(
    id, sku, barcode, name, selling_price, is_active, deleted_at, image_path,
    variant_option_values(
      deleted_at,
      product_options(name, deleted_at),
      product_option_values(value, deleted_at)
    ),
    inventory_balances(quantity, qty_reserved, location_id, deleted_at)
  )
`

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

const PRODUCT_ROW_TTL_MS = 60_000
const productRowCache = new Map<string, { row: CatalogProductRow; at: number }>()
const productRowsByIdsInflight = new Map<string, Promise<CatalogProductRow[]>>()

export async function fetchPublishedProductsByIds(ids: string[]): Promise<CatalogProductRow[]> {
  const uniqueIds = [...new Set(ids.map((id) => id.trim()).filter(Boolean))]
  if (uniqueIds.length === 0) return []

  const now = Date.now()
  const missing: string[] = []
  const fromCache = new Map<string, CatalogProductRow>()
  for (const id of uniqueIds) {
    const hit = productRowCache.get(id)
    if (hit && now - hit.at < PRODUCT_ROW_TTL_MS) {
      fromCache.set(id, hit.row)
    } else {
      missing.push(id)
    }
  }

  if (missing.length === 0) {
    return uniqueIds
      .map((id) => fromCache.get(id))
      .filter((row): row is CatalogProductRow => Boolean(row))
  }

  const inflightKey = missing.slice().sort().join(',')
  let fetchMissing = productRowsByIdsInflight.get(inflightKey)
  if (!fetchMissing) {
    fetchMissing = (async () => {
      try {
        const orgId = await resolveStorefrontOrgId()
        const fulfillment = await resolveStorefrontFulfillmentContext(orgId)
        const { data, error } = await applyPublicationFilters(
          supabase
            .from('products')
            .select(PRODUCT_SELECT)
            .eq('organization_id', orgId)
            .in('id', missing),
        )
        if (error) throw error
        const mapped = await Promise.all(
          ((data ?? []) as unknown as RawProduct[]).map((row) => mapRawProduct(row, fulfillment)),
        )
        const fetchedAt = Date.now()
        for (const row of mapped) {
          productRowCache.set(row.id, { row, at: fetchedAt })
        }
        return mapped
      } finally {
        productRowsByIdsInflight.delete(inflightKey)
      }
    })()
    productRowsByIdsInflight.set(inflightKey, fetchMissing)
  }

  const fetched = await fetchMissing
  for (const row of fetched) {
    fromCache.set(row.id, row)
  }
  return uniqueIds
    .map((id) => fromCache.get(id) ?? productRowCache.get(id)?.row)
    .filter((row): row is CatalogProductRow => Boolean(row))
}

/** In-memory signed URL cache — bucket is private, public URLs 403. */
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>()
/** Concurrent sign requests for the same path+preset share one Storage call. */
const signedUrlInflight = new Map<string, Promise<string | null>>()

function cacheKey(path: string, preset: ProductImagePreset): string {
  return preset === 'original' ? path : `${path}::${preset}`
}

/**
 * Resolve a storefront image path via signed URL (cached ~50 min).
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
  const cached = signedUrlCache.get(key)
  if (cached && cached.expiresAt > Date.now()) return cached.url

  const existing = signedUrlInflight.get(key)
  if (existing) return existing

  const pending = (async () => {
    try {
      const url = await resolveStorageUrl(path, preset, storefrontSupabase)
      if (url) {
        signedUrlCache.set(key, { url, expiresAt: Date.now() + 50 * 60 * 1000 })
      }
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

/** Card URL + responsive srcset + premium URL for PDP. Prefers prebuilt AVIF derivatives when present. */
export async function resolveStorefrontCoverMedia(
  path: string | null | undefined,
  derivatives?: CoverDerivatives | null,
): Promise<{ card: string | null; srcSet: string | null; premium: string | null }> {
  if (!path?.trim() && !derivatives?.card && !derivatives?.detail) {
    return { card: null, srcSet: null, premium: null }
  }
  const trimmed = path?.trim() ?? ''
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('blob:')
  ) {
    return { card: trimmed, srcSet: null, premium: trimmed }
  }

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

  try {
    const srcSetKey = `${trimmed}::srcset`
    const cachedSrcSet = signedUrlCache.get(srcSetKey)
    const card = await resolveStorefrontImageUrl(trimmed, 'card')
    const premium = await resolveStorefrontImageUrl(trimmed, 'premium')
    let srcSet: string | null = null
    if (cachedSrcSet && cachedSrcSet.expiresAt > Date.now()) {
      srcSet = cachedSrcSet.url
    } else {
      const built = await resolveProductImageSrcSet(trimmed, 'card', storefrontSupabase)
      srcSet = built.srcSet
      if (srcSet) {
        signedUrlCache.set(srcSetKey, { url: srcSet, expiresAt: Date.now() + 50 * 60 * 1000 })
      }
    }
    return { card, srcSet, premium }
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
  productRowsByIdsInflight.clear()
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

export async function fetchStorefrontCatalogPage(
  params: FetchStorefrontCatalogPageParams = {},
): Promise<StorefrontCatalogPageResult> {
  const args = {
    p_org_slug: params.orgSlug ?? STOREFRONT_ORG_SLUG,
    p_search: params.search ?? null,
    p_category_id: params.categoryId ?? null,
    p_brand_id: params.brandId ?? null,
    p_min_price: params.minPrice ?? null,
    p_max_price: params.maxPrice ?? null,
    p_sort: params.sort ?? 'newest',
    p_page: params.page ?? 1,
    p_page_size: params.pageSize ?? 24,
  }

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

    if (!error) {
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
