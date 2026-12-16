import { describe, expect, it } from 'vitest'
import type { StorefrontProduct } from '../storefront.types'
import {
  isBestSellingEligible,
  isCurrentlyUnavailable,
  isListingEligible,
  isPublicationEligible,
} from './storefront-eligibility'

function baseProduct(
  overrides: Partial<StorefrontProduct> = {},
): StorefrontProduct {
  return {
    id: 'p1',
    name: 'Test',
    sku: 'SKU-1',
    price: 500,
    stock: 5,
    store_id: 's1',
    store_name: 'MAHI',
    status: 'active',
    lifecycleStatus: 'active',
    isPublicVisible: true,
    publishedAt: '2026-01-01T00:00:00Z',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    deleted_at: null,
    slug: 'test',
    category: 'new-arrival',
    catalogCategory: 'Test',
    tags: [],
    style: 'casual',
    description: '',
    image: '/x.jpg',
    hoverImage: '/x.jpg',
    gallery: ['/x.jpg'],
    alt: 'Test',
    isNew: false,
    isTrending: false,
    isFeatured: false,
    isBestSeller: false,
    isLimited: false,
    onSale: false,
    displayPrice: 500,
    rating: 0,
    reviewCount: 0,
    ...overrides,
  }
}

describe('storefront eligibility V7', () => {
  it('lists only publication-eligible products with stock', () => {
    expect(isListingEligible(baseProduct())).toBe(true)
    expect(isListingEligible(baseProduct({ stock: 0, status: 'out_of_stock' }))).toBe(
      false,
    )
  })

  it('marks HQ OOS as currently unavailable but not listing-eligible', () => {
    const oos = baseProduct({ stock: 0, status: 'out_of_stock' })
    expect(isPublicationEligible(oos)).toBe(true)
    expect(isBestSellingEligible(oos)).toBe(true)
    expect(isCurrentlyUnavailable(oos)).toBe(true)
    expect(isListingEligible(oos)).toBe(false)
  })

  it('excludes draft / inactive / unpublished', () => {
    expect(
      isPublicationEligible(baseProduct({ lifecycleStatus: 'draft' })),
    ).toBe(false)
    expect(
      isPublicationEligible(baseProduct({ status: 'inactive' })),
    ).toBe(false)
    expect(
      isPublicationEligible(baseProduct({ publishedAt: null })),
    ).toBe(false)
    expect(
      isPublicationEligible(baseProduct({ isPublicVisible: false })),
    ).toBe(false)
  })
})
