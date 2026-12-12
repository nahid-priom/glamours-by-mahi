import type { ProductBadgeDefinition } from '../types/homepage.types'

export const DEFAULT_PRODUCT_BADGES: ProductBadgeDefinition[] = [
  {
    id: 'hot',
    label: 'HOT',
    bgColor: '#E91E8C',
    textColor: '#FFFFFF',
    locked: true,
  },
  {
    id: 'new',
    label: 'NEW',
    bgColor: '#C9A227',
    textColor: '#FFFFFF',
    locked: true,
  },
]

export const MAX_BADGES_PER_PRODUCT = 2
export const MAX_CUSTOM_BADGES = 12
export const HOT_BADGE_ID = 'hot'

/** Product IDs that already have the HOT badge. */
export function productIdsWithHotBadge(
  assignments: Record<string, string[]>,
): string[] {
  return Object.entries(assignments)
    .filter(([, ids]) => ids.includes(HOT_BADGE_ID))
    .map(([productId]) => productId)
}

/** Ensure HOT is among each product's badges (max 2). */
export function ensureHotBadgeOnProducts(
  assignments: Record<string, string[]>,
  productIds: string[],
): Record<string, string[]> {
  const next = { ...assignments }
  for (const productId of productIds) {
    const current = next[productId] ?? []
    if (current.includes(HOT_BADGE_ID)) continue
    const merged =
      current.length >= MAX_BADGES_PER_PRODUCT
        ? [...current.slice(0, MAX_BADGES_PER_PRODUCT - 1), HOT_BADGE_ID]
        : [...current, HOT_BADGE_ID]
    next[productId] = merged
  }
  return next
}

const HEX = /^#([0-9A-Fa-f]{6})$/

function cleanHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const v = value.trim()
  if (HEX.test(v)) return v.toUpperCase()
  return fallback
}

function cleanLabel(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, 16).toUpperCase()
}

export function normalizeBadgeDefinitions(
  raw: unknown,
): ProductBadgeDefinition[] {
  const incoming = Array.isArray(raw) ? raw : []
  const byId = new Map<string, ProductBadgeDefinition>()

  for (const item of incoming) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const id = typeof row.id === 'string' ? row.id.trim() : ''
    const label = cleanLabel(row.label)
    if (!id || !label) continue
    byId.set(id, {
      id,
      label,
      bgColor: cleanHex(row.bgColor, '#E91E8C'),
      textColor: cleanHex(row.textColor, '#FFFFFF'),
      locked: row.locked === true || id === 'hot' || id === 'new',
    })
  }

  // Always keep locked defaults first, then custom badges.
  const result: ProductBadgeDefinition[] = DEFAULT_PRODUCT_BADGES.map((def) => {
    const override = byId.get(def.id)
    if (!override) return { ...def }
    return {
      ...def,
      label: override.label || def.label,
      bgColor: override.bgColor || def.bgColor,
      textColor: override.textColor || def.textColor,
      locked: true,
    }
  })

  for (const badge of byId.values()) {
    if (badge.id === 'hot' || badge.id === 'new') continue
    result.push({ ...badge, locked: false })
  }

  return result
}

export function normalizeBadgeAssignments(
  raw: unknown,
  validBadgeIds: Set<string>,
): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, string[]> = {}
  for (const [productId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!productId.trim()) continue
    if (!Array.isArray(value)) continue
    const badgeIds = value
      .filter((id): id is string => typeof id === 'string' && validBadgeIds.has(id))
      .slice(0, MAX_BADGES_PER_PRODUCT)
    if (badgeIds.length > 0) out[productId] = [...new Set(badgeIds)]
  }
  return out
}
