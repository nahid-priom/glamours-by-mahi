import type { ResolvedProductBadge } from '@/features/website-settings/types/homepage.types'
import type { StorefrontProduct } from '../storefront.types'
import {
  getDisplayCategory,
  getDisplayName,
  getDisplayPrice,
  getDisplayRating,
  getDisplayReviewCount,
} from '../utils/product-display'

export interface BadgeItem {
  label: string
  className?: string
  style?: { backgroundColor: string; color: string }
}

export function getCardProductName(product: StorefrontProduct): string {
  return getDisplayName(product)
}

export function getCardCategory(product: StorefrontProduct): string {
  return getDisplayCategory(product).toUpperCase()
}

export function getCardPrice(product: StorefrontProduct): number {
  return getDisplayPrice(product)
}

/** Only POS-assigned badges — never auto HOT/NEW. */
export function buildBadges(
  _product: StorefrontProduct,
  _discount: number,
  assignedBadges: ResolvedProductBadge[] = [],
): BadgeItem[] {
  return assignedBadges.slice(0, 2).map((badge) => ({
    label: badge.label,
    style: {
      backgroundColor: badge.bgColor,
      color: badge.textColor,
    },
  }))
}

export function getProductDiscount(product: StorefrontProduct): number {
  const regular = Number(product.price)
  const sale = Number(product.salePrice)
  if (!product.onSale || !Number.isFinite(regular) || !Number.isFinite(sale)) return 0
  if (regular <= 0 || sale <= 0 || regular <= sale) return 0
  const discount = Math.round(((regular - sale) / regular) * 100)
  return discount > 0 && discount < 100 ? discount : 0
}

export function showStockPill(_product: StorefrontProduct): boolean {
  return false
}

export function getCardRating(product: StorefrontProduct): number {
  return getDisplayRating(product)
}

export function getCardReviewCount(product: StorefrontProduct): number {
  return getDisplayReviewCount(product)
}
