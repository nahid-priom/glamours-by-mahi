import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { navbarService } from '@/features/website-settings/services/navbar.service'
import { getDefaultNavbarNavLinks } from '@/features/website-settings/lib/default-nav-links'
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

  const links = useMemo((): StorefrontNavLink[] => {
    const custom =
      navbar?.navLinks && navbar.navLinks.length > 0
        ? navbar.navLinks
        : getDefaultNavbarNavLinks()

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
  }, [navbar])

  return { links, navbar, ...query }
}
