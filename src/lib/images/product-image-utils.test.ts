import { describe, expect, it } from 'vitest'
import { PRODUCT_PLACEHOLDER } from './image-utils'
import {
  getStableDemoProductImage,
  resolveProductImage,
} from './product-image-utils'

describe('product image resolver', () => {
  it('uses brand placeholder when no DB image exists', () => {
    expect(getStableDemoProductImage('0e793aef-1cec-4dbe-936d-271c2291a319')).toBe(
      PRODUCT_PLACEHOLDER,
    )
    expect(resolveProductImage({ id: 'product-1' })).toBe(PRODUCT_PLACEHOLDER)
  })

  it('prefers authoritative image fields from DB/storage URLs', () => {
    expect(
      resolveProductImage({
        id: 'product-1',
        primary_image_url: 'https://cdn.example/cover.webp',
        image_url: 'https://cdn.example/alt.webp',
        image: 'https://cdn.example/legacy.webp',
      }),
    ).toBe('https://cdn.example/cover.webp')

    expect(
      resolveProductImage({
        id: 'product-1',
        image_url: 'https://cdn.example/alt.webp',
        image: 'https://cdn.example/legacy.webp',
      }),
    ).toBe('https://cdn.example/alt.webp')
  })

  it('does not substitute local demo product PNGs for missing media', () => {
    for (let index = 0; index < 20; index += 1) {
      const url = resolveProductImage({ id: `product-${index}` })
      expect(url).toBe(PRODUCT_PLACEHOLDER)
      expect(url.startsWith('/products/')).toBe(false)
    }
  })

  it('rejects legacy /products/*.png demo paths as cover media', () => {
    expect(
      resolveProductImage({
        id: 'product-1',
        primary_image_url: '/products/8.png',
        image: '/products/1.png',
      }),
    ).toBe(PRODUCT_PLACEHOLDER)
  })
})
