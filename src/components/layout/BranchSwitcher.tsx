import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2 } from 'lucide-react'
import {
  AMAR_HEAD_OFFICE_BRANCH_ID,
  amarBranchSwitcherLabel,
  filterAmarBranches,
} from '@/config/amar-branches'
import { useAuth } from '@/features/auth/auth-session'
import { listDashboardBranches } from '@/features/dashboard/repositories/dashboard.repository'
import { queryKeys } from '@/lib/query/keys'
import { cn } from '@/lib/utils'

interface BranchSwitcherProps {
  className?: string
  /**
   * @deprecated All Branches is removed from the Amar switcher.
   * Kept optional for call-site compatibility; ignored.
   */
  allowAll?: boolean
  size?: 'sm' | 'md'
}

/** Drop previous-branch cache so money/stock from another branch cannot flash. */
function invalidateBranchScopedQueries(qc: ReturnType<typeof useQueryClient>) {
  const prefixes = [
    ['products'],
    ['pos-products'],
    ['stock-overview'],
    ['inventory'],
    ['inventory-stock-breakdown'],
    ['inventory-valuation-summary'],
    ['inventory-branch-summary'],
    ['inventory-low-stock'],
    ['inventory-supplier-kpis'],
    ['inventory-supplier-summary'],
    ['low-stock'],
    ['stock-ledger'],
    ['product-catalog-kpis'],
    queryKeys.accounts,
    ['sales'],
    ['sales-kpis'],
    ['sale-returns'],
    ['sales-commissions'],
    ['held-sales'],
    ['purchases'],
    ['purchase-returns'],
    ['customers'],
    ['customers-admin'],
    ['customer-directory-summary'],
    ['customer-directory-cards'],
    ['suppliers'],
    ['supplier-directory-summary'],
    ['supplier-directory-cards'],
    ['dashboard'],
    ['report'],
  ] as const
  for (const queryKey of prefixes) {
    void qc.removeQueries({ queryKey: [...queryKey] })
  }
}

/**
 * Amar Solutions branch switcher (exact 1–5 IDs).
 * Head Office first, then Showroom 01–04. No "All Branches".
 */
export function BranchSwitcher({ className, size = 'sm' }: BranchSwitcherProps) {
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

  // Explicit grants are the UI SSOT; settings.manage may list all Amar branches.
  // Empty grants for non-settings users must NOT fall back to every branch.
  // Always restrict to AmarSolution cutover branches (never legacy GGM/ZT).
  // Order is Amar 1–5 (HQ → Showroom 01–04) via filterAmarBranches.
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

  // Always require a concrete Amar branch — never keep All Branches / revoked / legacy.
  useEffect(() => {
    if (!allowed.length) return

    if (activeBranchId && allowedIds.has(activeBranchId)) return

    const preferredFallback =
      (profile?.default_branch_id && allowedIds.has(profile.default_branch_id)
        ? profile.default_branch_id
        : null) ??
      (allowedIds.has(AMAR_HEAD_OFFICE_BRANCH_ID) ? AMAR_HEAD_OFFICE_BRANCH_ID : null) ??
      allowed[0]!.id

    setActiveBranchId(preferredFallback)
    invalidateBranchScopedQueries(qc)
    // allowedIds / allowed derived from allowedKey + grantKey
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional key-based deps
  }, [
    activeBranchId,
    allowedKey,
    grantKey,
    profile?.default_branch_id,
    qc,
    setActiveBranchId,
  ])

  const value =
    activeBranchId && allowedIds.has(activeBranchId)
      ? activeBranchId
      : allowedIds.has(AMAR_HEAD_OFFICE_BRANCH_ID)
        ? AMAR_HEAD_OFFICE_BRANCH_ID
        : (allowed[0]?.id ?? '')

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
          'max-w-[180px] bg-transparent text-xs font-medium text-[#111111] outline-none',
          size === 'md' && 'max-w-[220px] text-sm',
        )}
        value={value}
        onChange={(e) => {
          const next = e.target.value
          if (!next || !allowedIds.has(next)) return
          setActiveBranchId(next)
          invalidateBranchScopedQueries(qc)
        }}
        aria-label="Select branch"
      >
        {allowed.map((b) => (
          <option key={b.id} value={b.id}>
            {amarBranchSwitcherLabel(b)}
          </option>
        ))}
      </select>
    </label>
  )
}
