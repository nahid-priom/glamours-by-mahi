import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronDown, Heart, Menu, Search, ShoppingCart, Store, User, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useCart } from '../cart.context'
import { useStorefrontUI } from '../storefront-ui.context'
import { useAccount } from '../account/account.context'
import { useMenuCategories } from '../hooks/useMenuCategories'
import { useOnClickOutside } from '../hooks/useOnClickOutside'
import { PWAInstallButton } from '@/features/pwa/components/PWAInstallButton'
import { UtilityBar } from './UtilityBar'
import { categoryShopUrl } from '../lib/category-links'
import { CategoryMegaMenu } from './CategoryMegaMenu'
import { HeaderSearch } from './HeaderSearch'
import { HeaderIconNav } from './HeaderIconNav'
import { MahiCrestLogo } from './MahiCrestLogo'
import { useStorefrontNavLinks } from '../hooks/useStorefrontNavLinks'

const MEGA_MENU_ID = 'storefront-category-menu'
const SHORT_NAME_MAX = 12

function Badge({ count }: { count: number }) {
  return (
    <span className="absolute -right-2 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FF477E] px-1 text-[11px] font-bold leading-none text-white">
      {count}
    </span>
  )
}

function shortDisplayName(name: string): string {
  const first = name.trim().split(/\s+/)[0] || name.trim()
  if (first.length <= SHORT_NAME_MAX) return first
  return `${first.slice(0, SHORT_NAME_MAX - 1)}…`
}

