/**
 * Query definitions shared by the browser repositories and /api/storefront/home-feed, so
 * the feed returns exactly the rows the existing client mapping expects. Pure module: no
 * env, no Supabase client, no imports (also bundled by the edge function and vite config).
 */

export const HOME_FEED_PATH = '/api/storefront/home-feed'

export const STOREFRONT_ORG_EMBED = 'organizations!inner(id, slug, deleted_at)'

export const PRODUCT_SELECT = `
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

export const CATEGORY_SELECT = `
  id, name, slug, image_url, icon, description, sort_order, is_active, show_in_menu, deleted_at,
  subcategories (
    id, name, slug, sort_order, is_active, show_in_menu, deleted_at
  )
`

export const PUBLIC_HOMEPAGE_COLUMNS =
  'categories_enabled, categories_title, category_ids, best_selling_enabled, best_selling_title, best_selling_description, best_selling_product_ids, new_arrivals_enabled, new_arrivals_title, new_arrivals_description, new_arrivals_product_ids, trending_enabled, trending_title, trending_description, trending_product_ids, featured_enabled, featured_title, featured_description, featured_product_ids, promo_banner_enabled, promo_banners, promo_banner_desktop_path, promo_banner_mobile_path, promo_banner_link_url, promo_banner_alt, flash_enabled, flash_title, flash_subtitle, flash_ends_at, flash_link_url, custom_sections, shop_by_style_enabled, shop_by_styles, beauty_guide_enabled, beauty_guides, customer_talk, product_badge_definitions, product_badge_assignments, organization_id'

export const PUBLIC_NAVBAR_COLUMNS =
  'location_text, phone, facebook_url, instagram_url, youtube_url, tiktok_url, menu_category_ids, nav_links'

export type HomeSectionName = 'bestSellers' | 'newArrivals' | 'trending' | 'featured'

export const HOME_SECTIONS: Record<
  HomeSectionName,
  { sort: string; limit: number; enabledColumn: string; idsColumn: string }
> = {
  bestSellers: {
    sort: 'homepage_bestselling',
    limit: 10,
    enabledColumn: 'best_selling_enabled',
    idsColumn: 'best_selling_product_ids',
  },
  newArrivals: {
    sort: 'new_arrivals',
    limit: 10,
    enabledColumn: 'new_arrivals_enabled',
    idsColumn: 'new_arrivals_product_ids',
  },
  trending: {
    sort: 'trending',
    limit: 12,
    enabledColumn: 'trending_enabled',
    idsColumn: 'trending_product_ids',
  },
  featured: {
    sort: 'newest',
    limit: 4,
    enabledColumn: 'featured_enabled',
    idsColumn: 'featured_product_ids',
  },
}

/** Page size of the auto-ranked fill behind a section with `pinCount` manual pins. */
export function autoFetchLimit(limit: number, pinCount: number): number {
  return Math.min(48, Math.max(limit * 2, limit + pinCount))
}

export type CatalogPageArgs = {
  p_org_slug: string
  p_search: string | null
  p_category_id: string | null
  p_brand_id: string | null
  p_min_price: number | null
  p_max_price: number | null
  p_sort: string
  p_page: number
  p_page_size: number
}

/** The JSON of these args is the request-sharing / priming key, so build them only here. */
export function catalogPageArgs(input: {
  orgSlug: string
  search?: string | null
  categoryId?: string | null
  brandId?: string | null
  minPrice?: number | null
  maxPrice?: number | null
  sort?: string | null
  page?: number
  pageSize?: number
}): CatalogPageArgs {
  return {
    p_org_slug: input.orgSlug,
    p_search: input.search ?? null,
    p_category_id: input.categoryId ?? null,
    p_brand_id: input.brandId ?? null,
    p_min_price: input.minPrice ?? null,
    p_max_price: input.maxPrice ?? null,
    p_sort: input.sort ?? 'newest',
    p_page: input.page ?? 1,
    p_page_size: input.pageSize ?? 24,
  }
}

type Row = Record<string, unknown>

export type HomeFeedShell = {
  settings: Row | null
  categories: Row[] | null
  navbar: Row | null
}

export type HomeFeedPrice = { product_id: string } & Row

export type HomeFeedSection = {
  rpc: { args: CatalogPageArgs; data: unknown } | null
  /** Manual pin ids that were looked up; ids without a row are not published. */
  productIds: string[]
  rows: Row[]
  fulfillment: {
    branch_id?: string | null
    saleable_location_ids?: string[]
    prices?: HomeFeedPrice[]
  } | null
  /** Next moment any HQ price or website discount starts or ends (epoch ms). */
  nextPriceChangeAt?: number | null
}

export type HomeFeedMedia = {
  /** key = `${preset}|${path}` */
  urls: Record<string, { url: string; expiresAt: number }>
}

/** Future start/end instants of HQ prices and website discounts. */
export function priceChangeTimes(prices: ReadonlyArray<object>, now = Date.now()): number[] {
  const fields = [
    'effective_from',
    'effective_to',
    'website_discount_starts_at',
    'website_discount_ends_at',
  ]
  const times = new Set<number>()
  for (const price of prices) {
    for (const field of fields) {
      const value = (price as Record<string, unknown>)[field]
      const at = typeof value === 'string' ? Date.parse(value) : NaN
      if (at > now) times.add(at)
    }
  }
  return [...times].sort((a, b) => a - b)
}
