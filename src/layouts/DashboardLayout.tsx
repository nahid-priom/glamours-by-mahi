import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { AppSidebar } from '@/components/layout/AppSidebar'
import { TopHeader } from '@/components/layout/TopHeader'
import { MobileTopBar } from '@/components/layout/MobileTopBar'
import { MobileBottomNav } from '@/components/layout/MobileBottomNav'
import { AppFooter } from '@/components/layout/AppFooter'
import { AppBreadcrumbs, BreadcrumbLabelsProvider } from '@/components/breadcrumbs'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { FloatingAILauncher } from '@/features/ai-studio/components/FloatingAILauncher'

const SIDEBAR_COLLAPSED_KEY = 'mahi.sidebar.collapsed'

export function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
    } catch {
      return false
    }
  })
  const toggleSidebarCollapsed = () =>
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0')
      } catch {
        /* storage unavailable — keep in-memory state */
      }
      return next
    })
  const location = useLocation()
  const chromeRef = useRef<HTMLDivElement>(null)
  const isPosRoute =
    location.pathname === '/sales/pos' ||
    location.pathname === '/sales/new' ||
    location.pathname === '/sales/exchanges/new'

  useLayoutEffect(() => {
    const el = chromeRef.current
    if (!el) return

    const update = () => {
      const height = Math.ceil(el.getBoundingClientRect().height)
      document.documentElement.style.setProperty('--app-header-height', `${height}px`)
    }

    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [isPosRoute])

  useEffect(() => {
    if (!isPosRoute) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [isPosRoute])

  return (
    <BreadcrumbLabelsProvider>
      <div className="flex h-screen overflow-hidden bg-background">
        <div className="hidden lg:block no-print">
          <AppSidebar
            collapsed={sidebarCollapsed}
            onToggleCollapsed={toggleSidebarCollapsed}
            className="fixed left-0 top-0 z-40 h-screen" />
        </div>

        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetContent side="left" className="z-[70] w-[260px] border-0 p-0">
            <AppSidebar onNavigate={() => setSidebarOpen(false)} className="h-full" />
          </SheetContent>
        </Sheet>

        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col transition-[margin] duration-200 print:ml-0',
            sidebarCollapsed ? 'lg:ml-[72px]' : 'lg:ml-[260px]',
          )}
        >
          <div ref={chromeRef} className="no-print shrink-0">
            <MobileTopBar onMenuClick={() => setSidebarOpen(true)} />
            <TopHeader />
          </div>

          <main
            className={cn(
              'min-h-0 flex-1 overflow-x-hidden',
              isPosRoute ? 'overflow-hidden pb-0 lg:pb-0' : 'overflow-y-auto pb-20 lg:pb-24',
            )}
          >
            <div
              className={cn(
                'mx-auto w-full max-w-[1366px]',
                isPosRoute
                  ? 'h-[calc(100dvh-var(--app-header-height,4rem))] min-h-0 overflow-hidden px-3 py-2 sm:px-4'
                  : 'px-4 py-5 sm:px-5 sm:py-6',
              )}
            >
              {!isPosRoute ? <AppBreadcrumbs /> : null}
              <Outlet />
            </div>
          </main>

          {!isPosRoute ? (
            <div className="no-print">
              <AppFooter />
            </div>
          ) : null}

          <div className="no-print">
            <FloatingAILauncher />
            <MobileBottomNav />
          </div>
        </div>
      </div>
    </BreadcrumbLabelsProvider>
  )
}
