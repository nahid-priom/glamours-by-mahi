export type ProductBadgeDefinition = {
  id: string
  label: string
  bgColor: string
  textColor: string
  locked?: boolean
}

export type PromoBannerItem = {
  id: string
  desktopPath: string | null
  mobilePath: string | null
  linkUrl: string
  alt: string
}

export type CustomHomepageSection = {
  id: string
  enabled: boolean
  title: string
  description: string
  categoryId: string | null
  categoryName: string | null
  categorySlug: string | null
  productIds: string[]
}

export type ShopByStyleItem = {
  id: string
  name: string
  imagePath: string | null
  productIds: string[]
}

export type BeautyGuideItem = {
  id: string
  headline: string
  imagePath: string | null
  publishedAt: string
  details: string
}

/** Floating Customer Talk FAB — WhatsApp / Phone / Messenger. */
export type CustomerTalkSettings = {
  enabled: boolean
  whatsapp: string
  phone: string
  messenger: string
}

export type HomepageSettings = {
  id: string | null
  organizationId: string
  categoriesEnabled: boolean
  categoriesTitle: string
  categoryIds: string[]
  bestSellingEnabled: boolean
  bestSellingTitle: string
  bestSellingDescription: string
  bestSellingProductIds: string[]
  newArrivalsEnabled: boolean
  newArrivalsTitle: string
  newArrivalsDescription: string
  newArrivalsProductIds: string[]
  trendingEnabled: boolean
  trendingTitle: string
  trendingDescription: string
  trendingProductIds: string[]
  featuredEnabled: boolean
  featuredTitle: string
  featuredDescription: string
  featuredProductIds: string[]
  promoBannerEnabled: boolean
  promoBanners: PromoBannerItem[]
  flashEnabled: boolean
  flashTitle: string
  flashSubtitle: string
  flashEndsAt: string | null
  flashLinkUrl: string
  customSections: CustomHomepageSection[]
  shopByStyleEnabled: boolean
  shopByStyles: ShopByStyleItem[]
  beautyGuideEnabled: boolean
  beautyGuides: BeautyGuideItem[]
  customerTalk: CustomerTalkSettings
  productBadgeDefinitions: ProductBadgeDefinition[]
  productBadgeAssignments: Record<string, string[]>
}

export type HomepageSettingsInput = {
  categoriesEnabled: boolean
  categoriesTitle: string
  categoryIds: string[]
  bestSellingEnabled: boolean
  bestSellingTitle: string
  bestSellingDescription: string
  bestSellingProductIds: string[]
  newArrivalsEnabled: boolean
  newArrivalsTitle: string
  newArrivalsDescription: string
  newArrivalsProductIds: string[]
  trendingEnabled: boolean
  trendingTitle: string
  trendingDescription: string
  trendingProductIds: string[]
  featuredEnabled: boolean
  featuredTitle: string
  featuredDescription: string
  featuredProductIds: string[]
  promoBannerEnabled: boolean
  promoBanners: PromoBannerItem[]
  flashEnabled: boolean
  flashTitle: string
  flashSubtitle: string
  flashEndsAt: string | null
  flashLinkUrl: string
  customSections: CustomHomepageSection[]
  shopByStyleEnabled: boolean
  shopByStyles: ShopByStyleItem[]
  beautyGuideEnabled: boolean
  beautyGuides: BeautyGuideItem[]
  customerTalk: CustomerTalkSettings
  productBadgeDefinitions: ProductBadgeDefinition[]
  productBadgeAssignments: Record<string, string[]>
}

export type PublicHomepageSettings = {
  categoriesEnabled: boolean
  categoriesTitle: string
  categoryIds: string[]
  bestSellingEnabled: boolean
  bestSellingTitle: string
  bestSellingDescription: string
  bestSellingProductIds: string[]
  newArrivalsEnabled: boolean
  newArrivalsTitle: string
  newArrivalsDescription: string
  newArrivalsProductIds: string[]
  trendingEnabled: boolean
  trendingTitle: string
  trendingDescription: string
  trendingProductIds: string[]
  featuredEnabled: boolean
  featuredTitle: string
  featuredDescription: string
  featuredProductIds: string[]
  promoBannerEnabled: boolean
  promoBanners: PromoBannerItem[]
  flashEnabled: boolean
  flashTitle: string
  flashSubtitle: string
  flashEndsAt: string | null
  flashLinkUrl: string
  customSections: CustomHomepageSection[]
  shopByStyleEnabled: boolean
  shopByStyles: ShopByStyleItem[]
  beautyGuideEnabled: boolean
  beautyGuides: BeautyGuideItem[]
  customerTalk: CustomerTalkSettings
  productBadgeDefinitions: ProductBadgeDefinition[]
  productBadgeAssignments: Record<string, string[]>
}

export type ResolvedProductBadge = {
  id: string
  label: string
  bgColor: string
  textColor: string
}

export const MAX_PROMO_BANNERS = 3

function newId(prefix: string) {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function createEmptyPromoBanner(): PromoBannerItem {
  return {
    id: newId('promo'),
    desktopPath: null,
    mobilePath: null,
    linkUrl: '/shop',
    alt: 'Promotional banner',
  }
}

export function createEmptyCustomSection(): CustomHomepageSection {
  return {
    id: newId('custom'),
    enabled: true,
    title: 'Custom section',
    description: '',
    categoryId: null,
    categoryName: null,
    categorySlug: null,
    productIds: [],
  }
}

export function createEmptyShopByStyle(): ShopByStyleItem {
  return {
    id: newId('style'),
    name: '',
    imagePath: null,
    productIds: [],
  }
}

export function createEmptyBeautyGuide(): BeautyGuideItem {
  return {
    id: newId('guide'),
    headline: '',
    imagePath: null,
    publishedAt: new Date().toISOString().slice(0, 10),
    details: '',
  }
}

export function createDefaultCustomerTalk(): CustomerTalkSettings {
  return {
    enabled: true,
    whatsapp: '',
    phone: '',
    messenger: '',
  }
}
