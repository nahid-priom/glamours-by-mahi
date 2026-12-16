import { useNavigate } from 'react-router-dom'
import { Eye } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatBDT, formatInvoiceDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PurchasePrintActions } from './PurchasePrintActions'

export type PurchaseHistoryRow = {
  id: string
  invoice_no: string
  status: string
  payment_status: string
  grand_total: number | string
  paid_total: number | string
  due_total: number | string
  completed_at: string | null
  created_at: string
  supplierName: string | null
  missingData: boolean
}

type PurchaseBadge = {
  label: string
  variant: 'success' | 'warning' | 'danger' | 'info' | 'default'
}

/** Single user-friendly badge (mirrors the Sales history status column). */
export function purchaseBadge(row: Pick<PurchaseHistoryRow, 'status' | 'payment_status'>): PurchaseBadge {
  if (row.status === 'voided') return { label: 'Voided', variant: 'default' }
  if (row.status === 'cancelled') return { label: 'Cancelled', variant: 'default' }
  if (row.status === 'draft') return { label: 'Draft', variant: 'default' }
  if (row.payment_status === 'paid' || row.payment_status === 'overpaid') {
    return { label: 'Paid', variant: 'success' }
  }
  if (row.payment_status === 'partial') return { label: 'Partial', variant: 'warning' }
  return { label: 'Due', variant: 'danger' }
}

const purchaseDate = (row: PurchaseHistoryRow) => row.completed_at ?? row.created_at
const isVoid = (row: PurchaseHistoryRow) => row.status === 'voided' || row.status === 'cancelled'

export function PurchaseHistoryTable({ rows }: { rows: PurchaseHistoryRow[] }) {
  const navigate = useNavigate()

  return (
    <div className="hidden md:block overflow-x-auto rounded-2xl border border-border bg-white">
      <Table className="min-w-[760px]">
        <TableHeader className="sticky top-0 z-10 bg-white">
          <TableRow>
            <TableHead>Invoice</TableHead>
            <TableHead>Supplier</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="text-right">Paid</TableHead>
            <TableHead className="text-right">Due</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="sticky right-0 bg-white text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const badge = purchaseBadge(row)
            const due = Number(row.due_total)
            return (
              <TableRow
                key={row.id}
                className={cn('cursor-pointer', isVoid(row) && 'bg-red-50/40')}
                onClick={() => navigate(`/purchases/${row.id}`)}
              >
                <TableCell>
                  <span className="font-semibold text-primary">{row.invoice_no}</span>
                  <p className="text-[11px] text-text-muted">
                    {formatInvoiceDateTime(purchaseDate(row))}
                  </p>
                </TableCell>

                <TableCell>
                  <p className="text-sm font-medium">{row.supplierName || 'Unknown supplier'}</p>
                  {row.missingData ? (
                    <Badge variant="warning" className="mt-0.5 text-[10px]">
                      Missing Amar data
                    </Badge>
                  ) : null}
                </TableCell>

                <TableCell className="text-right">
                  <span className="font-bold tabular-nums text-text-primary">
                    {formatBDT(Number(row.grand_total))}
                  </span>
                </TableCell>

                <TableCell className="text-right">
                  <span className="font-medium tabular-nums text-success">
                    {formatBDT(Number(row.paid_total))}
                  </span>
                </TableCell>

                <TableCell className="text-right">
                  {due > 0 ? (
                    <span className="font-semibold tabular-nums text-danger">{formatBDT(due)}</span>
                  ) : (
                    <span className="text-text-muted">—</span>
                  )}
                </TableCell>

                <TableCell>
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                </TableCell>

                <TableCell
                  className="sticky right-0 bg-white text-right"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0"
                      aria-label={`View purchase ${row.invoice_no}`}
                      onClick={() => navigate(`/purchases/${row.id}`)}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <PurchasePrintActions purchaseId={row.id} />
                  </div>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

export function PurchaseHistoryMobileCards({ rows }: { rows: PurchaseHistoryRow[] }) {
  const navigate = useNavigate()

  return (
    <div className="space-y-2 md:hidden">
      {rows.map((row) => {
        const badge = purchaseBadge(row)
        const due = Number(row.due_total)
        return (
          <article
            key={row.id}
            className={cn(
              'rounded-2xl border border-border bg-white p-3 shadow-sm',
              isVoid(row) && 'bg-red-50/40',
            )}
          >
            <button
              type="button"
              className="flex w-full items-start justify-between gap-2 text-left"
              onClick={() => navigate(`/purchases/${row.id}`)}
            >
              <div className="min-w-0">
                <p className="font-semibold text-text-primary">{row.invoice_no}</p>
                <p className="text-xs text-text-muted">{formatInvoiceDateTime(purchaseDate(row))}</p>
              </div>
              <Badge variant={badge.variant}>{badge.label}</Badge>
            </button>

            <div className="mt-2 space-y-1 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-text-muted">Supplier</span>
                <span className="max-w-[60%] truncate text-right font-medium">
                  {row.supplierName || 'Unknown supplier'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-text-muted">Total</span>
                <span className="font-bold tabular-nums">{formatBDT(Number(row.grand_total))}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-text-muted">Paid</span>
                <span className="font-medium tabular-nums text-success">
                  {formatBDT(Number(row.paid_total))}
                </span>
              </div>
              {due > 0 ? (
                <div className="flex justify-between gap-2">
                  <span className="text-text-muted">Due</span>
                  <span className="font-semibold tabular-nums text-danger">{formatBDT(due)}</span>
                </div>
              ) : null}
              {row.missingData ? (
                <Badge variant="warning" className="text-[10px]">
                  Missing Amar data
                </Badge>
              ) : null}
            </div>

            <div className="mt-3 flex items-center gap-2 border-t border-border pt-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="flex-1"
                onClick={() => navigate(`/purchases/${row.id}`)}
              >
                <Eye className="h-3.5 w-3.5" />
                View
              </Button>
              <PurchasePrintActions purchaseId={row.id} />
            </div>
          </article>
        )
      })}
    </div>
  )
}
