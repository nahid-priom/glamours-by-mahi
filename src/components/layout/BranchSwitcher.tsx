import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2 } from 'lucide-react'
import { filterAmarBranches } from '@/config/amar-branches'
import { useAuth } from '@/features/auth/auth-session'
import { listDashboardBranches } from '@/features/dashboard/repositories/dashboard.repository'
import { queryKeys } from '@/lib/query/keys'
import { cn } from '@/lib/utils'

interface BranchSwitcherProps {
  className?: string
  /** When true, include an "All Branches" option (clears active branch). */
  allowAll?: boolean
  size?: 'sm' | 'md'
}

function invalidateBranchScopedQueries(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['products'] })
  void qc.invalidateQueries({ queryKey: ['pos-products'] })
  void qc.invalidateQueries({ queryKey: ['stock-overview'] })
  void qc.invalidateQueries({ queryKey: ['inventory'] })
  void qc.invalidateQueries({ queryKey: ['inventory-stock-breakdown'] })
  void qc.invalidateQueries({ queryKey: ['inventory-valuation-summary'] })
  void qc.invalidateQueries({ queryKey: ['inventory-branch-summary'] })
  void qc.invalidateQueries({ queryKey: ['inventory-low-stock'] })
  void qc.invalidateQueries({ queryKey: ['inventory-supplier-kpis'] })
  void qc.invalidateQueries({ queryKey: ['inventory-supplier-summary'] })
  void qc.invalidateQueries({ queryKey: ['low-stock'] })
  void qc.invalidateQueries({ queryKey: ['stock-ledger'] })
  void qc.invalidateQueries({ queryKey: ['product-catalog-kpis'] })
  void qc.invalidateQueries({ queryKey: queryKeys.accounts })
  void qc.invalidateQueries({ queryKey: ['sales'] })
  void qc.invalidateQueries({ queryKey: ['sales-kpis'] })
  void qc.invalidateQueries({ queryKey: ['sale-returns'] })
  void qc.invalidateQueries({ queryKey: ['sales-commissions'] })
  void qc.invalidateQueries({ queryKey: ['held-sales'] })
  void qc.invalidateQueries({ queryKey: ['purchases'] })
  void qc.invalidateQueries({ queryKey: ['purchase-returns'] })
  void qc.invalidateQueries({ queryKey: ['customers'] })
  void qc.invalidateQueries({ queryKey: ['customers-admin'] })
  void qc.invalidateQueries({ queryKey: ['customer-directory-summary'] })
  void qc.invalidateQueries({ queryKey: ['customer-directory-cards'] })
  void qc.invalidateQueries({ queryKey: ['suppliers'] })
  void qc.invalidateQueries({ queryKey: ['supplier-directory-summary'] })
  void qc.invalidateQueries({ queryKey: ['supplier-directory-cards'] })
  void qc.invalidateQueries({ queryKey: ['dashboard'] })
  void qc.invalidateQueries({ queryKey: queryKeys.dashboardBranches })
}

export function BranchSwitcher({ className, allowAll = true, size = 'sm' }: BranchSwitcherProps) {
  const { activeBranchId, setActiveBranchId, branchIds, profile, can } = useAuth()
  const qc = useQueryClient()
  // Super Admin/Owner sessions include '*' in permissions; hasPermission treats that as all keys.
  const canSeeAllBranches = can('settings.manage')

  const { data: branches = [] } = useQuery({
    queryKey: queryKeys.dashboardBranches,
    queryFn: listDashboardBranches,
    enabled: Boolean(profile),
    staleTime: 60_000,
  })

  // Explicit grants are the UI SSOT; settings.manage may list all org branches.
  // Empty grants for non-settings users must NOT fall back to every branch.
  // Always restrict to AmarSolution cutover branches (never legacy GGM/ZT).
  const amarBranches = filterAmarBranches(branches)
  const allowed = canSeeAllBranches
    ? amarBranches
    : branchIds.length
      ? amarBranches.filter((b) => branchIds.includes(b.id))
      : []

  const grantKey = branchIds.slice().sort().join(',')
  const allowedKey = allowed
    .map((b) => b.id)
    .slice()
    .sort()
    .join(',')
  const allowedIds = new Set(allowed.map((b) => b.id))

  // Active branch is UI context only — never keep a revoked/unauthorized/legacy selection.
  useEffect(() => {
    if (!activeBranchId) return
    if (allowedIds.has(activeBranchId)) return

    const fallback =
      (profile?.default_branch_id && allowedIds.has(profile.default_branch_id)
        ? profile.default_branch_id
        : null) ??
      (allowed[0]?.id ?? null)

    setActiveBranchId(fallback)
    invalidateBranchScopedQueries(qc)
  }, [
    activeBranchId,
    allowedKey,
    grantKey,
    profile?.default_branch_id,
    qc,
    setActiveBranchId,
  ])

  const value = activeBranchId && allowedIds.has(activeBranchId) ? activeBranchId : ''

  return (
    <label
      className={cn(
        'inline-flex items-center gap-1.5 rounded-xl border border-border bg-slate-50',
        size === 'sm' ? 'px-2 py-1' : 'px-3 py-1.5',
        className,
      )}
    >
      <Building2 className="h-3.5 w-3.5 shrink-0 text-text-muted" aria-hidden />
      <span className="sr-only">Branch</span>
      <select
        className={cn(
          'max-w-[160px] bg-transparent text-xs font-medium text-[#111111] outline-none',
          size === 'md' && 'max-w-[200px] text-sm',
        )}
        value={value}
        onChange={(e) => {
          const next = e.target.value || null
          setActiveBranchId(next)
          invalidateBranchScopedQueries(qc)
        }}
        aria-label="Select branch"
      >
        {allowAll ? <option value="">All Branches</option> : null}
        {allowed.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  )
}
