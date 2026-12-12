import { HEADER_NAV_LINKS } from '@/features/storefront/lib/mahi-assets'
import type { NavbarNavLink } from '../types/navbar.types'

/** Current storefront links after Home — used as POS defaults / empty-DB fallback */
export function getDefaultNavbarNavLinks(): NavbarNavLink[] {
  return HEADER_NAV_LINKS.filter((item) => item.to !== '/')
    .map((item, index) => ({
      id: `default-${index}-${item.label.toLowerCase().replace(/\s+/g, '-')}`,
      label: item.label,
      href: item.to,
      iconUrl: item.icon,
      iconPath: null,
    }))
}
