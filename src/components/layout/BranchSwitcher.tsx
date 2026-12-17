import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Check, ChevronDown } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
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

  const current = allowed.find((b) => b.id === value)
  const currentLabel = current ? amarBranchSwitcherLabel(current) : 'Select branch'

  const selectBranch = (next: string) => {
    if (!next || next === value || !allowedIds.has(next)) return
    setActiveBranchId(next)
    invalidateBranchScopedQueries(qc)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Branch: ${currentLabel}. Change branch`}
          disabled={allowed.length <= 1}
          className={cn(
            'group inline-flex min-w-0 items-center gap-2 rounded-full border border-rose-100 bg-white text-left shadow-sm transition',
            'hover:border-[#E11D48]/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48]/40',
            'data-[state=open]:border-[#E11D48] data-[state=open]:ring-2 data-[state=open]:ring-[#E11D48]/15',
            'disabled:cursor-default disabled:hover:shadow-sm',
            size === 'sm' ? 'h-9 py-1 pl-1 pr-2.5' : 'h-10 py-1 pl-1 pr-3',
            className,
          )}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#E11D48] to-[#be123c] text-white shadow-sm shadow-rose-500/30">
            <Building2 className="h-3.5 w-3.5" aria-hidden />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#E11D48]">
              Branch
            </span>
            <span
              className={cn(
                'block truncate font-semibold text-[#0f172a]',
                size === 'sm' ? 'max-w-[150px] text-xs' : 'max-w-[200px] text-sm',
              )}
            >
              {currentLabel}
            </span>
          </span>
          {allowed.length > 1 ? (
            <ChevronDown
              className="h-3.5 w-3.5 shrink-0 text-slate-400 transition group-data-[state=open]:rotate-180 group-data-[state=open]:text-[#E11D48]"
              aria-hidden
            />
          ) : null}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-64 overflow-hidden rounded-2xl border border-rose-100 p-0 shadow-xl shadow-slate-900/10"
      >
        <div className="bg-gradient-to-r from-[#0f172a] to-[#1e2139] px-4 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">
            Switch branch
          </p>
          <p className="truncate text-xs font-medium text-white">{currentLabel}</p>
        </div>
        <div className="max-h-72 overflow-y-auto p-1.5">
          {allowed.map((b) => {
            const selected = b.id === value
            return (
              <DropdownMenuItem
                key={b.id}
                onSelect={() => selectBranch(b.id)}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm',
                  selected
                    ? 'bg-rose-50 font-semibold text-[#E11D48] focus:bg-rose-50 focus:text-[#E11D48]'
                    : 'text-slate-700 focus:bg-slate-50',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                    selected ? 'bg-[#E11D48] text-white' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  <Building2 className="h-3.5 w-3.5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1 truncate">{amarBranchSwitcherLabel(b)}</span>
                {selected ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : null}
              </DropdownMenuItem>
            )
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
