/** Website-only discount math (ERP preview + storefront display). POS must not use this. */

export type WebsiteDiscountType = 'fixed' | 'percent'

export type WebsiteDiscountConfig = {
  enabled: boolean
  type: WebsiteDiscountType | null
  value: number | null
  startsAt?: string | null
  endsAt?: string | null
}

export type WebsiteDiscountPreview = {
  active: boolean
  regularPrice: number
  finalPrice: number
  discountAmount: number
  /** Displayed % badge: round((regular - final) / regular * 100) */
  discountPercent: number
  reason?: string
}

function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function isWebsiteDiscountScheduleActive(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
  now = new Date(),
): boolean {
  const t = now.getTime()
  if (startsAt) {
    const from = new Date(startsAt).getTime()
    if (Number.isFinite(from) && from > t) return false
  }
  if (endsAt) {
    const to = new Date(endsAt).getTime()
    if (Number.isFinite(to) && to <= t) return false
  }
  return true
}

/**
 * Apply a website discount to an HQ regular (list) price.
 * Does not read or write legacy `discount_price`.
 */
export function applyWebsiteDiscount(
  regularPrice: number,
  config: WebsiteDiscountConfig,
  now = new Date(),
): WebsiteDiscountPreview {
  const regular = Number(regularPrice)
  if (!Number.isFinite(regular) || regular <= 0) {
    return {
      active: false,
      regularPrice: 0,
      finalPrice: 0,
      discountAmount: 0,
      discountPercent: 0,
      reason: 'invalid_regular',
    }
  }

  if (!config.enabled) {
    return {
      active: false,
      regularPrice: regular,
      finalPrice: regular,
      discountAmount: 0,
      discountPercent: 0,
      reason: 'disabled',
    }
  }

  if (!isWebsiteDiscountScheduleActive(config.startsAt, config.endsAt, now)) {
    return {
      active: false,
      regularPrice: regular,
      finalPrice: regular,
      discountAmount: 0,
      discountPercent: 0,
      reason: 'outside_schedule',
    }
  }

  const type = config.type
  const value = Number(config.value)
  if (type !== 'fixed' && type !== 'percent') {
    return {
      active: false,
      regularPrice: regular,
      finalPrice: regular,
      discountAmount: 0,
      discountPercent: 0,
      reason: 'invalid_type',
    }
  }
  if (!Number.isFinite(value) || value < 0) {
    return {
      active: false,
      regularPrice: regular,
      finalPrice: regular,
      discountAmount: 0,
      discountPercent: 0,
      reason: 'invalid_value',
    }
  }
  if (type === 'percent' && value > 100) {
    return {
      active: false,
      regularPrice: regular,
      finalPrice: regular,
      discountAmount: 0,
      discountPercent: 0,
      reason: 'percent_over_100',
    }
  }

  const discountAmount =
    type === 'percent' ? roundMoney((regular * value) / 100) : roundMoney(value)

  if (discountAmount <= 0) {
    return {
      active: false,
      regularPrice: regular,
      finalPrice: regular,
      discountAmount: 0,
      discountPercent: 0,
      reason: 'zero_discount',
    }
  }
  if (discountAmount >= regular) {
    return {
      active: false,
      regularPrice: regular,
      finalPrice: regular,
      discountAmount: 0,
      discountPercent: 0,
      reason: 'exceeds_regular',
    }
  }

  const finalPrice = roundMoney(regular - discountAmount)
  const discountPercent = Math.round(((regular - finalPrice) / regular) * 100)

  return {
    active: true,
    regularPrice: regular,
    finalPrice,
    discountAmount,
    discountPercent: discountPercent > 0 && discountPercent < 100 ? discountPercent : 0,
  }
}

export function validateWebsiteDiscountInput(input: {
  enabled: boolean
  type: WebsiteDiscountType | null
  value: number | null
  regularPrice: number
  startsAt?: string | null
  endsAt?: string | null
}): string | null {
  if (!input.enabled) return null
  if (input.type !== 'fixed' && input.type !== 'percent') {
    return 'Select a discount type (Fixed Amount or Percentage).'
  }
  const value = Number(input.value)
  if (!Number.isFinite(value) || value < 0) {
    return 'Discount value must be zero or a positive number.'
  }
  if (input.type === 'percent' && value > 100) {
    return 'Percentage discount cannot exceed 100%.'
  }
  const regular = Number(input.regularPrice)
  if (!Number.isFinite(regular) || regular <= 0) {
    return 'Set a valid HQ regular selling price before enabling a website discount.'
  }
  if (input.type === 'fixed' && value >= regular) {
    return 'Fixed discount must be less than the regular selling price.'
  }
  if (input.startsAt && input.endsAt) {
    const from = new Date(input.startsAt).getTime()
    const to = new Date(input.endsAt).getTime()
    if (Number.isFinite(from) && Number.isFinite(to) && to <= from) {
      return 'Discount end date must be after the start date.'
    }
  }
  return null
}
