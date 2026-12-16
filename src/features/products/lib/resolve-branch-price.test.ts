import { describe, expect, it } from 'vitest'
import {
  buildBranchPriceIndex,
  buildWebsitePriceIndex,
  resolvePriceFromIndex,
  resolveWebsitePriceFromIndex,
} from './resolve-branch-price'

describe('resolvePriceFromIndex', () => {
  it('prefers branch variant override over product and catalog prices', () => {
    const index = buildBranchPriceIndex([
      {
        product_id: 'p1',
        variant_id: null,
        retail_price: 200,
        discount_price: null,
        wholesale_price: null,
        effective_from: '2020-01-01T00:00:00Z',
        effective_to: null,
      },
      {
        product_id: 'p1',
        variant_id: 'v1',
        retail_price: 150,
        discount_price: 140,
        wholesale_price: null,
        effective_from: '2020-01-01T00:00:00Z',
        effective_to: null,
      },
    ])
    expect(
      resolvePriceFromIndex(index, {
        productId: 'p1',
        variantId: 'v1',
        variantSellingPrice: 180,
        productSellingPrice: 190,
      }),
    ).toBe(140)
  })

  it('falls back to variant selling price when no branch override', () => {
    expect(
      resolvePriceFromIndex(null, {
        productId: 'p1',
        variantId: 'v1',
        variantSellingPrice: 99,
        productSellingPrice: 120,
      }),
    ).toBe(99)
  })
})

describe('resolveWebsitePriceFromIndex', () => {
  it('applies website fixed discount without changing POS resolvePriceFromIndex', () => {
    const rows = [
      {
        product_id: 'p1',
        variant_id: 'v1',
        retail_price: 1790,
        discount_price: null,
        wholesale_price: null,
        effective_from: '2020-01-01T00:00:00Z',
        effective_to: null,
        website_discount_enabled: true,
        website_discount_type: 'fixed' as const,
        website_discount_value: 300,
        website_discount_starts_at: null,
        website_discount_ends_at: null,
      },
    ]
    const website = resolveWebsitePriceFromIndex(buildWebsitePriceIndex(rows), {
      productId: 'p1',
      variantId: 'v1',
      variantSellingPrice: 1790,
    })
    expect(website.unitPrice).toBe(1490)
    expect(website.compareAtPrice).toBe(1790)
    expect(website.websiteDiscountApplied).toBe(true)

    // POS path still uses retail (no legacy discount_price) — never website fields.
    expect(
      resolvePriceFromIndex(buildBranchPriceIndex(rows), {
        productId: 'p1',
        variantId: 'v1',
        variantSellingPrice: 1790,
      }),
    ).toBe(1790)
  })
})
