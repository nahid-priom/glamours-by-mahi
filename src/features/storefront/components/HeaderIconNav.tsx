import type { RefObject } from 'react'
import { useMemo } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, LayoutGrid } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HEADER_NAV_LINKS } from '../lib/mahi-assets'
import { navbarService } from '@/features/website-settings/services/navbar.service'
import { getDefaultNavbarNavLinks } from '@/features/website-settings/lib/default-nav-links'

type Props = {
  onOpenCategories?: () => void
  categoriesOpen?: boolean
  categoriesButtonRef?: RefObject<HTMLButtonElement | null>
  categoriesControlsId?: string
  showCategoriesButton?: boolean
}

const HOME_LINK = HEADER_NAV_LINKS.find((l) => l.to === '/') ?? {
  label: 'Home',
  to: '/',
  icon: HEADER_NAV_LINKS[0]?.icon ?? '',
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
      { label: HOME_LINK.label, to: HOME_LINK.to, icon: HOME_LINK.icon, fixed: true as const },
      ...custom.map((l) => ({
        label: l.label,
        to: l.href,
        icon: l.iconUrl,
        fixed: false as const,
      })),
    ]
  }, [navbar])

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
            const pathOnly = item.to.split('?')[0]
            const active =
              item.to === '/'
                ? location.pathname === '/'
                : !isExternal &&
                  (location.pathname === pathOnly ||
                    (pathOnly !== '/' && location.pathname.startsWith(`${pathOnly}/`)))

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
