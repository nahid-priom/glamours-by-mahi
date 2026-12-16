import type { PublicHomepageSettings } from '@/features/website-settings/types/homepage.types'

export function trimProductIds(ids: string[] | undefined): string[] {
  return (ids ?? []).map((id) => id.trim()).filter(Boolean)
}

/**
 * Manual trending pins only. Empty list → storefront auto-fills via sales momentum.
 * HOT badges remain visual labels and are not treated as selection IDs.
 */
export function trendingIdsFromSettings(
  settings:
    | Pick<PublicHomepageSettings, 'trendingProductIds' | 'productBadgeAssignments'>
    | null
    | undefined,
): string[] {
  if (!settings) return []
  return trimProductIds(settings.trendingProductIds)
}
