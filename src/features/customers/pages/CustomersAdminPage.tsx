import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Loader2, Pencil, Plus, Trash2, Upload } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageShell } from '@/components/layout/PageShell'
import { PermissionGate } from '@/components/permission-gate/PermissionGate'
import { DataExportMenu } from '@/components/common/DataExportMenu'
import type { ExportColumn } from '@/lib/export/table-export'
import { useToast } from '@/components/ui/toast'
import { useAuth } from '@/features/auth/auth-session'
import { formatBDT, formatNumber } from '@/lib/format'
import { queryKeys } from '@/lib/query/keys'
import { toastRpcError } from '@/lib/errors/rpc-error'
import { CustomerRatingStars } from '@/features/customer-rating'
import { CustomerCard } from '../components/CustomerCard'
import {
  CustomerDirectoryFilters,
  type CustomerSortKey,
} from '../components/CustomerDirectoryFilters'
import { CustomerDirectoryKPIs } from '../components/CustomerDirectoryKPIs'
import type { CustomerDirectoryViewMode } from '../types/customer-profile.types'
import { formatActivityDate } from '../utils/customer-display'
import {
  type CustomerExportRow,
  listAllCustomersForExport,
  createCustomer,
  getCustomerDirectorySummary,
  listCustomerDirectoryCards,
  softDeleteCustomer,
  updateCustomer,
  type Customer,
  type CustomerDirectoryCard,
} from '../repositories/customers.repository'

type FormState = {
  name: string
  phone: string
  email: string
  address: string
  district: string
  notes: string
  status: 'active' | 'blocked' | 'archived'
}

const empty: FormState = {
  name: '',
  phone: '',
  email: '',
  address: '',
  district: '',
  notes: '',
  status: 'active',
}

const pageSize = 30

const CUSTOMER_EXPORT_COLUMNS: ExportColumn<CustomerExportRow>[] = [
  { header: 'Name', value: (c) => c.name },
  { header: 'Phone', value: (c) => c.phone },
  { header: 'Email', value: (c) => c.email },
  { header: 'District', value: (c) => c.district },
  { header: 'Address', value: (c) => c.address },
  { header: 'Status', value: (c) => c.status },
  { header: 'Total Spent', value: (c) => Number(c.total_spent ?? 0), numeric: true },
  { header: 'Total Paid', value: (c) => Number(c.total_paid ?? 0), numeric: true },
  { header: 'Due', value: (c) => Number(c.current_due ?? 0), numeric: true },
  { header: 'Advance', value: (c) => Number(c.current_advance ?? 0), numeric: true },
]

function sortKeyToRpc(sort: CustomerSortKey): string {
  switch (sort) {
    case 'due':
      return 'due'
    case 'activity':
      return 'activity'
    case 'spent':
      return 'spent'
    case 'paid':
      return 'paid'
    case 'orders':
      return 'orders'
    default:
      return 'name'
  }
}

