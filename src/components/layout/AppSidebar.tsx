import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { NavLink, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  ShoppingBag,
  Boxes,
  Truck,
  Users,
  Warehouse,
  Building2,
  Wallet,
  UserCog,
  BarChart3,
  Settings,
  ChevronDown,
  Sparkles,
  Shield,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { BrandMark } from '@/components/brand/BrandMark'
import { PoweredByCodeBondhu } from '@/components/brand/PoweredByCodeBondhu'
import { cn } from '@/lib/utils'
import { useAuth } from '@/features/auth/auth-session'
import { hasAnyModuleAccess, hasPermission, type Permission } from '@/lib/permissions'
import { supabase } from '@/lib/supabase/client'

type NavItem = { to: string; label: string; end?: boolean; permission?: Permission | Permission[]; module?: string }
type NavGroup = {
  id: string
  label: string
  icon: typeof LayoutDashboard
  to?: string
  end?: boolean
  module?: string
  permission?: Permission | Permission[]
  children?: NavItem[]
}

/** Exported for nav smoke tests — do not mutate at runtime. */
export const SIDEBAR_NAV_GROUPS: NavGroup[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    to: '/dashboard',
    end: true,
    module: 'dashboard',
  },
  {
    id: 'sales',
    label: 'Sales',
    icon: ShoppingBag,
    module: 'sales',
    children: [
      { to: '/sales/pos', label: 'POS', permission: 'pos.create' },
      { to: '/sales', label: 'Sales History', end: true, permission: 'sales.read' },
      { to: '/sales/online-orders', label: 'Online Orders', permission: 'orders.read' },
      { to: '/sales/exchanges', label: 'Exchanges', permission: ['exchange.read', 'exchange.create'] },
      { to: '/sales/returns', label: 'Sales Returns', permission: ['sales.read', 'sales.return.review'] },
      { to: '/sales/collections', label: 'Due Collection', permission: 'sales.read' },
      { to: '/sales/held', label: 'Held Sales', permission: 'pos.create' },
    ],
  },
  {
    id: 'staff',
    label: 'My Workspace',
    icon: Sparkles,
    module: 'staff',
    children: [
      {
        to: '/staff/dashboard',
        label: 'Dashboard',
        end: true,
        permission: ['staff.dashboard.read', 'moderator.dashboard.read'],
      },
      {
        to: '/staff/my-sales',
        label: 'My Sales',
        permission: ['staff.sales.read_own', 'sales.read'],
      },
      {
        to: '/staff/my-orders',
        label: 'My Orders',
        permission: ['staff.sales.read_own', 'orders.read'],
      },
      {
        to: '/staff/my-commission',
        label: 'My Commission',
        permission: ['staff.commission.read_own', 'sales.commission.read'],
      },
      {
        to: '/staff/my-targets',
        label: 'My Targets',
        permission: ['staff.targets.read_own', 'staff.dashboard.read'],
      },
      {
        to: '/staff/follow-ups',
        label: 'Follow-ups',
        permission: 'staff.follow_ups.manage',
      },
      {
        to: '/staff/my-customers',
        label: 'My Customers',
        permission: ['staff.dashboard.read', 'customers.read'],
      },
      {
        to: '/moderator',
        label: 'Order intake',
        end: true,
        permission: 'moderator.dashboard.read',
      },
      {
        to: '/moderator/orders/new',
        label: 'New Order',
        permission: 'moderator.order.create',
      },
      {
        to: '/staff/profile',
        label: 'Profile',
        permission: ['staff.dashboard.read', 'moderator.dashboard.read'],
      },
    ],
  },
  {
    id: 'inventory',
    label: 'Products & Inventory',
    icon: Boxes,
    module: 'products',
    children: [
      { to: '/products', label: 'Products', end: true, permission: 'products.read' },
      { to: '/products/categories', label: 'Categories', permission: 'products.read' },
      { to: '/products/subcategories', label: 'Subcategories', permission: 'products.read' },
      { to: '/products/brands', label: 'Brands', permission: 'products.read' },
      { to: '/products/variants', label: 'Variants', permission: 'products.read' },
      { to: '/inventory/stock', label: 'Inventory Overview', permission: 'inventory.read' },
      { to: '/inventory/ledger', label: 'Stock Ledger', permission: 'inventory.read' },
      { to: '/inventory/adjustments', label: 'Stock Adjustment', permission: 'inventory.adjust' },
      { to: '/inventory/transfers', label: 'Stock Transfer', permission: 'inventory.transfer' },
      { to: '/inventory/low-stock', label: 'Low Stock', permission: 'inventory.read' },
    ],
  },
  {
    id: 'purchases',
    label: 'Purchases',
    icon: Warehouse,
    module: 'purchases',
    children: [
      { to: '/purchases/new', label: 'New Purchase', permission: 'purchases.create' },
      { to: '/purchases', label: 'Purchase History', end: true, permission: 'purchases.read' },
      { to: '/purchases/returns', label: 'Purchase Returns', permission: 'purchases.read' },
      { to: '/purchases/payments', label: 'Supplier Payments', permission: 'purchases.read' },
    ],
  },
  {
    id: 'suppliers',
    label: 'Suppliers',
    icon: Building2,
    to: '/suppliers',
    module: 'suppliers',
  },
  {
    id: 'customers',
    label: 'Customers',
    icon: Users,
    to: '/customers',
    module: 'customers',
  },
  {
    id: 'courier',
    label: 'Courier',
    icon: Truck,
    module: 'courier',
    children: [
      { to: '/couriers', label: 'Courier Companies', end: true, permission: 'courier.read' },
      { to: '/couriers/parcels', label: 'Parcel Booking', permission: ['courier.manage', 'courier.book'] },
      {
        to: '/couriers/tracking',
        label: 'Delivery Tracking',
        permission: ['courier.read', 'courier.book', 'courier.settle', 'courier.cancel', 'orders.fulfil'],
      },
      { to: '/couriers/returns', label: 'Return Requests', permission: 'sales.return.review' },
      { to: '/couriers/settlements', label: 'Courier Settlements', permission: ['courier.read', 'courier.settle'] },
    ],
  },
  {
    id: 'accounts',
    label: 'Accounts & Finance',
    icon: Wallet,
    module: 'accounts',
    children: [
      { to: '/accounts', label: 'Accounts Management', end: true, permission: 'accounts.read' },
      {
        to: '/accounts/dues',
        label: 'Due Management',
        permission: ['accounts.read', 'customer_due.collect', 'supplier_due.pay'],
      },
      {
        to: '/accounts/profit-loss',
        label: 'Profit & Loss',
        permission: ['accounts.read', 'profit_loss.read'],
      },
    ],
  },
  {
    id: 'hr',
    label: 'HR & Payroll',
    icon: UserCog,
    module: 'hr',
    children: [
      { to: '/hr/employees', label: 'Employees' },
      { to: '/hr/attendance', label: 'Attendance' },
      { to: '/hr/leaves', label: 'Leave' },
      { to: '/hr/payroll', label: 'Payroll' },
      { to: '/hr/commissions', label: 'Commissions', permission: 'sales.commission.read' },
      { to: '/hr/commission-settings', label: 'Commission Settings', permission: 'sales.commission.manage' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    icon: BarChart3,
    to: '/reports',
    module: 'reports',
  },
  {
    id: 'stores',
    label: 'Stores',
    icon: Building2,
    to: '/stores',
    module: 'stores',
  },
  {
    id: 'administration',
    label: 'Administration',
    icon: Shield,
    module: 'administration',
    children: [
      {
        to: '/administration',
        label: 'Overview',
        end: true,
        permission: ['administration.read', 'administration.users.read', 'settings.manage'],
      },
      {
        to: '/administration/users',
        label: 'Users',
        permission: ['administration.users.read', 'settings.manage'],
      },
      {
        to: '/administration/roles',
        label: 'Roles',
        permission: ['administration.roles.manage', 'settings.manage'],
      },
      {
        to: '/administration/permissions',
        label: 'Permissions',
        permission: ['administration.permissions.read', 'settings.manage'],
      },
      {
        to: '/administration/activity',
        label: 'Activity',
        permission: ['administration.activity.read', 'audit.read'],
      },
      {
        to: '/administration/targets',
        label: 'Staff Targets',
        permission: ['staff.targets.manage', 'settings.manage'],
      },
    ],
  },
  {
    id: 'ai',
    label: 'Mahi AI Studio',
    icon: Sparkles,
    module: 'ai',
    to: '/ai/dashboard',
    permission: 'ai.access',
    children: [
      { to: '/ai/dashboard', label: 'Dashboard', permission: 'ai.access' },
      { to: '/ai/studio', label: 'Product Studio', permission: 'ai.generate' },
      { to: '/ai/library', label: 'Image Library', permission: ['ai.view_own', 'ai.view_all'] },
      { to: '/ai/training', label: 'AI Training', permission: 'ai.manage_prompts' },
      { to: '/ai/models', label: 'Fashion Models', permission: 'ai.manage_models' },
      { to: '/ai/usage', label: 'Usage', permission: 'ai.view_usage' },
      { to: '/ai/settings', label: 'AI Settings', permission: 'ai.manage_settings' },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    module: 'settings',
    children: [
      { to: '/settings', label: 'General', end: true, permission: 'settings.manage' },
      {
        to: '/settings/website/navbar',
        label: 'Website',
        permission: ['website.hero.read', 'website.manage', 'settings.manage'],
      },
      {
        to: '/settings/data-reset',
        label: 'Data Reset',
        permission: 'settings.data_reset',
      },
    ],
  },
]

function itemAllowed(
  permissions: string[],
  item: { permission?: Permission | Permission[]; module?: string },
  parentModule?: string,
) {
  if (item.permission) return hasPermission(permissions, item.permission)
  if (item.module) return hasAnyModuleAccess(permissions, item.module)
  if (parentModule) return hasAnyModuleAccess(permissions, parentModule)
  return true
}

interface AppSidebarProps {
  onNavigate?: () => void
  className?: string
  /** Icon-only rail (desktop). Groups link to their first page; labels show as tooltips. */
  collapsed?: boolean
  /** When provided, shows the minimize / expand button inside the sidebar. */
  onToggleCollapsed?: () => void
}

function isOwnerOrSuperAdmin(roleName: string | null | undefined) {
  const n = (roleName ?? '').trim().toLowerCase()
  return n === 'super admin' || n === 'owner'
}

export function AppSidebar({
  onNavigate,
  className,
  collapsed = false,
  onToggleCollapsed,
}: AppSidebarProps) {
  const location = useLocation()
  const { permissions, profile } = useAuth()

  const { data: linkedEmployeeId } = useQuery({
    queryKey: ['sidebar-linked-employee', profile?.id],
    enabled: Boolean(profile?.id) && !isOwnerOrSuperAdmin(profile?.role_name),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('employees')
        .select('id')
        .eq('profile_id', profile!.id)
        .is('deleted_at', null)
        .maybeSingle()
      if (error) throw error
      return data?.id ?? null
    },
  })

  const visibleGroups = useMemo(() => {
    // Hide for owners; also hide once we know the user has no linked employee row.
    const hidePersonalWorkspace =
      isOwnerOrSuperAdmin(profile?.role_name) || linkedEmployeeId === null
    return SIDEBAR_NAV_GROUPS
      .map((group) => {
        // My Workspace is a personal employee portal — not for Super Admin / Owner chrome.
        if (group.id === 'staff' && hidePersonalWorkspace) return null
        if (!itemAllowed(permissions, group)) return null
        if (!group.children) return group
        const children = group.children.filter((c) => itemAllowed(permissions, c, group.module))
        if (!children.length) return null
        return { ...group, children }
      })
      .filter(Boolean) as NavGroup[]
  }, [permissions, profile?.role_name, linkedEmployeeId])

  const activeGroup = useMemo(() => {
    return visibleGroups.find((g) => {
      if (g.to && (g.end ? location.pathname === g.to : location.pathname.startsWith(g.to))) return true
      return g.children?.some((c) =>
        c.end ? location.pathname === c.to : location.pathname.startsWith(c.to),
      )
    })?.id
  }, [location.pathname, visibleGroups])

  const [expanded, setExpanded] = useState<string | null>(activeGroup ?? 'dashboard')

  if (collapsed) {
    return (
      <aside
        className={cn('flex h-full w-[72px] min-w-0 flex-col bg-sidebar text-white', className)}
        style={{ background: 'linear-gradient(180deg, #0f172a 0%, #1e2139 100%)' }}
      >
        <div className="flex flex-col items-center gap-2 border-b border-white/10 py-3">
          <div className="brand-gradient-border flex h-9 w-9 items-center justify-center rounded-xl bg-[#E11D48]">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          {onToggleCollapsed ? (
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-[#E11D48] hover:border-[#E11D48]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 py-3">
          {visibleGroups.map((group) => {
            const Icon = group.icon
            const target = group.to ?? group.children?.[0]?.to ?? '/'
            const isActive = activeGroup === group.id
            return (
              <NavLink
                key={group.id}
                to={target}
                end={group.end}
                onClick={onNavigate}
                title={group.label}
                aria-label={group.label}
                className={cn(
                  'flex h-11 w-full items-center justify-center rounded-xl transition-all',
                  isActive
                    ? 'bg-gradient-to-r from-[#E11D48] to-[#ef4444] text-white shadow-lg shadow-primary/20'
                    : 'text-white/60 hover:bg-white/10 hover:text-white',
                )}
              >
                <Icon className="h-5 w-5 shrink-0" />
              </NavLink>
            )
          })}
        </nav>
      </aside>
    )
  }

  return (
    <aside
      className={cn('flex h-full w-[260px] min-w-0 flex-col bg-sidebar text-white', className)}
      style={{ background: 'linear-gradient(180deg, #0f172a 0%, #1e2139 100%)' }}
    >
      <div className="flex items-center gap-2.5 border-b border-white/10 py-4 pl-5 pr-3">
        <div className="brand-gradient-border flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E11D48]">
          <Sparkles className="h-5 w-5 text-white" />
        </div>
        <BrandMark variant="compact" light animate className="min-w-0 flex-1" />
        {onToggleCollapsed ? (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label="Minimize sidebar"
            title="Minimize sidebar"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-[#E11D48] hover:border-[#E11D48]"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        {visibleGroups.map((group) => {
          const Icon = group.icon
          const isOpen = expanded === group.id
          if (!group.children) {
            return (
              <NavLink
                key={group.id}
                to={group.to!}
                end={group.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                    isActive
                      ? 'bg-gradient-to-r from-[#E11D48] to-[#ef4444] text-white shadow-lg shadow-primary/20'
                      : 'text-white/60 hover:bg-white/5 hover:text-white',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{group.label}</span>
              </NavLink>
            )
          }

          return (
            <div key={group.id} className="pt-1">
              <button
                type="button"
                onClick={() => setExpanded((prev) => (prev === group.id ? null : group.id))}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  isOpen || activeGroup === group.id
                    ? 'bg-white/10 text-white'
                    : 'text-white/60 hover:bg-white/5 hover:text-white',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 truncate text-left">{group.label}</span>
                <ChevronDown className={cn('h-4 w-4 transition', isOpen && 'rotate-180')} />
              </button>
              {isOpen && (
                <div className="ml-3 space-y-0.5 border-l border-white/10 pl-3 pt-1">
                  {group.children.map((child) => (
                    <NavLink
                      key={child.to}
                      to={child.to}
                      end={child.end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          'block rounded-lg px-3 py-2 text-xs font-medium transition',
                          isActive ? 'bg-[#E11D48] text-white' : 'text-white/55 hover:bg-white/5 hover:text-white',
                        )
                      }
                    >
                      {child.label}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </nav>

      <div className="mx-3 mb-3 mt-auto rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-center">
        <PoweredByCodeBondhu size="xs" className="text-white/45 [&_.brand-gradient-text]:text-[10px]" />
      </div>
    </aside>
  )
}
