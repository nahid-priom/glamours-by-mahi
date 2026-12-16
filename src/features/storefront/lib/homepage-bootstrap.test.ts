import { describe, expect, it } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { hydrateHomepageBootstrap, type HomepageBootstrapPayload } from './homepage-bootstrap'
import type { PublicHomepageSettings } from '@/features/website-settings/types/homepage.types'
import type { StorefrontProduct } from '../storefront.types'

function settings(partial: Partial<PublicHomepageSettings> = {}): PublicHomepageSettings {
  return {
    categoriesEnabled: true,
    categoriesTitle: 'Categories',
    categoryIds: [],
    bestSellingEnabled: true,
    bestSellingTitle: 'Best',
    bestSellingDescription: '',
    bestSellingProductIds: ['b1'],
    newArrivalsEnabled: true,
    newArrivalsTitle: 'New',
    newArrivalsDescription: '',
    newArrivalsProductIds: ['n1'],
    trendingEnabled: true,
    trendingTitle: 'Trend',
    trendingDescription: '',
    trendingProductIds: ['t1'],
    featuredEnabled: true,
    featuredTitle: 'Feat',
    featuredDescription: '',
    featuredProductIds: ['f1'],
    promoBannerEnabled: false,
    promoBanners: [],
    flashEnabled: false,
    flashTitle: '',
    flashSubtitle: '',
    flashEndsAt: null,
    flashLinkUrl: '',
    customSections: [],
    shopByStyleEnabled: false,
    shopByStyles: [],
    beautyGuideEnabled: false,
    beautyGuides: [],
    customerTalk: null,
    productBadgeDefinitions: [],
    productBadgeAssignments: {},
    ...partial,
  } as PublicHomepageSettings
}

function product(id: string): StorefrontProduct {
  return {
    id,
    name: id,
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
    alt: id,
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

describe('hydrateHomepageBootstrap', () => {
  it('seeds public settings and section query keys', () => {
    const qc = new QueryClient()
    const payload: HomepageBootstrapPayload = {
      settings: settings(),
      bestSellers: [product('b1')],
      newArrivals: [product('n1')],
      trending: [product('t1')],
      featured: [product('f1')],
      source: 'client',
      asOf: '2026-12-16T00:00:00Z',
    }

    hydrateHomepageBootstrap(qc, payload)

    expect(qc.getQueryData(['storefront', 'public-homepage'])).toEqual(payload.settings)
    expect(qc.getQueryData(['storefront', 'best-sellers', ['b1']])).toEqual(payload.bestSellers)
    expect(qc.getQueryData(['storefront', 'new-arrivals', ['n1']])).toEqual(payload.newArrivals)
    expect(qc.getQueryData(['storefront', 'trending', ['t1']])).toEqual(payload.trending)
    expect(qc.getQueryData(['storefront', 'featured', ['f1']])).toEqual(payload.featured)
  })

  it('skips disabled section keys', () => {
    const qc = new QueryClient()
    hydrateHomepageBootstrap(qc, {
      settings: settings({ bestSellingEnabled: false, trendingEnabled: false }),
      bestSellers: [product('b1')],
      newArrivals: [product('n1')],
      trending: [product('t1')],
      featured: [product('f1')],
      source: 'client',
      asOf: '2026-12-16T00:00:00Z',
    })

    expect(qc.getQueryData(['storefront', 'best-sellers', ['b1']])).toBeUndefined()
    expect(qc.getQueryData(['storefront', 'trending', ['t1']])).toBeUndefined()
    expect(qc.getQueryData(['storefront', 'new-arrivals', ['n1']])).toEqual([product('n1')])
  })
})
