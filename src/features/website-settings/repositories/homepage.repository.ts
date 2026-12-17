import { storefrontSupabase, supabase } from '@/lib/supabase/client'
import {
  STOREFRONT_ORG_EMBED,
  filterByStorefrontOrg,
  resolveStorefrontOrgId,
} from '@/features/storefront/repositories/storefront-catalog.repository'
import { createInflightRegistry } from '@/lib/async/share-inflight'
import {
  DEFAULT_PRODUCT_BADGES,
  normalizeBadgeAssignments,
  normalizeBadgeDefinitions,
} from '../lib/default-product-badges'
import type {
  BeautyGuideItem,
  CustomHomepageSection,
  CustomerTalkSettings,
  HomepageSettings,
  HomepageSettingsInput,
  PromoBannerItem,
  PublicHomepageSettings,
  ShopByStyleItem,
} from '../types/homepage.types'
import {
  MAX_PROMO_BANNERS,
  createDefaultCustomerTalk,
  createEmptyBeautyGuide,
  createEmptyCustomSection,
  createEmptyPromoBanner,
  createEmptyShopByStyle,
} from '../types/homepage.types'
import { resolveWebsiteMediaUrl } from './hero.repository'

const BUCKET = 'website-media'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any

type RawRow = {
  id: string
  organization_id: string
  categories_enabled?: boolean | null
  categories_title?: string | null
  category_ids?: string[] | null
  best_selling_enabled?: boolean | null
  best_selling_title?: string | null
  best_selling_description?: string | null
  best_selling_product_ids?: string[] | null
  new_arrivals_enabled?: boolean | null
  new_arrivals_title?: string | null
  new_arrivals_description?: string | null
  new_arrivals_product_ids?: string[] | null
  trending_enabled?: boolean | null
  trending_title?: string | null
  trending_description?: string | null
  trending_product_ids?: string[] | null
  featured_enabled?: boolean | null
  featured_title?: string | null
  featured_description?: string | null
  featured_product_ids?: string[] | null
  promo_banner_enabled?: boolean | null
  promo_banners?: unknown
  promo_banner_desktop_path?: string | null
  promo_banner_mobile_path?: string | null
  promo_banner_link_url?: string | null
  promo_banner_alt?: string | null
  flash_enabled?: boolean | null
  flash_title?: string | null
  flash_subtitle?: string | null
  flash_ends_at?: string | null
  flash_link_url?: string | null
  custom_sections?: unknown
  shop_by_style_enabled?: boolean | null
  shop_by_styles?: unknown
  beauty_guide_enabled?: boolean | null
  beauty_guides?: unknown
  customer_talk?: unknown
  product_badge_definitions?: unknown
  product_badge_assignments?: unknown
}

function normalizePromoBanners(
  raw: unknown,
  legacy?: {
    desktopPath?: string | null
    mobilePath?: string | null
    linkUrl?: string | null
    alt?: string | null
  },
): PromoBannerItem[] {
  const fromArray = Array.isArray(raw)
    ? raw
        .map((item): PromoBannerItem | null => {
          if (!item || typeof item !== 'object') return null
          const row = item as Record<string, unknown>
          const id =
            typeof row.id === 'string' && row.id.trim()
              ? row.id.trim()
              : createEmptyPromoBanner().id
          const desktopPath =
            typeof row.desktopPath === 'string' && row.desktopPath.trim()
              ? row.desktopPath.trim()
              : null
          const mobilePath =
            typeof row.mobilePath === 'string' && row.mobilePath.trim()
              ? row.mobilePath.trim()
              : null
          return {
            id,
            desktopPath,
            mobilePath,
            linkUrl:
              typeof row.linkUrl === 'string' && row.linkUrl.trim()
                ? row.linkUrl.trim()
                : '/shop',
            alt:
              typeof row.alt === 'string' && row.alt.trim()
                ? row.alt.trim()
                : 'Promotional banner',
          }
        })
        .filter((b): b is PromoBannerItem => Boolean(b))
        .slice(0, MAX_PROMO_BANNERS)
    : []

  if (fromArray.length > 0) return fromArray

  const legacyDesktop = legacy?.desktopPath?.trim() || null
  if (!legacyDesktop) return []
  return [
    {
      id: createEmptyPromoBanner().id,
      desktopPath: legacyDesktop,
      mobilePath: legacy?.mobilePath?.trim() || null,
      linkUrl: legacy?.linkUrl?.trim() || '/shop',
      alt: legacy?.alt?.trim() || 'Promotional banner',
    },
  ]
}

