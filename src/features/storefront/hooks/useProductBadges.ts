import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type {
  PublicHomepageSettings,
  ResolvedProductBadge,
} from '@/features/website-settings/types/homepage.types'

function buildProductBadgeMap(
  settings: PublicHomepageSettings | undefined,
): Map<string, ResolvedProductBadge[]> {
  const map = new Map<string, ResolvedProductBadge[]>()
  if (!settings) return map

  const byId = new Map(
    settings.productBadgeDefinitions.map((badge) => [badge.id, badge] as const),
  )
  for (const [productId, badgeIds] of Object.entries(settings.productBadgeAssignments)) {
    const badges = badgeIds
      .map((id) => byId.get(id))
      .filter((badge): badge is NonNullable<typeof badge> => Boolean(badge))
      .map((badge) => ({
        id: badge.id,
        label: badge.label,
        bgColor: badge.bgColor,
        textColor: badge.textColor,
      }))
    if (badges.length > 0) map.set(productId, badges)
  }
  return map
}

/**
 * Reuse the authoritative public homepage settings query — never a second
 * fetchPublic() under a separate product-badges key.
 */
export function useProductBadgeMap() {
  const query = useQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: 5 * 60_000,
  })

  const data = useMemo(
    () => buildProductBadgeMap(query.data),
    [query.data],
  )

  return { ...query, data }
}

export function useProductBadges(productId: string): ResolvedProductBadge[] {
  const { data } = useProductBadgeMap()
  return useMemo(() => data?.get(productId) ?? [], [data, productId])
}
