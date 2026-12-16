import { describe, expect, it } from 'vitest'
import {
  applyWebsiteDiscount,
  validateWebsiteDiscountInput,
} from './website-discount'

describe('applyWebsiteDiscount', () => {
  it('applies fixed amount discount', () => {
    const result = applyWebsiteDiscount(1790, {
      enabled: true,
      type: 'fixed',
      value: 300,
    })
    expect(result.active).toBe(true)
    expect(result.finalPrice).toBe(1490)
    expect(result.discountAmount).toBe(300)
    expect(result.discountPercent).toBe(17)
  })

  it('applies percentage discount', () => {
    const result = applyWebsiteDiscount(2000, {
      enabled: true,
      type: 'percent',
      value: 20,
    })
    expect(result.active).toBe(true)
    expect(result.finalPrice).toBe(1600)
    expect(result.discountPercent).toBe(20)
  })

  it('ignores disabled discount', () => {
    const result = applyWebsiteDiscount(1790, {
      enabled: false,
      type: 'fixed',
      value: 300,
    })
    expect(result.active).toBe(false)
    expect(result.finalPrice).toBe(1790)
  })

  it('ignores expired discount', () => {
    const result = applyWebsiteDiscount(
      1790,
      {
        enabled: true,
        type: 'fixed',
        value: 300,
        endsAt: '2020-01-01T00:00:00.000Z',
      },
      new Date('2024-06-01T00:00:00.000Z'),
    )
    expect(result.active).toBe(false)
    expect(result.finalPrice).toBe(1790)
  })

  it('rejects fixed discount >= regular', () => {
    const result = applyWebsiteDiscount(100, {
      enabled: true,
      type: 'fixed',
      value: 100,
    })
    expect(result.active).toBe(false)
    expect(result.reason).toBe('exceeds_regular')
  })
})

describe('validateWebsiteDiscountInput', () => {
  it('allows disabled without type', () => {
    expect(
      validateWebsiteDiscountInput({
        enabled: false,
        type: null,
        value: null,
        regularPrice: 100,
      }),
    ).toBeNull()
  })

  it('rejects percent over 100', () => {
    expect(
      validateWebsiteDiscountInput({
        enabled: true,
        type: 'percent',
        value: 101,
        regularPrice: 1000,
      }),
    ).toMatch(/100/)
  })
})