function normalizeCustomSections(raw: unknown): CustomHomepageSection[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item): CustomHomepageSection | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const id =
        typeof row.id === 'string' && row.id.trim()
          ? row.id.trim()
          : createEmptyCustomSection().id
      const productIds = Array.isArray(row.productIds)
        ? row.productIds.filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
        : []
      const categoryId =
        typeof row.categoryId === 'string' && row.categoryId.trim()
          ? row.categoryId.trim()
          : null
      let categoryName =
        typeof row.categoryName === 'string' && row.categoryName.trim()
          ? row.categoryName.trim()
          : null
      let categorySlug =
        typeof row.categorySlug === 'string' && row.categorySlug.trim()
          ? row.categorySlug.trim()
          : null
      // Older saves may only have title + categoryId — keep button text working.
      if (!categoryName && typeof row.title === 'string' && row.title.trim()) {
        categoryName = row.title.trim()
      }
      if (!categorySlug && categoryName) {
        categorySlug = categoryName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      }
      return {
        id,
        enabled: row.enabled !== false,
        title:
          typeof row.title === 'string' && row.title.trim()
            ? row.title.trim()
            : 'Custom section',
        description: typeof row.description === 'string' ? row.description.trim() : '',
        categoryId,
        categoryName,
        categorySlug,
        productIds,
      }
    })
    .filter((s): s is CustomHomepageSection => Boolean(s))
}

function normalizeShopByStyles(raw: unknown): ShopByStyleItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item): ShopByStyleItem | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const id =
        typeof row.id === 'string' && row.id.trim()
          ? row.id.trim()
          : createEmptyShopByStyle().id
      const productIds = Array.isArray(row.productIds)
        ? row.productIds.filter((x): x is string => typeof x === 'string' && Boolean(x.trim()))
        : []
      return {
        id,
        name: typeof row.name === 'string' ? row.name.trim() : '',
        imagePath:
          typeof row.imagePath === 'string' && row.imagePath.trim()
            ? row.imagePath.trim()
            : null,
        productIds,
      }
    })
    .filter((s): s is ShopByStyleItem => Boolean(s))
}

function normalizeBeautyGuides(raw: unknown): BeautyGuideItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map((item): BeautyGuideItem | null => {
      if (!item || typeof item !== 'object') return null
      const row = item as Record<string, unknown>
      const id =
        typeof row.id === 'string' && row.id.trim()
          ? row.id.trim()
          : createEmptyBeautyGuide().id
      const publishedAt =
        typeof row.publishedAt === 'string' && row.publishedAt.trim()
          ? row.publishedAt.trim()
          : new Date().toISOString().slice(0, 10)
      return {
        id,
        headline: typeof row.headline === 'string' ? row.headline.trim() : '',
        imagePath:
          typeof row.imagePath === 'string' && row.imagePath.trim()
            ? row.imagePath.trim()
            : null,
        publishedAt,
        details: typeof row.details === 'string' ? row.details.trim() : '',
      }
    })
    .filter((g): g is BeautyGuideItem => Boolean(g))
}

function normalizeCustomerTalk(raw: unknown): CustomerTalkSettings {
  const base = createDefaultCustomerTalk()
  if (!raw || typeof raw !== 'object') return base
  const row = raw as Record<string, unknown>
  const whatsapp = typeof row.whatsapp === 'string' ? row.whatsapp.trim() : ''
  const phone = typeof row.phone === 'string' ? row.phone.trim() : ''
  const messenger = typeof row.messenger === 'string' ? row.messenger.trim() : ''
  return {
    enabled: row.enabled !== false,
    whatsapp,
    phone,
    messenger,
  }
}

