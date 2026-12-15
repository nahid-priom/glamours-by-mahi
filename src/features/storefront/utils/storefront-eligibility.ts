/**
 * Central storefront product eligibility (V7).
 *
 * PublicationEligible = Active lifecycle + existing public visibility rules
 * ListingEligible     = PublicationEligible + HQ saleable stock available
 *
 * Homepage New Arrivals / Trending / Featured / custom use ListingEligible
 * (HQ stock required). Best Selling manual pins use BestSellingEligible so
 * HQ OOS products still appear as Currently Unavailable; auto fill stays
 * HQ in-stock.
 *
 * `isCurrentlyUnavailable` is for PDP / card copy when publication-eligible
 * with zero HQ stock.
 *
 * Keep these helpers as the single client-side source of truth. Server RPC
 * `get_storefront_catalog_page` remains authoritative for Shop listing pages.
 */

import type { CatalogProductRow } from '../repositories/storefront-catalog.repository'
import type { StorefrontProduct } from '../storefront.types'

export type EligibilityMode = 'publication' | 'listing'

function normalizeLifecycleStatus(status: string | null | undefined): string {
  return (status ?? 'active').trim().toLowerCase() || 'active'
}

/** Matches RPC: coalesce(status,'active') = 'active'. */
export function isActiveLifecycleStatus(status: string | null | undefined): boolean {
  return normalizeLifecycleStatus(status) === 'active'
}

export function hasSaleableStock(product: {
  stock?: number
  catalogVariants?: Array<{ stock: number }> | null
}): boolean {
  if (product.catalogVariants?.length) {
    return product.catalogVariants.some((variant) => Number(variant.stock ?? 0) > 0)
  }
  return Number(product.stock ?? 0) > 0
}

export function hasCatalogSaleableStock(row: CatalogProductRow): boolean {
  if (row.variants.length > 0) {
    return row.variants.some((variant) => Number(variant.stockQty ?? 0) > 0)
  }
  return Number(row.totalStock ?? 0) > 0
}

/**
 * Publication eligibility from catalog row (pre-map).
 * Aligns with get_storefront_catalog_page publication gates (stock excluded).
 */
export function isCatalogPublicationEligible(row: CatalogProductRow): boolean {
  if (!row.is_active) return false
  if (row.is_public_visible === false) return false
  if (!isActiveLifecycleStatus(row.status)) return false
  if (!row.published_at) return false
  if (Number(row.selling_price ?? 0) <= 0) return false
  return true
}

export function isCatalogListingEligible(row: CatalogProductRow): boolean {
  return isCatalogPublicationEligible(row) && hasCatalogSaleableStock(row)
}

/**
 * Publication eligibility for mapped storefront products.
 * `lifecycleStatus` is the DB products.status; UI `status` remains availability.
 */
export function isPublicationEligible(product: StorefrontProduct): boolean {
  if (product.status === 'inactive') return false
  // Undefined lifecycle/published fields = trusted path (e.g. catalog RPC items).
  if (
    product.lifecycleStatus != null &&
    !isActiveLifecycleStatus(product.lifecycleStatus)
  ) {
    return false
  }
  if (product.isPublicVisible === false) return false
  if (product.publishedAt === null) return false
  if ((product.displayPrice ?? 0) <= 0) return false
  return true
}

export function isListingEligible(product: StorefrontProduct): boolean {
  return isPublicationEligible(product) && hasSaleableStock(product)
}

/**
 * Publication-eligible regardless of HQ stock (PDP / card unavailable state).
 * Homepage section composition uses `isListingEligible` instead.
 */
export function isBestSellingEligible(product: StorefrontProduct): boolean {
  return isPublicationEligible(product)
}

export function filterByEligibilityMode(
  products: StorefrontProduct[],
  mode: EligibilityMode,
): StorefrontProduct[] {
  return mode === 'publication'
    ? products.filter(isPublicationEligible)
    : products.filter(isListingEligible)
}

export function isCurrentlyUnavailable(product: StorefrontProduct): boolean {
  return isPublicationEligible(product) && !hasSaleableStock(product)
}
