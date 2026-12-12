import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  MissingAmarDataBanner,
  hasMissingAmarData,
} from '@/components/shared/MissingAmarDataBanner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-session'
import { formatBDT } from '@/lib/format'
import { queryKeys } from '@/lib/query/keys'
import { PurchasePrintActions } from '../components/PurchasePrintActions'
import { purchasesRepository } from '../repositories/purchases.repository'

export function PurchaseHistoryPage() {
  const { activeBranchId } = useAuth()
  const { data = [], isLoading, error } = useQuery({
    queryKey: queryKeys.purchases({ branchId: activeBranchId ?? null, limit: 200 }),
    queryFn: () =>
      purchasesRepository.listPurchases({
        limit: 200,
        branchId: activeBranchId ?? null,
      }),
  })

  const missingCount = data.filter((p) =>
    hasMissingAmarData(p.note, (p.suppliers as { name?: string } | null)?.name),
  ).length

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111827]">Purchases</h1>
          <p className="text-sm text-[#6B7280]">
            {activeBranchId
              ? 'Purchase invoices for the selected branch.'
              : 'Purchase invoices across all branches.'}
          </p>
        </div>
        <Button asChild size="sm">
          <Link to="/purchases/new">New purchase</Link>
        </Button>
      </div>

      {missingCount > 0 ? (
        <MissingAmarDataBanner
          detail={`${missingCount} purchase(s) in this view have incomplete Amar line/party data. Header amounts are kept.`}
        />
      ) : null}

      {isLoading ? <p className="text-sm text-[#6B7280]">Loading…</p> : null}
      {error ? <p className="text-sm text-[#E11D48]">Could not load purchases.</p> : null}
      {!isLoading && data.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white p-8 text-center text-sm text-[#6B7280]">
          No purchases yet{activeBranchId ? ' for this branch' : ''}.
        </div>
      ) : null}
      <ul className="space-y-2">
        {data.map((p) => {
          const supplier = p.suppliers as unknown as { name: string } | null
          const missing = hasMissingAmarData(p.note, supplier?.name)
          return (
            <li key={p.id}>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-white px-4 py-3 hover:border-[#E11D48]/40">
                <Link to={`/purchases/${p.id}`} className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{p.invoice_no}</p>
                    {missing ? (
                      <Badge variant="warning" className="text-[10px]">
                        Missing Amar data
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-[#9CA3AF]">
                    {supplier?.name || 'Supplier'} · {p.payment_status} ·{' '}
                    {p.completed_at ? new Date(p.completed_at).toLocaleString() : '—'}
                  </p>
                </Link>
                <div className="flex items-center gap-2">
                  <p className="font-semibold">{formatBDT(Number(p.grand_total))}</p>
                  <PurchasePrintActions purchaseId={p.id} />
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