function defaults(orgId: string): HomepageSettings {
  return {
    id: null,
    organizationId: orgId,
    categoriesEnabled: true,
    categoriesTitle: 'Categories',
    categoryIds: [],
    bestSellingEnabled: true,
    bestSellingTitle: 'Best Selling Products',
    bestSellingDescription: 'Customer Favorites, Trusted by Thousands.',
    bestSellingProductIds: [],
    newArrivalsEnabled: true,
    newArrivalsTitle: 'New Arrivals',
    newArrivalsDescription: 'Fresh drops you will love.',
    newArrivalsProductIds: [],
    trendingEnabled: true,
    trendingTitle: 'Trending Now',
    trendingDescription: 'Most loved this week',
    trendingProductIds: [],
    featuredEnabled: true,
    featuredTitle: "This week's edit",
    featuredDescription: 'Four handpicked pieces, refreshed every week.',
    featuredProductIds: [],
    promoBannerEnabled: true,
    promoBanners: [],
    flashEnabled: false,
    flashTitle: 'Mahi Flash',
    flashSubtitle: 'Ends in',
    flashEndsAt: null,
    flashLinkUrl: '/shop',
    customSections: [],
    shopByStyleEnabled: false,
    shopByStyles: [],
    beautyGuideEnabled: false,
    beautyGuides: [],
    customerTalk: createDefaultCustomerTalk(),
    productBadgeDefinitions: DEFAULT_PRODUCT_BADGES.map((b) => ({ ...b })),
    productBadgeAssignments: {},
  }
}

function mapRow(row: RawRow): HomepageSettings {
  const productBadgeDefinitions = normalizeBadgeDefinitions(row.product_badge_definitions)
  const validIds = new Set(productBadgeDefinitions.map((b) => b.id))
  return {
    id: row.id,
    organizationId: row.organization_id,
    categoriesEnabled: row.categories_enabled !== false,
    categoriesTitle: row.categories_title?.trim() || 'Categories',
    categoryIds: Array.isArray(row.category_ids) ? row.category_ids.filter(Boolean) : [],
    bestSellingEnabled: row.best_selling_enabled !== false,
    bestSellingTitle: row.best_selling_title?.trim() || 'Best Selling Products',
    bestSellingDescription:
      row.best_selling_description?.trim() || 'Customer Favorites, Trusted by Thousands.',
    bestSellingProductIds: Array.isArray(row.best_selling_product_ids)
      ? row.best_selling_product_ids.filter(Boolean)
      : [],
    newArrivalsEnabled: row.new_arrivals_enabled !== false,
    newArrivalsTitle: row.new_arrivals_title?.trim() || 'New Arrivals',
    newArrivalsDescription:
      row.new_arrivals_description?.trim() || 'Fresh drops you will love.',
    newArrivalsProductIds: Array.isArray(row.new_arrivals_product_ids)
      ? row.new_arrivals_product_ids.filter(Boolean)
      : [],
    trendingEnabled: row.trending_enabled !== false,
    trendingTitle: row.trending_title?.trim() || 'Trending Now',
    trendingDescription: row.trending_description?.trim() || 'Most loved this week',
    trendingProductIds: Array.isArray(row.trending_product_ids)
      ? row.trending_product_ids.filter(Boolean)
      : [],
    featuredEnabled: row.featured_enabled !== false,
    featuredTitle: row.featured_title?.trim() || "This week's edit",
    featuredDescription:
      row.featured_description?.trim() || 'Four handpicked pieces, refreshed every week.',
    featuredProductIds: Array.isArray(row.featured_product_ids)
      ? row.featured_product_ids.filter(Boolean)
      : [],
    promoBannerEnabled: row.promo_banner_enabled !== false,
    promoBanners: normalizePromoBanners(row.promo_banners, {
      desktopPath: row.promo_banner_desktop_path,
      mobilePath: row.promo_banner_mobile_path,
      linkUrl: row.promo_banner_link_url,
      alt: row.promo_banner_alt,
    }),
    flashEnabled: row.flash_enabled === true,
    flashTitle: row.flash_title?.trim() || 'Mahi Flash',
    flashSubtitle: row.flash_subtitle?.trim() || 'Ends in',
    flashEndsAt: row.flash_ends_at?.trim() || null,
    flashLinkUrl: row.flash_link_url?.trim() || '/shop',
    customSections: normalizeCustomSections(row.custom_sections),
    shopByStyleEnabled: row.shop_by_style_enabled === true,
    shopByStyles: normalizeShopByStyles(row.shop_by_styles),
    beautyGuideEnabled: row.beauty_guide_enabled === true,
    beautyGuides: normalizeBeautyGuides(row.beauty_guides),
    customerTalk: normalizeCustomerTalk(row.customer_talk),
    productBadgeDefinitions,
    productBadgeAssignments: normalizeBadgeAssignments(
      row.product_badge_assignments,
      validIds,
    ),
  }
}

