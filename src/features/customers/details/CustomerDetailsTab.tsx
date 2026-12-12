import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PermissionGate } from '@/components/permission-gate/PermissionGate'
import { useToast } from '@/components/ui/toast'
import { formatBDT } from '@/lib/format'
import { partyLedgerEntryLabel } from '@/lib/party-ledger'
import { queryKeys } from '@/lib/query/keys'
import { toastRpcError } from '@/lib/errors/rpc-error'
import { formatActivityDate } from '../utils/customer-display'
import {
  getCustomerLedgerStatement,
  listCustomerLedger,
  listCustomerSales,
  updateCustomer,
  type Customer,
  type CustomerInput,
} from '../repositories/customers.repository'

type Props = {
  customer: Customer
  editOpen: boolean
  onEditOpenChange: (open: boolean) => void
}

type EditForm = {
  name: string
  phone: string
  email: string
  address: string
  district: string
  barcode: string
  preferred_channel: string
  notes: string
  status: 'active' | 'blocked' | 'archived'
}

function toForm(c: Customer): EditForm {
  return {
    name: c.name,
    phone: c.phone,
    email: c.email ?? '',
    address: c.address ?? '',
    district: c.district ?? '',
    barcode: c.barcode ?? '',
    preferred_channel: c.preferred_channel ?? '',
    notes: c.notes ?? '',
    status: c.status as EditForm['status'],
  }
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-foreground">{value || '—'}</p>
    </div>
  )
}

