import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BarChart3,
  Bolt,
  Boxes,
  PackagePlus,
  RotateCcw,
  ShoppingBag,
  Truck,
  History,
  MoreHorizontal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/features/auth/auth-session'
import { hasPermission, type Permission } from '@/lib/permissions'
import { cn } from '@/lib/utils'

export type HeaderQuickAction = {
  to: string
  label: string
  /** Short text shown on the header pill. */
  short: string
  icon: typeof ShoppingBag
  permission: Permission | Permission[]
  /** Tailwind classes for the colored pill button in the header. */
  color: string
}

export const HEADER_QUICK_ACTIONS: HeaderQuickAction[] = [
  {
    to: '/sales/pos',
    label: 'Open POS',
    short: 'POS',
    icon: ShoppingBag,
    permission: 'pos.create',
    color: 'bg-blue-700 hover:bg-blue-800 shadow-blue-700/30',
  },
  {
    to: '/sales',
    label: 'Sales History',
    short: 'Sales',
    icon: History,
    permission: 'sales.read',
    color: 'bg-pink-600 hover:bg-pink-700 shadow-pink-600/30',
  },
  {
    to: '/sales/returns',
    label: 'Sales Returns',
    short: 'Returns',
    icon: RotateCcw,
    permission: ['sales.read', 'sales.return.review'],
    color: 'bg-violet-600 hover:bg-violet-700 shadow-violet-600/30',
  },
  {
    to: '/purchases/new',
    label: 'Add Purchase',
    short: 'Purchase',
    icon: PackagePlus,
    permission: 'purchases.create',
    color: 'bg-orange-500 hover:bg-orange-600 shadow-orange-500/30',
  },
  {
    to: '/inventory/stock',
    label: 'Stock Overview',
    short: 'Stock',
    icon: Boxes,
    permission: 'inventory.read',
    color: 'bg-sky-500 hover:bg-sky-600 shadow-sky-500/30',
  },
  {
    to: '/reports',
    label: 'Reports',
    short: 'Reports',
    icon: BarChart3,
    permission: 'reports.read',
    color: 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/30',
  },
  {
    to: '/couriers/parcels',
    label: 'Book Parcel',
    short: 'Parcel',
    icon: Truck,
    permission: ['courier.manage', 'courier.book'],
    color: 'bg-teal-600 hover:bg-teal-700 shadow-teal-600/30',
  },
]

function useVisibleActions() {
  const { permissions } = useAuth()
  return HEADER_QUICK_ACTIONS.filter((a) => hasPermission(permissions, a.permission))
}

const PILL_CLASS =
  'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs font-semibold text-white shadow-md transition'
const GAP_PX = 6 // gap-1.5
const MORE_PX = 36 // "More" button width incl. gap

/**
 * Colored, rounded pill buttons shown directly in the top header.
 * Shows as many buttons as fit the available width; the rest go into a "More" menu,
 * so the row never overflows or pushes the header.
 */
export function QuickActionButtons({ className }: { className?: string }) {
  const visible = useVisibleActions()
  const containerRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const [fitCount, setFitCount] = useState(visible.length)

  useLayoutEffect(() => {
    const container = containerRef.current
    const measure = measureRef.current
    if (!container || !measure) return

    const compute = () => {
      const available = container.clientWidth
      const widths = Array.from(measure.children).map(
        (el) => (el as HTMLElement).getBoundingClientRect().width,
      )
      const total = widths.reduce((sum, w, i) => sum + w + (i ? GAP_PX : 0), 0)
      if (total <= available) {
        setFitCount(widths.length)
        return
      }
      let used = MORE_PX
      let count = 0
      for (const w of widths) {
        const next = used + w + (count ? GAP_PX : 0)
        if (next > available) break
        used = next
        count++
      }
      setFitCount(count)
    }

    compute()
    const ro = new ResizeObserver(compute)
    ro.observe(container)
    return () => ro.disconnect()
  }, [visible.length])

  if (!visible.length) return null

  const shown = visible.slice(0, fitCount)
  const overflow = visible.slice(fitCount)

  return (
    <div ref={containerRef} className={cn('relative flex min-w-0 flex-1 justify-end', className)}>
      {/* Hidden row used only to measure each button's natural width */}
      <div
        ref={measureRef}
        aria-hidden
        className="pointer-events-none invisible absolute left-0 top-0 flex gap-1.5"
      >
        {visible.map(({ to, short, icon: Icon }) => (
          <span key={to} className={PILL_CLASS}>
            <Icon className="h-4 w-4 shrink-0" />
            {short}
          </span>
        ))}
      </div>

      <nav aria-label="Quick actions" className="flex items-center gap-1.5 py-1">
        {shown.map(({ to, label, short, icon: Icon, color }) => (
          <Link
            key={to}
            to={to}
            title={label}
            className={cn(
              PILL_CLASS,
              'hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-1',
              color,
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {short}
          </Link>
        ))}

        {overflow.length > 0 ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="More quick actions"
                title="More quick actions"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-white shadow-md transition hover:bg-slate-900"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {overflow.map(({ to, label, icon: Icon, color }) => (
                <DropdownMenuItem key={to} asChild>
                  <Link to={to} className="flex items-center gap-2">
                    <span
                      className={cn(
                        'flex h-6 w-6 items-center justify-center rounded-full text-white',
                        color,
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    {label}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </nav>
    </div>
  )
}

/** Compact dropdown variant (kept for narrow layouts / reuse). */
export function QuickActionsMenu() {
  const visible = useVisibleActions()
  if (!visible.length) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" className="rounded-full bg-[#111111] hover:bg-[#E11D48]">
          <Bolt className="h-3.5 w-3.5" />
          Quick Actions
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Quick Actions</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {visible.map(({ to, label, icon: Icon }) => (
          <DropdownMenuItem key={to} asChild>
            <Link to={to} className="flex items-center gap-2">
              <Icon className="h-4 w-4 text-[#6B7280]" />
              {label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