export function StoreHeader() {
  const { itemCount, wishlistIds } = useCart()
  const { openSearch, openCart } = useStorefrontUI()
  const { session } = useAccount()
  const location = useLocation()
  const accountLabel = session?.name ? shortDisplayName(session.name) : 'My Account'
  const [scrolled, setScrolled] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [megaOpen, setMegaOpen] = useState(false)
  const [expandedCategoryId, setExpandedCategoryId] = useState<string | null>(null)
  const categoriesTriggerRef = useRef<HTMLButtonElement>(null)
  const megaWrapperRef = useRef<HTMLDivElement>(null)

  const { data: menuCategories = [] } = useMenuCategories()
  const { links: navLinks } = useStorefrontNavLinks()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMegaOpen(false)
    setDrawerOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  const closeMega = useCallback(() => setMegaOpen(false), [])
  const dismissMega = useCallback(() => {
    setMegaOpen(false)
    categoriesTriggerRef.current?.focus()
  }, [])

  useOnClickOutside(megaWrapperRef, closeMega, megaOpen)

  return (
    <>
      <header
        className={cn(
          'fixed left-0 right-0 z-50 transition-shadow duration-300',
          (scrolled || megaOpen) && 'shadow-[0_10px_30px_-12px_rgba(45,7,15,0.45)]',
        )}
        style={{
          top: 'calc(var(--pwa-install-bar-height, 0px) + env(safe-area-inset-top, 0px))',
        }}
      >
        <UtilityBar />

        {/* Main header — FULL burgundy like reference (not white) */}
        <div className="bg-[#4A0E1A]">
          <div className="sf-container flex h-16 max-w-[1440px] items-center gap-1.5 sm:h-[88px] sm:gap-3 lg:gap-6">
            <button
              type="button"
              className="-ml-1 grid h-10 w-10 place-items-center rounded-lg text-white hover:bg-white/10 lg:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <MahiCrestLogo className="min-w-0" />

            <div className="hidden min-w-0 flex-1 md:flex">
              <HeaderSearch className="mx-auto w-full max-w-[640px]" variant="onBurgundy" />
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-0.5 text-white sm:gap-3 lg:gap-4">
              <button
                type="button"
                onClick={openSearch}
                className="rounded-full p-2 text-white hover:bg-white/10 md:hidden"
                aria-label="Search"
              >
                <Search className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
              <PWAInstallButton />

              {/* Phone top bar: Search + Account only. Shop / Wishlist / Cart from sm+. */}
              <Link
                to="/shop"
                className="relative hidden flex-col items-center gap-0.5 rounded-lg px-1.5 py-1 text-white transition hover:bg-white/10 sm:flex sm:px-2 sm:py-1.5"
              >
                <Store className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.75} />
                <span className="hidden text-xs font-medium text-white/90 sm:block">Shop</span>
              </Link>

              <Link
                to="/account/wishlist"
                className="relative hidden flex-col items-center gap-0.5 rounded-lg px-1.5 py-1 text-white transition hover:bg-white/10 sm:flex sm:px-2 sm:py-1.5"
              >
                <span className="relative">
                  <Heart className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.75} />
                  <Badge count={wishlistIds.size} />
                </span>
                <span className="hidden text-xs font-medium text-white/90 sm:block">Wishlist</span>
              </Link>

              <Link
                to="/account"
                className="relative flex flex-col items-center gap-0.5 rounded-lg px-1.5 py-1 text-white transition hover:bg-white/10 sm:px-2 sm:py-1.5"
                aria-label={session?.name ? `Account, ${session.name}` : 'My Account'}
                title={session?.name || 'My Account'}
              >
                <span className="relative flex items-center gap-0.5">
                  <User className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.75} />
                  <ChevronDown className="hidden h-3.5 w-3.5 opacity-80 sm:block" aria-hidden />
                </span>
                <span className="hidden max-w-[7.5rem] truncate text-xs font-medium text-white/90 sm:block">
                  {accountLabel}
                </span>
              </Link>

              <button
                type="button"
                onClick={openCart}
                className="relative hidden flex-col items-center gap-0.5 rounded-lg px-1.5 py-1 text-white transition hover:bg-white/10 sm:flex sm:px-2 sm:py-1.5"
                aria-label="Cart"
              >
                <span className="relative inline-flex">
                  <ShoppingCart className="h-5 w-5 sm:h-7 sm:w-7" strokeWidth={1.75} />
                  <Badge count={itemCount} />
                </span>
                <span className="hidden text-xs font-medium text-white/90 sm:block">Cart</span>
              </button>
            </div>
          </div>
        </div>

        {/* White icon nav row */}
        <div ref={megaWrapperRef} className="relative bg-white">
          <HeaderIconNav
            showCategoriesButton
            onOpenCategories={() => setMegaOpen((prev) => !prev)}
            categoriesOpen={megaOpen}
            categoriesButtonRef={categoriesTriggerRef}
            categoriesControlsId={MEGA_MENU_ID}
          />
          <div className="hidden lg:block">
            <CategoryMegaMenu
              id={MEGA_MENU_ID}
              open={megaOpen && menuCategories.length > 0}
              categories={menuCategories}
              onClose={dismissMega}
              onNavigate={closeMega}
            />
          </div>
        </div>
      </header>

      {drawerOpen ? (
        <div className="fixed inset-0 z-[60] lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
          />
          <div className="absolute left-0 top-0 flex h-full w-[min(340px,90vw)] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between bg-[#4A0E1A] px-4 py-4">
              <MahiCrestLogo />
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close"
                className="rounded-lg p-2 text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-4" aria-label="Menu">
              <ul className="mb-4">
                {navLinks.map((item) => {
                  const isExternal = /^https?:\/\//i.test(item.to)
                  const className =
                    'flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[#2E2328]'
                  const content = (
                    <>
                      {item.icon ? (
                        <img
                          src={item.icon}
                          alt=""
                          className="h-6 w-6 object-contain"
                          aria-hidden
                        />
                      ) : null}
                      {item.label}
                    </>
                  )

                  return (
                    <li key={`${item.label}-${item.to}`}>
                      {isExternal ? (
                        <a
                          href={item.to}
                          target="_blank"
                          rel="noreferrer"
                          className={className}
                          onClick={() => setDrawerOpen(false)}
                        >
                          {content}
                        </a>
                      ) : (
                        <Link
                          to={item.to}
                          className={className}
                          onClick={() => setDrawerOpen(false)}
                        >
                          {content}
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
              {menuCategories.length > 0 ? (
                <div className="mt-2">
                  <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wide text-[#71616A]">
                    Categories
                  </p>
                  {menuCategories.map((category) => {
                    const expanded = expandedCategoryId === category.id
                    const hasChildren = category.children.length > 0
                    return (
                      <div key={category.id} className="border-b border-[#F3E5EB]">
                        <div className="flex items-center">
                          <Link
                            to={categoryShopUrl(category.slug)}
                            className="min-h-[44px] flex-1 px-3 py-3 text-sm font-semibold"
                            onClick={() => setDrawerOpen(false)}
                          >
                            {category.name}
                          </Link>
                          {hasChildren ? (
                            <button
                              type="button"
                              className="grid h-11 w-11 place-items-center"
                              aria-expanded={expanded}
                              onClick={() =>
                                setExpandedCategoryId(expanded ? null : category.id)
                              }
                            >
                              <ChevronDown
                                className={cn('h-4 w-4', expanded && 'rotate-180')}
                              />
                            </button>
                          ) : null}
                        </div>
                        {expanded && hasChildren ? (
                          <ul className="mb-2 pl-4">
                            {category.children.map((child) => (
                              <li key={child.id}>
                                <Link
                                  to={categoryShopUrl(child.slug)}
                                  className="block min-h-[44px] px-3 py-2.5 text-sm text-[#71616A]"
                                  onClick={() => setDrawerOpen(false)}
                                >
                                  {child.name}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    )
                  })}
                </div>
              ) : null}
              <PWAInstallButton variant="menu" onAfterClick={() => setDrawerOpen(false)} />
            </nav>
          </div>
        </div>
      ) : null}
    </>
  )
}
