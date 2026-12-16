import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { Loader2, Pencil, Printer } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PermissionGate } from '@/components/permission-gate/PermissionGate'
import { useBreadcrumbLabel } from '@/components/breadcrumbs'
import { PrintFormatDialog } from '@/features/print/PrintFormatDialog'
import { formatBDT } from '@/lib/format'
import { queryKeys } from '@/lib/query/keys'
import { VoidSaleDialog } from '../components/VoidSaleDialog'
import { CollectDueDialog, type CollectDueTarget } from '../components/CollectDueDialog'
import { enterpriseReadable } from '@/components/enterprise-readable'
import { SaleItemsSection } from '../components/sale-items'
import { SaleCommissionPanel } from '../components/sale-commission'
import { TransactionDocumentsPanel } from '@/components/documents/TransactionDocumentsPanel'
import { getSale, getSaleTimeline, requestCorrection } from '../repositories/sales.repository'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useToast } from '@/components/ui/toast'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toastRpcError } from '@/lib/errors/rpc-error'

export function SaleDetailPage() {
  const { id = '' } = useParams()
  const { toast } = useToast()
  const qc = useQueryClient()
  const [printOpen, setPrintOpen] = useState(false)
  const [voidOpen, setVoidOpen] = useState(false)
  const [correctOpen, setCorrectOpen] = useState(false)
  const [collectOpen, setCollectOpen] = useState(false)
  const [reason, setReason] = useState('')

  const { data: sale, isLoading, error } = useQuery({
    queryKey: queryKeys.sale(id),
    queryFn: () => getSale(id),
    enabled: Boolean(id),
  })

  useBreadcrumbLabel(id, sale?.invoice_no)

  const { data: timeline = [] } = useQuery({
    queryKey: [...queryKeys.sale(id), 'timeline'],
    queryFn: () => getSaleTimeline(id),
    enabled: Boolean(id),
  })

  const correctMutation = useMutation({
    mutationFn: () => requestCorrection({ sale_id: id, reason: reason.trim() }),
    onSuccess: () => {
      toast('Correction requested')
      void qc.invalidateQueries({ queryKey: queryKeys.sale(id) })
      setCorrectOpen(false)
      setReason('')
    },
    onError: (e: Error) => toastRpcError(toast, e),
  })

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-text-muted">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading sale…
      </div>
    )
  }

  if (error || !sale) {
    return <p className="text-sm text-danger">Sale not found or failed to load.</p>
  }

  const items = (sale.sale_items ?? []).filter((i) => !i.deleted_at)
  const payments = (sale.sale_payments ?? []).filter((p) => !p.deleted_at)

  const collectTarget: CollectDueTarget | null = sale.customer_id
    ? {
        saleId: sale.id,
        customerId: sale.customer_id,
        invoiceNo: sale.invoice_no,
        grandTotal: Number(sale.grand_total),
        paidTotal: Number(sale.paid_total),
        dueTotal: Number(sale.due_total),
        branchId: sale.branch_id,
      }
    : null

  return (
    <div className="mx-auto w-full max-w-5xl min-w-0 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs text-text-muted">
            <Link to="/sales" className="hover:text-primary">
              Sales
            </Link>
            {' / '}
            {sale.invoice_no}
          </p>
          <h1 className="text-xl font-bold text-text-primary">{sale.invoice_no}</h1>
          <div className="mt-1 flex flex-wrap gap-2">
            <Badge variant="info">{sale.status}</Badge>
            <Badge>{sale.payment_status}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <PermissionGate permission={['sales.print', 'sales.read']}>
            <Button size="sm" variant="outline" onClick={() => setPrintOpen(true)}>
              <Printer className="mr-1.5 h-3.5 w-3.5" />
              Print
            </Button>
          </PermissionGate>
          <PermissionGate permission={['sales.update', 'sales.correct']}>
            {sale.status === 'completed' ? (
              <Button size="sm" variant="outline" asChild>
                <Link to={`/sales/${sale.id}/edit`}>
                  <Pencil className="mr-1.5 h-3.5 w-3.5" />
                  Edit
                </Link>
              </Button>
            ) : (
              <Button size="sm" variant="outline" disabled>
                <Pencil className="mr-1.5 h-3.5 w-3.5" />
                Edit
              </Button>
            )}
          </PermissionGate>
          <PermissionGate permission="sales.return.review">
            <Button size="sm" variant="outline" asChild>
              <Link to={`/sales/${sale.id}/return`}>Return</Link>
            </Button>
          </PermissionGate>
          {Number(sale.due_total) > 0 && sale.customer_id ? (
            <PermissionGate permission={['customer_due.collect', 'accounts.post']}>
              <Button size="sm" onClick={() => setCollectOpen(true)}>
                Collect Due
              </Button>
            </PermissionGate>
          ) : null}
          <PermissionGate permission="sales.correct">
            <Button size="sm" variant="outline" onClick={() => setCorrectOpen(true)}>
              Request correction
            </Button>
          </PermissionGate>
          <PermissionGate permission="sales.void">
            <Button
              size="sm"
              variant="ghost"
              className="text-danger"
              disabled={sale.status !== 'completed'}
              onClick={() => setVoidOpen(true)}
            >
              Void
            </Button>
          </PermissionGate>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-white p-3 text-sm">
          <p className="text-text-muted">Customer</p>
          <p className="font-medium">{sale.customers?.name ?? 'Walk-in'}</p>
          <p className="text-text-muted">{sale.customers?.phone}</p>
        </div>
        <div className="rounded-xl border border-border bg-white p-3 text-sm">
          <p className="text-text-muted">Branch</p>
          <p className="font-medium">{sale.branches?.name ?? '—'}</p>
          <p className="text-text-muted">{new Date(sale.created_at).toLocaleString()}</p>
        </div>
        <div className="rounded-xl border border-border bg-white p-3 text-sm">
          <p className="text-text-muted">Totals</p>
          <p className={enterpriseReadable.grandTotal}>
            {formatBDT(Number(sale.grand_total))}
          </p>
          <p className="text-success">Paid {formatBDT(Number(sale.paid_total))}</p>
          {Number(sale.due_total) > 0 ? (
            <p className="text-danger">Due {formatBDT(Number(sale.due_total))}</p>
          ) : null}
        </div>
      </div>

      {sale.note ? (
        <div className="rounded-xl border border-border bg-white p-3 text-sm">
          <p className="text-text-muted">Note</p>
          <p className="mt-0.5 text-text-primary">{sale.note}</p>
        </div>
      ) : null}

      <SaleItemsSection items={items} grandTotal={Number(sale.grand_total)} />

      <SaleCommissionPanel saleId={sale.id} />

      <TransactionDocumentsPanel entity="sale" entityId={sale.id} />

      <div className="rounded-xl border border-border bg-white">
        <div className="border-b border-border px-4 py-2 text-sm font-semibold">Payments</div>
        {payments.length === 0 ? (
          <p className="p-4 text-sm text-text-muted">No payments recorded.</p>
        ) : (
          <ul className="divide-y divide-border">
            {payments.map((p) => (
              <li key={p.id} className="flex justify-between px-4 py-2 text-sm">
                <span>
                  {p.method}
                  {p.reference ? ` · ${p.reference}` : ''}
                </span>
                <span className="font-medium">{formatBDT(Number(p.amount))}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-xl border border-border bg-white">
        <div className="border-b border-border px-4 py-2 text-sm font-semibold">Timeline</div>
        {timeline.length === 0 ? (
          <p className="p-4 text-sm text-text-muted">No activity or audit entries yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {timeline.map((e) => (
              <li key={`${e.source}-${e.id}`} className="px-4 py-2 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{e.message}</span>
                  <span className="text-xs text-text-muted">
                    {e.source} · {new Date(e.created_at).toLocaleString()}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <PrintFormatDialog saleId={sale.id} open={printOpen} onOpenChange={setPrintOpen} />
      <VoidSaleDialog saleId={sale.id} open={voidOpen} onOpenChange={setVoidOpen} />
      <CollectDueDialog target={collectTarget} open={collectOpen} onOpenChange={setCollectOpen} />

      <Dialog open={correctOpen} onOpenChange={setCorrectOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Request correction</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Input value={reason} onChange={(e) => setReason(e.target.value)} required />
            </div>
            <Button
              className="w-full"
              disabled={!reason.trim() || correctMutation.isPending}
              onClick={() => correctMutation.mutate()}
            >
              Submit request
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
