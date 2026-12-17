import type { Product } from '@/types'
import type { StorefrontCategorySlug } from '@/lib/constants'
import type { StyleTag } from '@/lib/fashion-catalog'
import type { Order } from '@/types'

export interface StorefrontProduct extends Product {
  slug: string
  category: StorefrontCategorySlug
  catalogCategory: string
  /** DB products.status (draft/active/inactive). UI `status` remains availability. */
  lifecycleStatus?: string | null
  /** DB products.is_public_visible — undefined means treated as visible. */
  isPublicVisible?: boolean
  /** DB products.published_at — null means not publication-eligible. */
  publishedAt?: string | null
  tags: string[]
  style: StyleTag
  description: string
  image: string
  /** Responsive transform candidates for cover (thumb/card/premium). */
  imageSrcSet?: string | null
  /** Premium-width cover for PDP main view. */
  imagePremium?: string | null
  hoverImage: string
  /**
   * Set while the cover image is still being signed: the card renders now with its
   * placeholder and the image fields are filled in when signing completes.
   */
  pendingImagePath?: string
  /** Rating not loaded yet; the pending-image hydrator fills it in. */
  pendingRating?: boolean
  gallery: string[]
  /** Premium-width gallery (same order as gallery) for PDP. */
  galleryPremium?: string[]
  alt: string
  isNew: boolean
  isTrending: boolean
  isFeatured: boolean
  isBestSeller: boolean
  isLimited: boolean
  onSale: boolean
  salePrice?: number
  displayPrice: number
  rating: number
  reviewCount: number
  unit?: string
  /** Real Supabase variant data (when loaded from catalog) */
  hasVariants?: boolean
  catalogSizes?: string[]
  catalogColors?: string[]
  catalogVariants?: Array<{
    id: string
    sku: string
    label: string
    sellingPrice: number
    /** Regular/list price when this variant is on website sale. */
    compareAtPrice?: number | null
    stock: number
    optionValues: Array<{ option: string; value: string }>
    /** Resolved variant-specific image URL when available */
    image?: string | null
  }>
}

export interface CartItem {
  productId: string
  /** Required for Supabase checkout — product_variants.id */
  variantId?: string
  slug: string
  name: string
  sku: string
  price: number
  quantity: number
  image: string
  alt: string
  maxStock: number
  size?: string
  color?: string
  /** Snapshot of the chosen option values, e.g. [{ option: 'Size', value: 'M' }] */
  selectedOptions?: Array<{ option: string; value: string }>
  /** Human label like "Size: M • Color: Pink" */
  variantLabel?: string
  /** Set when added before the image was signed; `image` is the placeholder until then. */
  pendingImagePath?: string
}

export interface CartState {
  items: CartItem[]
  updatedAt: string
}

export interface CheckoutInput {
  customer_name: string
  phone: string
  email?: string
  address: string
  district: string
  delivery_area: string
  notes?: string
}

export interface CheckoutResult {
  orderIds: string[]
  primaryOrderId: string
  primaryOrderNumber: string
  invoiceId: string
  invoiceNo: string
  publicShareToken?: string
  fraudLevel: string
  fraudScore: number
  totalCod: number
  deliveryCharge: number
}

export interface AccountSession {
  phone: string
  name: string
  email?: string
  address?: string
  district?: string
}

export type StorefrontCollection =
  | 'best-selling'
  | 'new-arrivals'
  | 'trending'
  | 'featured'

export interface StorefrontFilters {
  search?: string
  /** Real catalog category slug, or `all`. */
  category?: StorefrontCategorySlug | string | 'all'
  /**
   * Explicit set of category/subcategory slugs to match (self + active
   * descendants). Used by the DB-driven category route so a parent category
   * includes its children. Takes precedence over `category` when present.
   */
  categorySlugs?: string[]
  /**
   * Real catalog category UUID for server-side RPC filtering
   * (`get_storefront_catalog_page.p_category_id`). Prefer this over
   * `categorySlugs` when available so Shop/POS-style page loads stay fast.
   */
  categoryId?: string | null
  /** Homepage curated sections — View All shows only those products. */
  collection?: StorefrontCollection | null
  /** Shop by Style card id — shows products selected for that style. */
  styleId?: string | null
  brand?: string
  style?: StyleTag | 'all'
  sort?: 'newest' | 'price-asc' | 'price-desc' | 'popular'
  onSale?: boolean
  minPrice?: number
  maxPrice?: number
  page?: number
  pageSize?: number
}

export interface StorefrontListResult {
  products: StorefrontProduct[]
  total: number
  page: number
  pageSize: number
  hasMore: boolean
}

export interface OrderTrackingInfo {
  orders: Order[]
  timeline: { status: string; date: string; done: boolean }[]
}

export interface WishlistItem {
  productId: string
  slug: string
  addedAt: string
}

export type ProductCardVariant = 'default' | 'large' | 'compact' | 'editorial'
