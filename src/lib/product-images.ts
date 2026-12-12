import { PRODUCT_PLACEHOLDER } from '@/lib/images/image-utils'
import { DEFAULT_PRODUCT_IMAGE } from '@/lib/images/product-image-utils'

export const FALLBACK_PRODUCT_IMAGE = DEFAULT_PRODUCT_IMAGE

/** Placeholder-only pools — real product/category media comes from DB. */
const ph = PRODUCT_PLACEHOLDER

export const CATEGORY_IMAGE_POOLS = {
  dress: [ph, ph, ph, ph, ph, ph, ph, ph],
  'co-ord-set': [ph, ph, ph, ph],
  kurti: [ph, ph, ph, ph],
  'tops-tunic': [ph, ph, ph, ph],
  accessories: [ph, ph, ph, ph],
  shoes: [ph, ph, ph],
  bags: [ph, ph, ph],
  lifestyle: [ph, ph, ph],
} as const

export const HERO_SLIDES = [
  {
    image: ph,
    alt: 'Beauty fashion and lifestyle editorial',
    headline: ['Everyday', 'Glamour'],
    badgeTop: 'Beauty · Fashion · Lifestyle',
    badgeBottom: 'Glamourous by Mahi',
    subtitle:
      'Authentic cosmetics, trendy fashion and premium lifestyle products — সবকিছু এক জায়গায়.',
    accentLabel: 'Shop the edit',
  },
  {
    image: ph,
    alt: 'Premium beauty and fashion collection',
    headline: ['New', 'Arrivals'],
    badgeTop: 'Just Dropped',
    badgeBottom: 'Weekly curated edit',
    subtitle:
      'Fresh beauty essentials and fashion picks selected for modern women across Bangladesh.',
    accentLabel: 'Explore new',
  },
  {
    image: ph,
    alt: 'Festive dress and beauty styling',
    headline: ['Festive', 'Edit'],
    badgeTop: 'Occasion Ready',
    badgeBottom: 'Dress · Makeup · Accessories',
    subtitle:
      'Statement dresses, soft glam makeup and finishing accessories for your next celebration.',
    accentLabel: 'Shop festive',
  },
] as const

export type HeroSlide = (typeof HERO_SLIDES)[number]

export const INSTAGRAM_IMAGES = [ph, ph, ph, ph, ph, ph, ph, ph] as const

export interface ProductImageMeta {
  main: string
  hover: string
  gallery: string[]
  alt: string
}

export function getImagesForCategory(
  _category: keyof typeof CATEGORY_IMAGE_POOLS,
  _sku: string,
  name: string,
): ProductImageMeta {
  return {
    main: PRODUCT_PLACEHOLDER,
    hover: PRODUCT_PLACEHOLDER,
    gallery: [PRODUCT_PLACEHOLDER],
    alt: name,
  }
}

export function getProductImageMeta(
  sku: string,
  name: string,
  category: keyof typeof CATEGORY_IMAGE_POOLS = 'dress',
): ProductImageMeta {
  return getImagesForCategory(category, sku, name)
}

/** @deprecated use CATEGORY_IMAGE_POOLS */
export const PRODUCT_IMAGES = {
  dress1: CATEGORY_IMAGE_POOLS.dress[0],
  hero1: HERO_SLIDES[0].image,
  hero2: HERO_SLIDES[1].image,
  lifestyle1: CATEGORY_IMAGE_POOLS.lifestyle[0],
} as const
