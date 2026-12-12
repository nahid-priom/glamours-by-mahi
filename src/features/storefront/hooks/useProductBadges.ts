import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ResolvedProductBadge } from '@/features/website-settings/types/homepage.types'

export function useProductBadgeMap() {
  return useQuery({
    queryKey: ['storefront', 'product-badges'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      const settings = await homepageService.fetchPublic()
      const byId = new Map(
        settings.productBadgeDefinitions.map((badge) => [badge.id, badge] as const),
      )
      const map = new Map<string, ResolvedProductBadge[]>()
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
    },
    staleTime: 30 * 1000,
  })
}

export function useProductBadges(productId: string): ResolvedProductBadge[] {
  const { data } = useProductBadgeMap()
  return useMemo(() => data?.get(productId) ?? [], [data, productId])
}