function toPublic(settings: HomepageSettings): PublicHomepageSettings {
  return {
    categoriesEnabled: settings.categoriesEnabled,
    categoriesTitle: settings.categoriesTitle,
    categoryIds: settings.categoryIds,
    bestSellingEnabled: settings.bestSellingEnabled,
    bestSellingTitle: settings.bestSellingTitle,
    bestSellingDescription: settings.bestSellingDescription,
    bestSellingProductIds: settings.bestSellingProductIds,
    newArrivalsEnabled: settings.newArrivalsEnabled,
    newArrivalsTitle: settings.newArrivalsTitle,
    newArrivalsDescription: settings.newArrivalsDescription,
    newArrivalsProductIds: settings.newArrivalsProductIds,
    trendingEnabled: settings.trendingEnabled,
    trendingTitle: settings.trendingTitle,
    trendingDescription: settings.trendingDescription,
    trendingProductIds: settings.trendingProductIds,
    featuredEnabled: settings.featuredEnabled,
    featuredTitle: settings.featuredTitle,
    featuredDescription: settings.featuredDescription,
    featuredProductIds: settings.featuredProductIds,
    promoBannerEnabled: settings.promoBannerEnabled,
    promoBanners: settings.promoBanners,
    flashEnabled: settings.flashEnabled,
    flashTitle: settings.flashTitle,
    flashSubtitle: settings.flashSubtitle,
    flashEndsAt: settings.flashEndsAt,
    flashLinkUrl: settings.flashLinkUrl,
    customSections: settings.customSections,
    shopByStyleEnabled: settings.shopByStyleEnabled,
    shopByStyles: settings.shopByStyles,
    beautyGuideEnabled: settings.beautyGuideEnabled,
    beautyGuides: settings.beautyGuides,
    customerTalk: settings.customerTalk,
    productBadgeDefinitions: settings.productBadgeDefinitions,
    productBadgeAssignments: settings.productBadgeAssignments,
  }
}

async function requireOrgId(): Promise<string> {
  const { data: auth } = await supabase.auth.getUser()
  const userId = auth.user?.id
  if (!userId) throw new Error('Not authenticated')

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('organization_id')
    .eq('id', userId)
    .maybeSingle()

  if (error) throw error
  if (!profile?.organization_id) throw new Error('Organization not found')
  return profile.organization_id
}

export async function getHomepageSettings(): Promise<HomepageSettings> {
  const orgId = await requireOrgId()
  const { data, error } = await db
    .from('website_homepage_settings')
    .select('*')
    .eq('organization_id', orgId)
    .maybeSingle()

  if (error) throw error
  if (!data) return defaults(orgId)
  return mapRow(data as RawRow)
}

