import type { RefObject } from 'react'
import { useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, LayoutGrid } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HEADER_FIXED_NAV_PATHS, HEADER_NAV_LINKS } from '../lib/mahi-assets'
import { navbarService } from '@/features/website-settings/services/navbar.service'
import { getDefaultNavbarNavLinks } from '@/features/website-settings/lib/default-nav-links'

type Props = {
  onOpenCategories?: () => void
  categoriesOpen?: boolean
  categoriesButtonRef?: RefObject<HTMLButtonElement | null>
  categoriesControlsId?: string
  showCategoriesButton?: boolean
}

const FIXED_PATHS = new Set<string>(HEADER_FIXED_NAV_PATHS)
const FIXED_LINKS = HEADER_NAV_LINKS.filter((l) =>
  FIXED_PATHS.has(l.to),
).map((l) => ({
  label: l.label,
  to: l.to,
  icon: l.icon,
  fixed: true as const,
}))

/** Query keys that mean a more specific Shop view than bare `/shop`. */
const SHOP_VIEW_PARAMS = [
  'collection',
  'category',
  'styleId',
  'brand',
  'q',
  'style',
  'onSale',
] as const

function pathMatches(pathname: string, linkPath: string): boolean {
  if (linkPath === '/') return pathname === '/'
  return pathname === linkPath || pathname.startsWith(`${linkPath}/`)
}

/**
 * Active = current URL matches this link, preferring query-specific links
 * over bare `/shop` so Best Selling doesn't also light up Shop.
 */
function isNavLinkActive(to: string, pathname: string, search: string): boolean {
  if (/^https?:\/\//i.test(to)) return false
  if (to === '/') return pathname === '/'

  const [pathOnly = '', query = ''] = to.split('?')
  if (!pathMatches(pathname, pathOnly)) return false

  const linkParams = new URLSearchParams(query)
  const locParams = new URLSearchParams(search)
  const linkKeys = [...linkParams.keys()]

  for (const key of linkKeys) {
    if (locParams.get(key) !== linkParams.get(key)) return false
  }

  // Bare `/shop` (no query): only active on plain shop, not collection/category views
  if (linkKeys.length === 0 && pathOnly === '/shop') {
    return !SHOP_VIEW_PARAMS.some((key) => {
      const value = locParams.get(key)
      return value != null && value !== ''
    })
  }

  return true
}

export function HeaderIconNav({
  onOpenCategories,
  categoriesOpen = false,
  categoriesButtonRef,
  categoriesControlsId,
  showCategoriesButton = true,
}: Props) {
  const location = useLocation()
  const { data: navbar } = useQuery({
    queryKey: ['storefront', 'public-navbar'],
    queryFn: () => navbarService.fetchPublic(),
    staleTime: 5 * 60 * 1000,
  })

  const links = useMemo(() => {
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
          // Skip only bare fixed routes; keep `/shop?collection=…` etc.
          if (path === '/') return false
          if (path === '/shop' && !hasQuery) return false
          return true
        })
        .map((l) => ({
          label: l.label,
          to: l.href,
          icon: l.iconUrl,
          fixed: false as const,
        })),
    ]
  }, [navbar])

  const activeTo = useMemo(() => {
    const matches = links.filter((item) =>
      isNavLinkActive(item.to, location.pathname, location.search),
    )
    if (matches.length <= 1) return matches[0]?.to ?? null
    // Prefer the most specific link (most query params / longest href)
    return [...matches].sort((a, b) => {
      const aQ = (a.to.split('?')[1] ?? '').length
      const bQ = (b.to.split('?')[1] ?? '').length
      if (bQ !== aQ) return bQ - aQ
      return b.to.length - a.to.length
    })[0]?.to ?? null
  }, [links, location.pathname, location.search])

  return (
    <div className="hidden border-t border-[#F3E5EB] bg-white lg:block">
      <div className="sf-container flex max-w-[1440px] items-center gap-1 py-2.5">
        {showCategoriesButton ? (
          <button
            ref={categoriesButtonRef}
            type="button"
            onClick={onOpenCategories}
            aria-expanded={categoriesOpen}
            aria-controls={categoriesControlsId}
            aria-haspopup="true"
            className={cn(
              'mr-3 flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#4A0E1A] px-4 text-sm font-semibold text-white transition hover:bg-[#701B30]',
              categoriesOpen && 'bg-[#701B30]',
            )}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden />
            All Categories
            <ChevronDown
              className={cn('h-4 w-4 transition-transform', categoriesOpen && 'rotate-180')}
              aria-hidden
            />
          </button>
        ) : null}

        <nav
          className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto scrollbar-hide"
          aria-label="Primary"
        >
          {links.map((item) => {
            const isExternal = /^https?:\/\//i.test(item.to)
            const active = !isExternal && item.to === activeTo

            const className = cn(
              'group relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition',
              active ? 'text-[#FF477E]' : 'text-[#2E2328] hover:text-[#A6094D]',
            )

            const content = (
              <>
                {item.icon ? (
                  <img
                    src={item.icon}
                    alt=""
                    className={cn(
                      'h-5 w-5 object-contain transition',
                      active &&
                        '[filter:brightness(0)_saturate(100%)_invert(27%)_sepia(86%)_saturate(2477%)_hue-rotate(314deg)_brightness(95%)_contrast(101%)]',
                    )}
                    aria-hidden
                  />
                ) : null}
                <span>{item.label}</span>
                <span
                  className={cn(
                    'pointer-events-none absolute inset-x-2 bottom-0 h-[3px] rounded-none',
                    active ? 'bg-[#FF477E]' : 'bg-transparent group-hover:bg-[#FFC6D8]',
                  )}
                  aria-hidden
                />
              </>
            )

            if (isExternal) {
              return (
                <a
                  key={`${item.label}-${item.to}`}
                  href={item.to}
                  target="_blank"
                  rel="noreferrer"
                  className={className}
                >
                  {content}
                </a>
              )
            }

            return (
              <Link key={`${item.label}-${item.to}`} to={item.to} className={className}>
                {content}
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