export function CustomerDetailsTab({ customer, editOpen, onEditOpenChange }: Props) {
  const { toast } = useToast()
  const qc = useQueryClient()
  const [form, setForm] = useState<EditForm>(() => toForm(customer))

  useEffect(() => {
    if (editOpen) setForm(toForm(customer))
  }, [editOpen, customer])

  const { data: sales = [] } = useQuery({
    queryKey: queryKeys.customerSales(customer.id),
    queryFn: () => listCustomerSales(customer.id, 8),
  })

  const { data: recentLedger = [] } = useQuery({
    queryKey: queryKeys.customersLedger(customer.id),
    queryFn: () => listCustomerLedger(customer.id, 8),
  })

  const { data: statementPreview } = useQuery({
    queryKey: queryKeys.customerLedgerStatement({
      customerId: customer.id,
      page: 1,
      pageSize: 1,
    }),
    queryFn: () =>
      getCustomerLedgerStatement({ customerId: customer.id, page: 1, pageSize: 1 }),
  })

  const activityItems = useMemo(() => {
    const items: { id: string; at: string; label: string; href?: string }[] = []
    for (const row of recentLedger) {
      items.push({
        id: `ledger-${row.id}`,
        at: row.occurred_at,
        label: `${partyLedgerEntryLabel(row.entry_type)} · ledger`,
      })
    }
    for (const s of sales) {
      items.push({
        id: `sale-${s.id}`,
        at: s.completed_at ?? s.created_at,
        label: `Sale ${s.invoice_no} · ${formatBDT(s.grand_total)}`,
        href: `/sales/${s.id}`,
      })
    }
    return items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 12)
  }, [recentLedger, sales])

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: Partial<CustomerInput> = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        district: form.district.trim() || null,
        barcode: form.barcode.trim() || null,
        preferred_channel: form.preferred_channel.trim() || null,
        notes: form.notes.trim() || null,
        status: form.status,
      }
      if (!payload.name) throw new Error('Name is required')
      if (!payload.phone) throw new Error('Phone is required')
      return updateCustomer(customer.id, payload)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customer', customer.id] })
      void qc.invalidateQueries({ queryKey: ['customers-admin'] })
      toast('Customer updated')
      onEditOpenChange(false)
    },
    onError: (e: Error) => toastRpcError(toast, e),
  })

  const advance = Number(
    (customer as Customer & { current_advance?: number }).current_advance ?? 0,
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Customer profile</h2>
        <PermissionGate permission="customers.manage">
          <Button size="sm" variant="outline" onClick={() => onEditOpenChange(true)}>
            Edit details
          </Button>
        </PermissionGate>
      </div>

      <section className="rounded-xl border border-border bg-white p-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Business information
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Name" value={customer.name} />
          <Field label="Status" value={customer.status} />
          <Field label="Barcode" value={customer.barcode ?? ''} />
          <Field label="Preferred channel" value={customer.preferred_channel ?? ''} />
          <Field label="Created" value={formatActivityDate(customer.created_at)} />
          <Field label="Updated" value={formatActivityDate(customer.updated_at)} />
        </div>
      </section>

      <section className="rounded-xl border border-border bg-white p-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Contact &amp; address
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Phone" value={customer.phone} />
          <Field label="Email" value={customer.email ?? ''} />
          <Field label="District" value={customer.district ?? ''} />
          <Field label="Address" value={customer.address ?? ''} />
        </div>
      </section>

      <section className="rounded-xl border border-border bg-white p-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Credit &amp; balances
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center justify-between sm:block">
            <p className="text-xs text-muted-foreground">Current due</p>
            <p className="text-sm font-semibold text-[#E11D48]">
              {formatBDT(Number(customer.current_due))}
            </p>
          </div>
          <div className="flex items-center justify-between sm:block">
            <p className="text-xs text-muted-foreground">Advance</p>
            <p className="text-sm font-semibold">{formatBDT(advance)}</p>
          </div>
          <div className="flex items-center justify-between sm:block">
            <p className="text-xs text-muted-foreground">Total spent</p>
            <p className="text-sm font-semibold">{formatBDT(Number(customer.total_spent))}</p>
          </div>
          <div className="flex items-center justify-between sm:block">
            <p className="text-xs text-muted-foreground">Total paid</p>
            <p className="text-sm font-semibold">{formatBDT(Number(customer.total_paid))}</p>
          </div>
        </div>
        {statementPreview ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Ledger lifetime sales {formatBDT(statementPreview.total_sales)} · collections{' '}
            {formatBDT(statementPreview.total_collections)}
            {(statementPreview.total_returns ?? 0) > 0
              ? ` · returns ${formatBDT(statementPreview.total_returns)}`
              : ''}{' '}
            (from statement RPC). Closing due {formatBDT(statementPreview.closing_due)}.
          </p>
        ) : null}
      </section>

      <section className="rounded-xl border border-border bg-white p-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Notes
        </h3>
        <p className="text-sm text-foreground whitespace-pre-wrap">{customer.notes || '—'}</p>
        <Badge className="mt-2" variant={customer.status === 'active' ? 'success' : 'default'}>
          {customer.status}
        </Badge>
      </section>

      <section className="rounded-xl border border-border bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold text-foreground">Recent orders</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Date</TableHead>
              <TableHead>Invoice</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Due</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sales.map((s) => (
              <TableRow key={s.id}>
                <TableCell className="whitespace-nowrap text-sm">
                  {new Date(s.completed_at ?? s.created_at).toLocaleDateString()}
                </TableCell>
                <TableCell>
                  <Link to={`/sales/${s.id}`} className="text-[#2563EB] hover:underline">
                    {s.invoice_no}
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge variant="default">{s.status}</Badge>
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatBDT(s.grand_total)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatBDT(s.due_total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {sales.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No orders recorded.</p>
        ) : null}
      </section>

      <section className="rounded-xl border border-border bg-white p-4">
        <h3 className="mb-1 text-sm font-semibold text-foreground">Activity</h3>
        <p className="mb-3 text-xs text-muted-foreground">
          Derived from recent ledger entries and sales (not a full audit log).
        </p>
        <ul className="space-y-2">
          {activityItems.map((item) => (
            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              {item.href ? (
                <Link to={item.href} className="font-medium text-[#2563EB] hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span>{item.label}</span>
              )}
              <span className="text-xs text-muted-foreground">{formatActivityDate(item.at)}</span>
            </li>
          ))}
        </ul>
        {activityItems.length === 0 ? (
          <p className="text-sm text-muted-foreground">No recent activity.</p>
        ) : null}
      </section>

      <Dialog open={editOpen} onOpenChange={onEditOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit customer</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ['name', 'Name'],
                ['phone', 'Phone'],
                ['email', 'Email'],
                ['district', 'District'],
                ['address', 'Address'],
                ['barcode', 'Barcode'],
                ['preferred_channel', 'Preferred channel'],
                ['notes', 'Notes'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className={key === 'address' || key === 'notes' ? 'sm:col-span-2' : ''}>
                <Label htmlFor={`cust-${key}`}>{label}</Label>
                <Input
                  id={`cust-${key}`}
                  value={form[key]}
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                />
              </div>
            ))}
            <div>
              <Label htmlFor="cust-status">Status</Label>
              <select
                id="cust-status"
                className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as EditForm['status'],
                  }))
                }
              >
                <option value="active">Active</option>
                <option value="blocked">Blocked</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="outline" onClick={() => onEditOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              {saveMutation.isPending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
