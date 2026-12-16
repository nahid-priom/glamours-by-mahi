import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  MissingAmarDataBanner,
  hasMissingAmarData,
} from '@/components/shared/MissingAmarDataBanner'
import { Plus } from 'lucide-react'
import { PermissionGate } from '@/components/permission-gate/PermissionGate'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/auth-session'
import { queryKeys } from '@/lib/query/keys'
import {
  PurchaseHistoryMobileCards,
  PurchaseHistoryTable,
  type PurchaseHistoryRow,
} from '../components/PurchaseHistoryTable'
import { purchasesRepository } from '../repositories/purchases.repository'

export function PurchaseHistoryPage() {
  const { activeBranchId } = useAuth()
  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: queryKeys.purchases({ branchId: activeBranchId ?? null, limit: 200 }),
    queryFn: () =>
      purchasesRepository.listPurchases({
        limit: 200,
        branchId: activeBranchId ?? null,
      }),
  })

  const rows: PurchaseHistoryRow[] = data.map((p) => {
    const supplierName = (p.suppliers as { name?: string } | null)?.name ?? null
    return {
      id: p.id,
      invoice_no: p.invoice_no,
      status: p.status,
      payment_status: p.payment_status,
      grand_total: p.grand_total,
      paid_total: p.paid_total,
      due_total: p.due_total,
      completed_at: p.completed_at,
      created_at: p.created_at,
      supplierName,
      missingData: hasMissingAmarData(p.note, supplierName ?? undefined),
    }
  })
  const missingCount = rows.filter((r) => r.missingData).length

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Purchases</h1>
          <p className="text-sm text-text-muted">
            {activeBranchId
              ? 'Purchase invoices, payments and supplier dues for the selected branch.'
              : 'Purchase invoices, payments and supplier dues across all branches.'}
          </p>
        </div>
        <PermissionGate permission="purchases.create">
          <Button asChild size="sm">
            <Link to="/purchases/new">
              <Plus className="h-3.5 w-3.5" />
              New Purchase
            </Link>
          </Button>
        </PermissionGate>
      </div>

      {missingCount > 0 ? (
        <MissingAmarDataBanner
          detail={`${missingCount} purchase(s) in this view have incomplete Amar line/party data. Header amounts are kept.`}
        />
      ) : null}

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full rounded-xl" />
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-dashed border-border bg-white p-10 text-center">
          <p className="font-medium text-text-primary">Unable to load purchases.</p>
          <Button className="mt-3" variant="outline" onClick={() => void refetch()}>
            Try Again
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white p-10 text-center">
          <p className="font-medium text-text-primary">
            No purchases yet{activeBranchId ? ' for this branch' : ''}.
          </p>
          <PermissionGate permission="purchases.create">
            <Button className="mt-3" asChild>
              <Link to="/purchases/new">Create New Purchase</Link>
            </Button>
          </PermissionGate>
        </div>
      ) : (
        <>
          <PurchaseHistoryTable rows={rows} />
          <PurchaseHistoryMobileCards rows={rows} />
          <p className="text-sm text-text-muted">
            Showing {rows.length.toLocaleString('en-US')} latest purchases
          </p>
        </>
      )}
    </div>
  )
}
