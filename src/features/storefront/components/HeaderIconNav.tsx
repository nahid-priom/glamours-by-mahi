import type { RefObject } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown, LayoutGrid } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HEADER_NAV_LINKS } from '../lib/mahi-assets'

type Props = {
  onOpenCategories?: () => void
  categoriesOpen?: boolean
  categoriesButtonRef?: RefObject<HTMLButtonElement | null>
  categoriesControlsId?: string
  showCategoriesButton?: boolean
}

export function HeaderIconNav({
  onOpenCategories,
  categoriesOpen = false,
  categoriesButtonRef,
  categoriesControlsId,
  showCategoriesButton = true,
}: Props) {
  const location = useLocation()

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
          {HEADER_NAV_LINKS.map((item) => {
            const pathOnly = item.to.split('?')[0]
            const active =
              item.to === '/'
                ? location.pathname === '/'
                : location.pathname === pathOnly ||
                  (pathOnly !== '/' && location.pathname.startsWith(`${pathOnly}/`))

            return (
              <Link
                key={item.label}
                to={item.to}
                className={cn(
                  'group relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition',
                  active ? 'text-[#FF477E]' : 'text-[#2E2328] hover:text-[#A6094D]',
                )}
              >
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
                <span>{item.label}</span>
                {/* Straight active underline — full width under icon + label */}
                <span
                  className={cn(
                    'pointer-events-none absolute inset-x-2 bottom-0 h-[3px] rounded-none',
                    active ? 'bg-[#FF477E]' : 'bg-transparent group-hover:bg-[#FFC6D8]',
                  )}
                  aria-hidden
                />
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}