export async function saveHomepageSettings(
  input: HomepageSettingsInput,
): Promise<HomepageSettings> {
  const orgId = await requireOrgId()
  const { data: auth } = await supabase.auth.getUser()
  const userId = auth.user?.id ?? null

  const productBadgeDefinitions = normalizeBadgeDefinitions(input.productBadgeDefinitions)
  const validIds = new Set(productBadgeDefinitions.map((b) => b.id))
  const productBadgeAssignments = normalizeBadgeAssignments(
    input.productBadgeAssignments,
    validIds,
  )

  const payload = {
    organization_id: orgId,
    categories_enabled: input.categoriesEnabled !== false,
    categories_title: input.categoriesTitle?.trim() || 'Categories',
    category_ids: input.categoryIds ?? [],
    best_selling_enabled: input.bestSellingEnabled !== false,
    best_selling_title: input.bestSellingTitle?.trim() || 'Best Selling Products',
    best_selling_description:
      input.bestSellingDescription?.trim() || 'Customer Favorites, Trusted by Thousands.',
    best_selling_product_ids: input.bestSellingProductIds ?? [],
    new_arrivals_enabled: input.newArrivalsEnabled !== false,
    new_arrivals_title: input.newArrivalsTitle?.trim() || 'New Arrivals',
    new_arrivals_description:
      input.newArrivalsDescription?.trim() || 'Fresh drops you will love.',
    new_arrivals_product_ids: input.newArrivalsProductIds ?? [],
    trending_enabled: input.trendingEnabled !== false,
    trending_title: input.trendingTitle?.trim() || 'Trending Now',
    trending_description: input.trendingDescription?.trim() || 'Most loved this week',
    trending_product_ids: input.trendingProductIds ?? [],
    featured_enabled: input.featuredEnabled !== false,
    featured_title: input.featuredTitle?.trim() || "This week's edit",
    featured_description:
      input.featuredDescription?.trim() || 'Four handpicked pieces, refreshed every week.',
    featured_product_ids: input.featuredProductIds ?? [],
    promo_banner_enabled: input.promoBannerEnabled !== false,
    promo_banners: normalizePromoBanners(input.promoBanners),
    flash_enabled: input.flashEnabled === true,
    flash_title: input.flashTitle?.trim() || 'Mahi Flash',
    flash_subtitle: input.flashSubtitle?.trim() || 'Ends in',
    flash_ends_at: input.flashEndsAt?.trim() || null,
    flash_link_url: input.flashLinkUrl?.trim() || '/shop',
    custom_sections: normalizeCustomSections(input.customSections),
    shop_by_style_enabled: input.shopByStyleEnabled === true,
    shop_by_styles: normalizeShopByStyles(input.shopByStyles),
    beauty_guide_enabled: input.beautyGuideEnabled === true,
    beauty_guides: normalizeBeautyGuides(input.beautyGuides),
    customer_talk: normalizeCustomerTalk(input.customerTalk),
    product_badge_definitions: productBadgeDefinitions,
    product_badge_assignments: productBadgeAssignments,
    updated_by: userId,
  }

  const { data: existing } = await db
    .from('website_homepage_settings')
    .select('id')
    .eq('organization_id', orgId)
    .maybeSingle()

  const write = async (body: Record<string, unknown>) => {
    if (existing?.id) {
      return db
        .from('website_homepage_settings')
        .update(body)
        .eq('id', existing.id)
        .select('*')
        .single()
    }
    return db
      .from('website_homepage_settings')
      .insert({ ...body, created_by: userId })
      .select('*')
      .single()
  }

  let result = await write(payload)
  if (
    result.error &&
    (String(result.error.message ?? '').includes('customer_talk') ||
      result.error.code === 'PGRST204')
  ) {
    const { customer_talk: _talk, ...withoutTalk } = payload
    result = await write(withoutTalk)
    if (!result.error && result.data) {
      return {
        ...mapRow(result.data as RawRow),
        customerTalk: normalizeCustomerTalk(input.customerTalk),
      }
    }
  }

  if (result.error) throw result.error
  return mapRow(result.data as RawRow)
}

const sharePublicSettings = createInflightRegistry<PublicHomepageSettings>()

/**
 * Public Homepage settings. Concurrent callers (bootstrap, HomePage, categories strip)
 * share one request while it is in flight; nothing is cached after it settles.
 */
export function fetchPublicHomepageSettings(): Promise<PublicHomepageSettings> {
  return sharePublicSettings('public', loadPublicHomepageSettingsFast)
}

const PUBLIC_HOMEPAGE_COLUMNS =
  'categories_enabled, categories_title, category_ids, best_selling_enabled, best_selling_title, best_selling_description, best_selling_product_ids, new_arrivals_enabled, new_arrivals_title, new_arrivals_description, new_arrivals_product_ids, trending_enabled, trending_title, trending_description, trending_product_ids, featured_enabled, featured_title, featured_description, featured_product_ids, promo_banner_enabled, promo_banners, promo_banner_desktop_path, promo_banner_mobile_path, promo_banner_link_url, promo_banner_alt, flash_enabled, flash_title, flash_subtitle, flash_ends_at, flash_link_url, custom_sections, shop_by_style_enabled, shop_by_styles, beauty_guide_enabled, beauty_guides, customer_talk, product_badge_definitions, product_badge_assignments, organization_id'

/**
 * Happy path in ONE request: the settings row scoped to the storefront org by slug
 * (no organizations lookup first). Anything unusual — no row yet, a missing column on an
 * older schema, an error — goes through the original path unchanged (defaults, legacy
 * columns, soft-fail).
 */
async function loadPublicHomepageSettingsFast(): Promise<PublicHomepageSettings> {
  try {
    const publicDb = storefrontSupabase as typeof db
    const { data, error } = await filterByStorefrontOrg(
      publicDb
        .from('website_homepage_settings')
        .select(`${PUBLIC_HOMEPAGE_COLUMNS}, ${STOREFRONT_ORG_EMBED}`),
    ).maybeSingle()
    if (!error && data) {
      const { organizations: _org, ...row } = data as RawRow & { organizations?: unknown }
      return toPublic(mapRow({ ...(row as RawRow), id: 'public' }))
    }
  } catch {
    /* fall through to the original path */
  }
  return loadPublicHomepageSettings()
}

