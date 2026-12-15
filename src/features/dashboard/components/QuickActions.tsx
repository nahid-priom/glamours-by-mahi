import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MoreHorizontal, Zap } from 'lucide-react'
import { useAuth } from '@/features/auth/auth-session'
import { hasPermission } from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { DASHBOARD_QUICK_ACTIONS } from '../lib/dashboard-quick-actions'
import { QuickActionCard } from './QuickActionCard'
import { DashboardPanel } from './DashboardPanel'

export function QuickActions() {
  const { permissions } = useAuth()
  const [moreOpen, setMoreOpen] = useState(false)

  const { primary, more } = useMemo(() => {
    const allowed = DASHBOARD_QUICK_ACTIONS.filter((a) =>
      a.permission ? hasPermission(permissions, a.permission) : true,
    )
    return {
      primary: allowed.filter((a) => a.group === 'primary'),
      more: allowed.filter((a) => a.group === 'more'),
    }
  }, [permissions])

  if (!primary.length && !more.length) return null

  return (
    <DashboardPanel
      title="Quick Actions"
      scope="Authorized shortcuts"
      className="h-auto"
      bodyClassName="!p-2.5 sm:!p-3"
    >
      <div className="mb-2 flex items-center gap-1.5 text-[var(--dash-brand)]">
        <Zap className="h-3.5 w-3.5" aria-hidden />
        <span className="sr-only">Quick actions</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {primary.map((action) => (
          <QuickActionCard
            key={action.id}
            title={action.title}
            icon={action.icon}
            color={action.color}
            route={action.route}
            featured={action.featured}
          />
        ))}
        {more.length > 0 ? (
          <div className="relative min-w-0">
            <button
              type="button"
              className={cn(
                'group flex min-h-[64px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-[var(--dash-border)] bg-white px-2 py-2 shadow-sm',
                'transition hover:-translate-y-0.5 hover:shadow-md',
              )}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              onClick={() => setMoreOpen((v) => !v)}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-[var(--dash-muted)]">
                <MoreHorizontal className="h-4 w-4" />
              </div>
              <span className="text-[11px] font-semibold text-[var(--dash-text)] sm:text-xs">More</span>
            </button>
            {moreOpen ? (
              <ul
                role="menu"
                className="absolute right-0 z-20 mt-1 min-w-[180px] rounded-[var(--dash-radius-control)] border border-[var(--dash-border)] bg-white p-1 shadow-lg"
              >
                {more.map((a) => (
                  <li key={a.id} role="none">
                    <Link
                      role="menuitem"
                      to={a.route}
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-[var(--dash-text)] hover:bg-[var(--dash-canvas)]"
                      onClick={() => setMoreOpen(false)}
                    >
                      <a.icon className="h-3.5 w-3.5 text-[var(--dash-muted)]" />
                      {a.title}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </DashboardPanel>
  )
}
