import type { StorefrontCategorySlug } from '@/lib/constants'
import { ECOMMERCE_STORE_ID, ECOMMERCE_STORE_NAME } from '@/lib/constants'
import { PRODUCT_PLACEHOLDER } from '@/lib/images/image-utils'
import type { CatalogProductRow } from '../repositories/storefront-catalog.repository'
import { resolveCatalogImageUrls } from '../repositories/storefront-catalog.repository'
import type { StorefrontProduct } from '../storefront.types'
import { createProductSlug } from './product-slug'

const CATEGORY_SLUG_MAP: Record<string, StorefrontCategorySlug> = {
  dress: 'dress',
  dresses: 'dress',
  kurti: 'kurti',
  kurtis: 'kurti',
  'tops-tunic': 'tops-tunic',
  tops: 'tops-tunic',
  tunic: 'tops-tunic',
  'co-ord-set': 'co-ord-set',
  coord: 'co-ord-set',
  accessories: 'accessories',
  cosmetic: 'accessories',
  cosmetics: 'accessories',
  shoes: 'accessories',
  bags: 'accessories',
  'new-arrival': 'new-arrival',
}

function resolveCategorySlug(row: CatalogProductRow): StorefrontCategorySlug {
  const code = row.category?.code?.toLowerCase()
  const name = row.category?.name?.toLowerCase()
  if (code && CATEGORY_SLUG_MAP[code]) return CATEGORY_SLUG_MAP[code]
  if (name) {
    for (const [key, slug] of Object.entries(CATEGORY_SLUG_MAP)) {
      if (name.includes(key)) return slug
    }
  }
  return 'new-arrival'
}

function buildVariantOptions(
  row: CatalogProductRow,
  imageUrlByPath: Map<string, string>,
) {
  const sizes = new Set<string>()
  const colors = new Set<string>()
  for (const v of row.variants) {
    for (const ov of v.optionValues) {
      const opt = ov.option.toLowerCase()
      if (opt.includes('size') || opt.includes('volume')) sizes.add(ov.value)
      if (opt.includes('color') || opt.includes('shade')) colors.add(ov.value)
    }
  }
  return {
    sizes: [...sizes],
    colors: [...colors],
    variants: row.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      label: v.name ?? v.sku,
      sellingPrice: v.selling_price,
      stock: v.stockQty,
      optionValues: v.optionValues,
      image: v.imagePath ? imageUrlByPath.get(v.imagePath) ?? null : null,
    })),
  }
}

function toFilterSlug(value: string | null | undefined): string | null {
  if (!value) return null
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || null
}

export async function mapCatalogToStorefront(row: CatalogProductRow): Promise<StorefrontProduct> {
  const sku = row.base_sku ?? row.variants[0]?.sku ?? row.id.slice(0, 8)
  const slug = createProductSlug(row.name, sku)
  const category = resolveCategorySlug(row)
  const stock = row.totalStock
  const sellingPrice = row.has_variants
    ? row.variants[0]?.selling_price ?? row.selling_price
    : row.selling_price

  const productPaths = row.productImagePaths.length
    ? row.productImagePaths
    : row.galleryPaths.length
      ? row.galleryPaths
      : row.coverPath
        ? [row.coverPath]
        : []
  const variantPaths = row.variants.map((v) => v.imagePath).filter((p): p is string => Boolean(p))
  const uniquePaths = [...new Set([...productPaths, ...variantPaths])]
  const resolvedPairs = await Promise.all(
    uniquePaths.map(async (path) => {
      const [url] = await resolveCatalogImageUrls([path])
      return [path, url] as const
    }),
  )
  const imageUrlByPath = new Map<string, string>()
  for (const [path, url] of resolvedPairs) {
    if (url) imageUrlByPath.set(path, url)
  }

  const imageUrls = productPaths
    .map((path) => imageUrlByPath.get(path))
    .filter((url): url is string => Boolean(url))

  // DB images only. Missing media uses the brand placeholder — never local demo PNGs.
  const coverImage = imageUrls[0] ?? PRODUCT_PLACEHOLDER
  const hoverImage = imageUrls[1] ?? coverImage
  const gallery = imageUrls.length > 0 ? imageUrls : [PRODUCT_PLACEHOLDER]

  const variantMeta = buildVariantOptions(row, imageUrlByPath)
  const createdAt = row.created_at
  const isRecent = Date.now() - new Date(createdAt).getTime() < 1000 * 60 * 60 * 24 * 30

  return {
    id: row.id,
    name: row.name,
    sku,
    price: sellingPrice,
    stock,
    store_id: ECOMMERCE_STORE_ID,
    store_name: ECOMMERCE_STORE_NAME,
    status: !row.is_active ? 'inactive' : stock > 0 ? 'active' : 'out_of_stock',
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: null,
    slug,
    category,
    // Keep real DB category name for cards (avoid fake “New Arrival” labels).
    catalogCategory: row.category?.name?.trim() || '',
    // Include DB category/subcategory slugs so mega-menu links
    // (/shop?category=<slug>) match products via the tag filter.
    tags: [
      ...new Set(
        [
          category,
          row.brand?.name ?? '',
          toFilterSlug(row.category?.name),
          toFilterSlug(row.category?.code),
          toFilterSlug(row.subcategory?.name),
        ].filter((tag): tag is string => Boolean(tag)),
      ),
    ],
    style: 'casual' as const,
    description: row.description?.trim() || '',
    image: coverImage,
    hoverImage,
    gallery,
    alt: row.name,
    isNew: isRecent,
    isTrending: false,
    isFeatured: row.published_at != null,
    isBestSeller: false,
    isLimited: false,
    onSale: false,
    displayPrice: sellingPrice,
    rating: 0,
    reviewCount: 0,
    unit: row.unit,
    catalogVariants: variantMeta.variants,
    catalogSizes: variantMeta.sizes,
    catalogColors: variantMeta.colors,
    hasVariants: row.has_variants,
  }
}
