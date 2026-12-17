import type { StorefrontCategorySlug } from '@/lib/constants'
import { ECOMMERCE_STORE_ID, ECOMMERCE_STORE_NAME } from '@/lib/constants'
import { PRODUCT_PLACEHOLDER } from '@/lib/images/image-utils'
import type { CatalogProductRow } from '../repositories/storefront-catalog.repository'
import {
  resolveStorefrontCoverMedia,
  resolveStorefrontImageUrlMap,
} from '../repositories/storefront-catalog.repository'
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

function collectVariantMeta(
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
      compareAtPrice:
        v.compare_at_price != null && Number(v.compare_at_price) > Number(v.selling_price)
          ? Number(v.compare_at_price)
          : null,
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

function pathsForRow(row: CatalogProductRow): string[] {
  const productPaths = row.productImagePaths.length
    ? row.productImagePaths
    : row.galleryPaths.length
      ? row.galleryPaths
      : row.coverPath
        ? [row.coverPath]
        : []
  const variantPaths = row.variants
    .map((v) => v.imagePath)
    .filter((p): p is string => Boolean(p))
  return [...productPaths, ...variantPaths]
}

function mapRowWithUrls(
  row: CatalogProductRow,
  imageUrlByPath: Map<string, string>,
  premiumByPath: Map<string, string>,
  coverSrcSet: string | null,
): StorefrontProduct {
  const sku = row.base_sku ?? row.variants[0]?.sku ?? row.id.slice(0, 8)
  const slug = createProductSlug(row.name, sku)
  const category = resolveCategorySlug(row)
  const stock = row.totalStock
  const pricedVariants = [...row.variants].sort(
    (a, b) => Number(a.selling_price) - Number(b.selling_price),
  )
  const primaryVariant = pricedVariants[0]
  const sellingPrice = primaryVariant?.selling_price ?? row.selling_price
  const compareAt =
    primaryVariant?.compare_at_price != null &&
    Number(primaryVariant.compare_at_price) > Number(sellingPrice)
      ? Number(primaryVariant.compare_at_price)
      : row.compare_at_price != null && Number(row.compare_at_price) > Number(sellingPrice)
        ? Number(row.compare_at_price)
        : null
  const onSale = compareAt != null && compareAt > Number(sellingPrice)

  const productPaths = row.productImagePaths.length
    ? row.productImagePaths
    : row.galleryPaths.length
      ? row.galleryPaths
      : row.coverPath
        ? [row.coverPath]
        : []

  const imageUrls = productPaths
    .map((path) => imageUrlByPath.get(path))
    .filter((url): url is string => Boolean(url))
  const premiumUrls = productPaths
    .map((path) => premiumByPath.get(path) ?? imageUrlByPath.get(path))
    .filter((url): url is string => Boolean(url))

  const coverImage = imageUrls[0] ?? PRODUCT_PLACEHOLDER
  const hoverImage = imageUrls[1] ?? coverImage
  const gallery = imageUrls.length > 0 ? imageUrls : [PRODUCT_PLACEHOLDER]
  const galleryPremium = premiumUrls.length > 0 ? premiumUrls : gallery
  const variantMeta = collectVariantMeta(row, imageUrlByPath)
  const createdAt = row.created_at
  const isRecent =
    Date.now() - new Date(createdAt).getTime() < 1000 * 60 * 60 * 24 * 30

  return {
    id: row.id,
    name: row.name,
    sku,
    price: onSale && compareAt != null ? compareAt : Number(sellingPrice),
    stock,
    store_id: ECOMMERCE_STORE_ID,
    store_name: ECOMMERCE_STORE_NAME,
    status: !row.is_active ? 'inactive' : stock > 0 ? 'active' : 'out_of_stock',
    lifecycleStatus: row.status ?? 'active',
    isPublicVisible: row.is_public_visible !== false,
    publishedAt: row.published_at,
    created_at: createdAt,
    updated_at: row.updated_at,
    deleted_at: null,
    slug,
    category,
    catalogCategory: row.category?.name?.trim() || '',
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
    imageSrcSet: coverSrcSet,
    imagePremium: galleryPremium[0] ?? coverImage,
    hoverImage,
    gallery,
    galleryPremium,
    alt: row.name,
    isNew: isRecent,
    isTrending: false,
    isFeatured: row.published_at != null,
    isBestSeller: false,
    isLimited: false,
    onSale,
    salePrice: onSale ? Number(sellingPrice) : undefined,
    displayPrice: Number(sellingPrice),
    rating: 0,
    reviewCount: 0,
    unit: row.unit,
    catalogVariants: variantMeta.variants,
    catalogSizes: variantMeta.sizes,
    catalogColors: variantMeta.colors,
    hasVariants: row.has_variants,
  }
}

async function resolveMapsForRows(rows: CatalogProductRow[]) {
  const allPaths = rows.flatMap(pathsForRow)
  const [cardMap, premiumMap] = await Promise.all([
    resolveStorefrontImageUrlMap(allPaths, 'card'),
    resolveStorefrontImageUrlMap(allPaths, 'premium'),
  ])
  const coverSrcSets = new Map<string, string | null>()
  await Promise.all(
    rows.map(async (row) => {
      const coverPath =
        row.coverPath ||
        row.productImagePaths[0] ||
        row.galleryPaths[0] ||
        null
      if (!coverPath || coverSrcSets.has(row.id)) return
      const media = await resolveStorefrontCoverMedia(coverPath, row.coverDerivatives)
      coverSrcSets.set(row.id, media.srcSet)
    }),
  )
  return { cardMap, premiumMap, coverSrcSets }
}

export async function mapCatalogToStorefront(
  row: CatalogProductRow,
): Promise<StorefrontProduct> {
  const { cardMap, premiumMap, coverSrcSets } = await resolveMapsForRows([row])
  return mapRowWithUrls(row, cardMap, premiumMap, coverSrcSets.get(row.id) ?? null)
}

/**
 * Same mapping as mapCatalogRowsToStorefront but with no signed URLs yet (placeholder
 * images). Stock, price, variants and eligibility inputs are identical — only the image
 * fields differ until the images are signed.
 */
export function mapCatalogRowWithoutImages(row: CatalogProductRow): StorefrontProduct {
  return mapRowWithUrls(row, new Map(), new Map(), null)
}

/** Image paths the full mapping signs for a row (gallery + variant images). */
export function catalogRowImagePaths(row: CatalogProductRow): string[] {
  return pathsForRow(row)
}

/** Map many rows with one batched signed-URL resolve (cached ~50 min). */
export async function mapCatalogRowsToStorefront(
  rows: CatalogProductRow[],
): Promise<StorefrontProduct[]> {
  const { cardMap, premiumMap, coverSrcSets } = await resolveMapsForRows(rows)
  return rows.map((row) =>
    mapRowWithUrls(row, cardMap, premiumMap, coverSrcSets.get(row.id) ?? null),
  )
}