export function CustomersAdminPage() {
  const { profile, activeBranchId } = useAuth()
  const { toast } = useToast()
  const qc = useQueryClient()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const dueOnly = searchParams.get('due') === '1'

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('active')
  const [sortBy, setSortBy] = useState<CustomerSortKey>('name')
  const [viewMode, setViewMode] = useState<CustomerDirectoryViewMode>('cards')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Customer | CustomerDirectoryCard | null>(null)
  const [form, setForm] = useState<FormState>(empty)

  useEffect(() => {
    if (location.pathname === '/customers/new') {
      setEditing(null)
      setForm(empty)
      setOpen(true)
    }
  }, [location.pathname])

  const cardFilters = useMemo(
    () => ({
      search,
      status: status || null,
      dueOnly,
      page,
      pageSize,
      sortBy: sortKeyToRpc(sortBy),
      sortDir: sortBy === 'name' ? ('asc' as const) : ('desc' as const),
      branchId: activeBranchId ?? null,
    }),
    [search, status, dueOnly, page, sortBy, activeBranchId],
  )

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: queryKeys.customerDirectorySummary({ branchId: activeBranchId ?? null }),
    queryFn: () => getCustomerDirectorySummary({ branchId: activeBranchId ?? null }),
  })

  const { data, isLoading, error } = useQuery({
    queryKey: queryKeys.customerDirectoryCards(cardFilters),
    queryFn: () => listCustomerDirectoryCards(cardFilters),
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!profile?.organization_id) throw new Error('No organization')
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || null,
        address: form.address.trim() || null,
        district: form.district.trim() || null,
        notes: form.notes.trim() || null,
        status: form.status,
      }
      if (!payload.name) throw new Error('Name is required')
      if (!payload.phone) throw new Error('Phone is required')
      if (editing) return updateCustomer(editing.id, payload)
      return createCustomer(profile.organization_id, payload)
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customers'] })
      void qc.invalidateQueries({ queryKey: ['customers-admin'] })
      void qc.invalidateQueries({ queryKey: ['customer-directory-summary'] })
      void qc.invalidateQueries({ queryKey: ['customer-directory-cards'] })
      toast(editing ? 'Customer updated' : 'Customer created')
      setOpen(false)
      setEditing(null)
      setForm(empty)
    },
    onError: (e: Error) => toastRpcError(toast, e),
  })

  const deleteMutation = useMutation({
    mutationFn: softDeleteCustomer,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customers'] })
      void qc.invalidateQueries({ queryKey: ['customers-admin'] })
      void qc.invalidateQueries({ queryKey: ['customer-directory-summary'] })
      void qc.invalidateQueries({ queryKey: ['customer-directory-cards'] })
      toast('Customer deleted')
    },
    onError: (e: Error) => toastRpcError(toast, e),
  })

  function openCreate() {
    setEditing(null)
    setForm(empty)
    setOpen(true)
  }

  function openEdit(row: Customer | CustomerDirectoryCard) {
    setEditing(row)
    setForm({
      name: row.name,
      phone: row.phone,
      email: row.email ?? '',
      address: row.address ?? '',
      district: row.district ?? '',
      notes: row.notes ?? '',
      status: (['active', 'blocked', 'archived'].includes(row.status)
        ? row.status
        : 'active') as FormState['status'],
    })
    setOpen(true)
  }

  function setDueOnly(next: boolean) {
    const params = new URLSearchParams(searchParams)
    if (next) params.set('due', '1')
    else params.delete('due')
    setSearchParams(params, { replace: true })
    setPage(1)
  }

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize))
  const items = data?.items ?? []

  return (
    <PageShell
      title="Customer directory"
      description="Manage customers, track dues, sales and collections in one place."
      className="mx-auto max-w-6xl"
      actions={
        <div className="flex flex-wrap gap-2">
          <DataExportMenu
            title="Customer Directory"
            subtitle={[
              status ? `Status: ${status}` : 'All statuses',
              dueOnly ? 'Due only' : null,
              search.trim() ? `Search: “${search.trim()}”` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            filenameBase="customers"
            columns={CUSTOMER_EXPORT_COLUMNS}
            fetchAll={() =>
              listAllCustomersForExport({
                search,
                status: status || null,
                dueOnly,
                branchId: activeBranchId ?? null,
              })
            }
          />
          <PermissionGate permission="customers.import">
            <Button size="sm" variant="outline" asChild>
              <Link to="/customers/import">
                <Upload className="mr-1.5 h-4 w-4" />
                Import
              </Link>
            </Button>
          </PermissionGate>
          <PermissionGate permission="customers.manage">
            <Button size="sm" onClick={openCreate}>
              <Plus className="mr-1.5 h-4 w-4" />
              Add customer
            </Button>
          </PermissionGate>
        </div>
      }
    >
      <CustomerDirectoryKPIs summary={summary} isLoading={summaryLoading} />

      <CustomerDirectoryFilters
        search={search}
        onSearchChange={(v) => {
          setSearch(v)
          setPage(1)
        }}
        status={status}
        onStatusChange={(v) => {
          setStatus(v)
          setPage(1)
        }}
        dueOnly={dueOnly}
        onDueOnlyChange={setDueOnly}
        sortBy={sortBy}
        onSortByChange={(v) => {
          setSortBy(v)
          setPage(1)
        }}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      {isLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading customers…
        </div>
      ) : null}
      {error ? <p className="text-sm text-[#E11D48]">Failed to load customers.</p> : null}

      {viewMode === 'cards' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((row) => (
            <CustomerCard key={row.id} customer={row} />
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Rating</TableHead>
                <TableHead className="text-right">Due</TableHead>
                <TableHead className="text-right">Collected</TableHead>
                <TableHead className="text-right">Orders</TableHead>
                <TableHead>Last activity</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((row) => {
                const ratingStatus =
                  row.rating_status === 'provisional' || row.rating_status === 'rated'
                    ? row.rating_status
                    : 'unrated'
                return (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link
                        to={`/customers/${row.id}?tab=ledger`}
                        className="font-medium text-[#E11D48] hover:underline"
                      >
                        {row.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      <div>{row.phone || '—'}</div>
                      <div className="text-xs">{row.district || row.email || ''}</div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.status === 'active'
                            ? 'success'
                            : row.status === 'blocked'
                              ? 'danger'
                              : 'default'
                        }
                      >
                        {row.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <CustomerRatingStars score={row.rating} status={ratingStatus} />
                    </TableCell>
                    <TableCell className="text-right font-medium text-[#E11D48]">
                      {Number(row.current_due) > 0 ? formatBDT(Number(row.current_due)) : '—'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBDT(row.total_paid)}
                    </TableCell>
                    <TableCell className="text-right text-sm tabular-nums">
                      {formatNumber(row.order_count)}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatActivityDate(row.last_activity_at)}
                    </TableCell>
                    <TableCell>
                      <PermissionGate permission="customers.manage">
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" onClick={() => openEdit(row)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => {
                              if (confirm(`Delete ${row.name}?`)) deleteMutation.mutate(row.id)
                            }}
                          >
                            <Trash2 className="h-4 w-4 text-[#E11D48]" />
                          </Button>
                        </div>
                      </PermissionGate>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {!isLoading && items.length === 0 ? (
        <p className="text-center text-sm text-muted-foreground">No customers found.</p>
      ) : null}

      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
          Prev
        </Button>
        <span className="self-center text-sm text-muted-foreground">
          Page {page} / {totalPages}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </Button>
      </div>

      <Dialog
        open={open}
        onOpenChange={(v) => {
          setOpen(v)
          if (!v) {
            setEditing(null)
            setForm(empty)
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit customer' : 'New customer'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="cust-name">Name</Label>
              <Input
                id="cust-name"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="cust-phone">Phone</Label>
              <Input
                id="cust-phone"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="cust-email">Email</Label>
              <Input
                id="cust-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="cust-district">District</Label>
              <Input
                id="cust-district"
                value={form.district}
                onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="cust-address">Address</Label>
              <Input
                id="cust-address"
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              />
            </div>
            <div>
              <Label htmlFor="cust-status">Status</Label>
              <select
                id="cust-status"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as 'active' | 'blocked' | 'archived',
                  }))
                }
              >
                <option value="active">Active</option>
                <option value="blocked">Blocked</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div>
              <Label htmlFor="cust-notes">Notes</Label>
              <Input
                id="cust-notes"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              />
            </div>
            <Button
              className="w-full"
              disabled={saveMutation.isPending || !form.name.trim() || !form.phone.trim()}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? 'Saving…' : editing ? 'Update' : 'Create'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PageShell>
  )
}
