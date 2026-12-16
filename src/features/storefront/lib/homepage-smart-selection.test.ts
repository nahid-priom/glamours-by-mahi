import { describe, expect, it } from 'vitest'
import type { StorefrontProduct } from '../storefront.types'
import {
  mergeManualThenAuto,
  orderProductsByIds,
} from './homepage-smart-selection'

function product(id: string, name = id): StorefrontProduct {
  return {
    id,
    name,
    sku: id,
    price: 100,
    stock: 1,
    store_id: 's',
    store_name: 'MAHI',
    status: 'active',
    lifecycleStatus: 'active',
    isPublicVisible: true,
    publishedAt: '2026-12-01T00:00:00Z',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    deleted_at: null,
    slug: id,
    category: 'new-arrival',
    catalogCategory: 'Test',
    tags: [],
    style: 'casual',
    description: '',
    image: '/x.jpg',
    hoverImage: '/x.jpg',
    gallery: ['/x.jpg'],
    alt: name,
    isNew: false,
    isTrending: false,
    isFeatured: false,
    isBestSeller: false,
    isLimited: false,
    onSale: false,
    displayPrice: 100,
    rating: 0,
    reviewCount: 0,
  }
}

describe('homepage smart selection merge', () => {
  it('keeps manual order and fills remaining slots from auto', () => {
    const manual = [product('m1'), product('m2'), product('m3')]
    const automatic = [product('a1'), product('m2'), product('a2'), product('a3')]
    const merged = mergeManualThenAuto(manual, automatic, 5)
    expect(merged.map((p) => p.id)).toEqual(['m1', 'm2', 'm3', 'a1', 'a2'])
  })

  it('uses only auto when no manual pins', () => {
    const automatic = [product('a1'), product('a2'), product('a3')]
    expect(mergeManualThenAuto([], automatic, 2).map((p) => p.id)).toEqual([
      'a1',
      'a2',
    ])
  })

  it('does not pad beyond available eligible products', () => {
    const merged = mergeManualThenAuto([product('m1')], [product('a1')], 12)
    expect(merged.map((p) => p.id)).toEqual(['m1', 'a1'])
  })

  it('preserves curated id order', () => {
    const rows = [product('c'), product('a'), product('b')]
    expect(orderProductsByIds(rows, ['a', 'b', 'c']).map((p) => p.id)).toEqual([
      'a',
      'b',
      'c',
    ])
  })
})