async function loadPublicHomepageSettings(): Promise<PublicHomepageSettings> {
  const publicDb = storefrontSupabase as typeof db
  try {
    const orgId = await resolveStorefrontOrgId()
    const full = await publicDb
      .from('website_homepage_settings')
      .select(
        'categories_enabled, categories_title, category_ids, best_selling_enabled, best_selling_title, best_selling_description, best_selling_product_ids, new_arrivals_enabled, new_arrivals_title, new_arrivals_description, new_arrivals_product_ids, trending_enabled, trending_title, trending_description, trending_product_ids, featured_enabled, featured_title, featured_description, featured_product_ids, promo_banner_enabled, promo_banners, promo_banner_desktop_path, promo_banner_mobile_path, promo_banner_link_url, promo_banner_alt, flash_enabled, flash_title, flash_subtitle, flash_ends_at, flash_link_url, custom_sections, shop_by_style_enabled, shop_by_styles, beauty_guide_enabled, beauty_guides, customer_talk, product_badge_definitions, product_badge_assignments, organization_id',
      )
      .eq('organization_id', orgId)
      .maybeSingle()

    if (!full.error && full.data) {
      return toPublic(
        mapRow({ ...(full.data as RawRow), id: 'public', organization_id: orgId }),
      )
    }

    // customer_talk migration not applied yet
    const legacy = await publicDb
      .from('website_homepage_settings')
      .select(
        'categories_enabled, categories_title, category_ids, best_selling_enabled, best_selling_title, best_selling_description, best_selling_product_ids, new_arrivals_enabled, new_arrivals_title, new_arrivals_description, new_arrivals_product_ids, trending_enabled, trending_title, trending_description, trending_product_ids, featured_enabled, featured_title, featured_description, featured_product_ids, promo_banner_enabled, promo_banners, promo_banner_desktop_path, promo_banner_mobile_path, promo_banner_link_url, promo_banner_alt, flash_enabled, flash_title, flash_subtitle, flash_ends_at, flash_link_url, custom_sections, shop_by_style_enabled, shop_by_styles, beauty_guide_enabled, beauty_guides, product_badge_definitions, product_badge_assignments, organization_id',
      )
      .eq('organization_id', orgId)
      .maybeSingle()

    if (legacy.error || !legacy.data) return toPublic(defaults(orgId))
    return toPublic(
      mapRow({ ...(legacy.data as RawRow), id: 'public', organization_id: orgId }),
    )
  } catch {
    return toPublic(defaults('public'))
  }
}

export async function uploadShopByStyleImage(
  file: File,
  styleId = 'style',
): Promise<string> {
  const orgId = await requireOrgId()
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  if (!allowed.includes(file.type)) {
    throw new Error('Unsupported image format. Use JPEG, PNG, WebP or AVIF.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5MB.')
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'webp'
  const safeId = styleId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'style'
  const path = `${orgId}/shop-by-style/${safeId}/${Date.now()}.${ext}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
  })
  if (error) throw error
  return path
}

export async function uploadBeautyGuideImage(
  file: File,
  guideId = 'guide',
): Promise<string> {
  const orgId = await requireOrgId()
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  if (!allowed.includes(file.type)) {
    throw new Error('Unsupported image format. Use JPEG, PNG, WebP or AVIF.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5MB.')
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'webp'
  const safeId = guideId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'guide'
  const path = `${orgId}/beauty-guide/${safeId}/${Date.now()}.${ext}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
  })
  if (error) throw error
  return path
}

export async function uploadPromoBannerImage(
  file: File,
  kind: 'desktop' | 'mobile' = 'desktop',
  bannerId = 'banner',
): Promise<string> {
  const orgId = await requireOrgId()
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  if (!allowed.includes(file.type)) {
    throw new Error('Unsupported image format. Use JPEG, PNG, WebP or AVIF.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5MB.')
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'webp'
  const safeId = bannerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'banner'
  const path = `${orgId}/promo-banner/${safeId}/${kind}-${Date.now()}.${ext}`

  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
  })
  if (error) throw error
  return path
}

export async function removePromoBannerImage(path: string): Promise<void> {
  if (!path || path.startsWith('http')) return
  await supabase.storage.from(BUCKET).remove([path])
}

export { resolveWebsiteMediaUrl }
