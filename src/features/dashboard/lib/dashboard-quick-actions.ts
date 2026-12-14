import {
  BarChart3,
  PackagePlus,
  Receipt,
  ShoppingBag,
  Sparkles,
  Tag,
  Truck,
  UserPlus,
  Warehouse,
  type LucideIcon,
} from 'lucide-react'
import type { Permission } from '@/lib/permissions'
import type { QuickActionColor } from '../components/QuickActionCard'

export type DashboardQuickAction = {
  id: string
  title: string
  route: string
  icon: LucideIcon
  color: QuickActionColor
  featured?: boolean
  permission?: Permission | Permission[]
  /** Primary row (6) vs More menu */
  group: 'primary' | 'more'
}

/**
 * Single SSOT for dashboard + (optionally) header quick actions.
 * Routes must exist; permissions gate UI only — server still enforces.
 */
export const DASHBOARD_QUICK_ACTIONS: DashboardQuickAction[] = [
  {
    id: 'pos',
    title: 'New Sale',
    route: '/sales/pos',
    icon: ShoppingBag,
    color: 'red',
    featured: true,
    permission: 'pos.create',
    group: 'primary',
  },
  {
    id: 'purchase',
    title: 'Purchase Order',
    route: '/purchases/new',
    icon: Truck,
    color: 'indigo',
    permission: 'purchases.create',
    group: 'primary',
  },
  {
    id: 'expense',
    title: 'Add Expense',
    route: '/accounts/expenses',
    icon: Receipt,
    color: 'orange',
    permission: ['expense.create', 'accounts.read'],
    group: 'primary',
  },
  {
    id: 'product',
    title: 'Add Product',
    route: '/products/new',
    icon: PackagePlus,
    color: 'blue',
    permission: ['products.create', 'products.read'],
    group: 'primary',
  },
  {
    id: 'parcel',
    title: 'Send Parcel',
    route: '/couriers/parcels',
    icon: Truck,
    color: 'cyan',
    permission: ['courier.book', 'courier.manage', 'courier.read'],
    group: 'primary',
  },
  {
    id: 'ai',
    title: 'Mahi AI Studio',
    route: '/ai/dashboard',
    icon: Sparkles,
    color: 'purple',
    group: 'primary',
  },
  {
    id: 'customer',
    title: 'Add Customer',
    route: '/customers/new',
    icon: UserPlus,
    color: 'cyan',
    permission: ['customers.manage', 'customers.read'],
    group: 'more',
  },
  {
    id: 'stock',
    title: 'Stock Update',
    route: '/inventory/adjustments',
    icon: Warehouse,
    color: 'orange',
    permission: 'inventory.adjust',
    group: 'more',
  },
  {
    id: 'flash',
    title: 'Flash Sale',
    route: '/website/homepage',
    icon: Tag,
    color: 'red',
    permission: 'settings.manage',
    group: 'more',
  },
  {
    id: 'reports',
    title: 'View Reports',
    route: '/reports',
    icon: BarChart3,
    color: 'purple',
    permission: 'reports.read',
    group: 'more',
  },
]
