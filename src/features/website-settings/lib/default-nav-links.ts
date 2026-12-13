import {
  HEADER_FIXED_NAV_PATHS,
  HEADER_NAV_LINKS,
} from '@/features/storefront/lib/mahi-assets'
import type { NavbarNavLink } from '../types/navbar.types'

const FIXED_PATHS = new Set<string>(HEADER_FIXED_NAV_PATHS)

/** Current storefront links after Home/Shop — used as POS defaults / empty-DB fallback */
export function getDefaultNavbarNavLinks(): NavbarNavLink[] {
  return HEADER_NAV_LINKS.filter((item) => !FIXED_PATHS.has(item.to))
    .map((item, index) => ({
      id: `default-${index}-${item.label.toLowerCase().replace(/\s+/g, '-')}`,
      label: item.label,
      href: item.to,
      iconUrl: item.icon,
      iconPath: null,
    }))
}
