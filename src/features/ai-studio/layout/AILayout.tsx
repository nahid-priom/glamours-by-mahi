import { useMemo } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  BarChart3,
  BookImage,
  Cpu,
  LayoutDashboard,
  Rocket,
  Settings2,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAIPermissions } from '../hooks/use-ai-permissions'

type NavItem = {
  to: string
  label: string
  icon: typeof Sparkles
  show: boolean
}

export function AILayout() {
  const perms = useAIPermissions()
  const location = useLocation()
  const navigate = useNavigate()

  const nav = useMemo<NavItem[]>(
    () => [
      { to: '/ai/dashboard', label: 'Dashboard', icon: LayoutDashboard, show: perms.canAccess },
      { to: '/ai/studio', label: 'Studio', icon: Wand2, show: perms.canGenerate },
      {
        to: '/ai/library',
        label: 'Library',
        icon: BookImage,
        show: perms.canViewJobs,
      },
      {
        to: '/ai/public-50',
        label: 'Public 50',
        icon: Rocket,
        show: perms.canGenerate || perms.canPublish,
      },
      {
        to: '/ai/training',
        label: 'Training',
        icon: Sparkles,
        show: perms.canManagePrompts,
      },
      { to: '/ai/models', label: 'Models', icon: Cpu, show: perms.canManageModels },
      { to: '/ai/usage', label: 'Usage', icon: BarChart3, show: perms.canViewUsage },
      { to: '/ai/settings', label: 'Settings', icon: Settings2, show: perms.canManageSettings },
    ],
    [perms],
  )

  const backHref = useMemo(() => {
    const ref = typeof document !== 'undefined' ? document.referrer : ''
    if (ref && /\/products(\/|$)/.test(ref)) return -1 as const
    return '/dashboard'
  }, [])

  function onBack() {
    if (backHref === -1) {
      navigate(-1)
      return
    }
    navigate('/dashboard')
  }

  return (
    <div className="flex min-h-screen bg-[#FAFAFA] text-[#111827]">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-border bg-white px-3 py-5 lg:flex">
        <p className="px-2 text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
          Mahi AI Studio
        </p>
        <nav className="mt-4 space-y-0.5">
          {nav
            .filter((item) => item.show)
            .map((item) => {
              const Icon = item.icon
              const active = location.pathname === item.to
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition',
                    active
                      ? 'bg-primary/10 text-primary'
                      : 'text-[#4B5563] hover:bg-slate-50 hover:text-primary',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  {item.label}
                </Link>
              )
            })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-white px-4 py-3">
          <StudioBrand />
          <Button type="button" variant="outline" size="sm" onClick={onBack}>
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back to ERP
          </Button>
        </header>

        <div className="border-b border-border bg-white px-4 py-2 lg:hidden">
          <div className="flex gap-1 overflow-x-auto pb-1">
            {nav
              .filter((item) => item.show)
              .map((item) => {
                const active = location.pathname === item.to
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={cn(
                      'whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold',
                      active ? 'bg-primary text-white' : 'bg-slate-100 text-[#4B5563]',
                    )}
                  >
                    {item.label}
                  </Link>
                )
              })}
          </div>
        </div>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

function StudioBrand() {
  return (
    <div className="flex items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-white">
        <Sparkles className="h-4 w-4" aria-hidden />
      </span>
      <div>
        <p className="text-sm font-bold tracking-wide text-primary">MAHI AI STUDIO</p>
        <p className="text-[10px] text-[#6B7280]">Product imagery &amp; prompts</p>
      </div>
    </div>
  )
}