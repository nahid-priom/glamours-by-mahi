import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { navbarService } from '@/features/website-settings/services/navbar.service'
import { HEADER_FIXED_NAV_PATHS, HEADER_NAV_LINKS } from '../lib/mahi-assets'

export type StorefrontNavLink = {
  label: string
  to: string
  icon: string | null | undefined
  fixed: boolean
}

const FIXED_PATHS = new Set<string>(HEADER_FIXED_NAV_PATHS)

const FIXED_LINKS: StorefrontNavLink[] = HEADER_NAV_LINKS.filter((l) =>
  FIXED_PATHS.has(l.to),
).map((l) => ({
  label: l.label,
  to: l.to,
  icon: l.icon,
  fixed: true,
}))

/**
 * Storefront primary nav links: fixed Home + POS-configured custom links.
 * Bare `/shop` is excluded — Shop lives in the header action cluster.
 * Shared by desktop HeaderIconNav and the mobile drawer so both stay in sync.
 */
export function useStorefrontNavLinks() {
  const { data: navbar, ...query } = useQuery({
    queryKey: ['storefront', 'public-navbar'],
    queryFn: () => navbarService.fetchPublic(),
    staleTime: 5 * 60 * 1000,
  })

  const { isPending } = query

  const links = useMemo((): StorefrontNavLink[] => {
    // While the navbar config is still loading, show only the fixed links —
    // never flash the hard-coded default links before the real ones arrive.
    if (isPending) return FIXED_LINKS

    // No configured links → only the fixed Home link (no default links).
    const custom = navbar?.navLinks ?? []

    return [
      ...FIXED_LINKS,
      ...custom
        .filter((l) => {
          const href = l.href.trim()
          const path = (href.split('?')[0] ?? href).replace(/\/$/, '') || '/'
          const hasQuery = href.includes('?')
          // Skip Home and bare Shop (header action); keep `/shop?collection=…` etc.
          if (path === '/') return false
          if (path === '/shop' && !hasQuery) return false
          return true
        })
        .map((l) => ({
          label: l.label,
          to: l.href,
          icon: l.iconUrl,
          fixed: false,
        })),
    ]
  }, [navbar, isPending])

  return { links, navbar, ...query }
}
