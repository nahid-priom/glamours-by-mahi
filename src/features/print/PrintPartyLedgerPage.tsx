import { useEffect } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { formatBDT, formatDateShort } from '@/lib/format'
import {
  displayPartyName,
  partyLedgerEntryLabel,
  sanitizePartyLedgerNote,
} from '@/lib/party-ledger'
import {
  getCustomer,
  getCustomerLedgerStatement,
  type CustomerLedgerStatement,
} from '@/features/customers/repositories/customers.repository'
import {
  getSupplier,
  getSupplierLedgerStatement,
  type SupplierLedgerStatement,
} from '@/features/suppliers/repositories/suppliers.repository'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { EmptyState } from '@/components/shared/EmptyState'

type PartyKind = 'customer' | 'supplier'

type LedgerLine = CustomerLedgerStatement['lines'][number] | SupplierLedgerStatement['lines'][number]

export function PrintPartyLedgerPage() {
  const { partyType, id } = useParams<{ partyType: PartyKind; id: string }>()
  const [params] = useSearchParams()
  const kind: PartyKind = partyType === 'supplier' ? 'supplier' : 'customer'
  const from = params.get('from')
  const to = params.get('to')

  const customerQuery = useQuery({
    queryKey: ['print-party', 'customer', id],
    queryFn: () => getCustomer(id!),
    enabled: Boolean(id) && kind === 'customer',
  })

  const supplierQuery = useQuery({
    queryKey: ['print-party', 'supplier', id],
    queryFn: () => getSupplier(id!),
    enabled: Boolean(id) && kind === 'supplier',
  })

  const customerStatementQuery = useQuery({
    queryKey: ['print-party-ledger', 'customer', id, from, to],
    queryFn: () =>
      getCustomerLedgerStatement({
        customerId: id!,
        from,
        to,
        page: 1,
        pageSize: 500,
      }),
    enabled: Boolean(id) && kind === 'customer',
  })

  const supplierStatementQuery = useQuery({
    queryKey: ['print-party-ledger', 'supplier', id, from, to],
    queryFn: () =>
      getSupplierLedgerStatement({
        supplierId: id!,
        from,
        to,
        page: 1,
        pageSize: 500,
      }),
    enabled: Boolean(id) && kind === 'supplier',
  })

  const party = kind === 'customer' ? customerQuery.data : supplierQuery.data
  const statement =
    kind === 'customer' ? customerStatementQuery.data : supplierStatementQuery.data
  const isLoading =
    kind === 'customer'
      ? customerQuery.isLoading || customerStatementQuery.isLoading
      : supplierQuery.isLoading || supplierStatementQuery.isLoading

  useEffect(() => {
    if (party) {
      document.title = `${displayPartyName(party.name, kind)} — Ledger`
    }
  }, [party, kind])

  if (isLoading) return <LoadingSkeleton rows={10} height="h-10" />
  if (!party) {
    return <EmptyState title="Party not found" description="Invalid customer or supplier." />
  }

  const lines: LedgerLine[] = statement?.lines ?? []
  const totalActivity =
    kind === 'customer'
      ? Number(customerStatementQuery.data?.total_sales ?? 0)
      : Number(supplierStatementQuery.data?.total_purchases ?? 0)
  const totalPaid =
    kind === 'customer'
      ? Number(customerStatementQuery.data?.total_collections ?? 0)
      : Number(supplierStatementQuery.data?.total_payments ?? 0)

  return (
    <div
      className="mx-auto max-w-3xl bg-white p-6 text-[#30202A] print:p-0"
      data-pdf-filename={`${displayPartyName(party.name, kind)} Ledger`}
    >
      <header className="border-b border-[#EEDCE2] pb-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#BE123C]">
          Glamorous Gallery By Mahi
        </p>
        <h1 className="mt-1 text-xl font-semibold">{displayPartyName(party.name, kind)} Ledger</h1>
        <p className="mt-1 text-sm text-[#735C66]">
          {[party.phone, party.address].filter(Boolean).join(' · ') || '—'}
        </p>
        <p className="mt-2 text-xs text-[#735C66]">
          Period:{' '}
          {from || to ? `${from || '…'} → ${to || '…'}` : 'All time'}
          {' · '}Generated {formatDateShort(new Date().toISOString())}
        </p>
      </header>

      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <p className="text-[10px] uppercase text-[#735C66]">Opening</p>
          <p className="font-semibold tabular-nums">{formatBDT(statement?.opening_balance ?? 0)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-[#735C66]">Closing</p>
          <p className="font-semibold tabular-nums">{formatBDT(statement?.closing_due ?? 0)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-[#735C66]">
            {kind === 'customer' ? 'Sales' : 'Purchases'}
          </p>
          <p className="font-semibold tabular-nums">{formatBDT(totalActivity)}</p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-[#735C66]">
            {kind === 'customer' ? 'Collections' : 'Payments'}
          </p>
          <p className="font-semibold tabular-nums">{formatBDT(totalPaid)}</p>
        </div>
      </div>

      <table className="mt-6 w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-[#EEDCE2] text-left text-[10px] uppercase text-[#735C66]">
            <th className="py-2 pr-2">Date</th>
            <th className="py-2 pr-2">Type</th>
            <th className="py-2 pr-2">Reference</th>
            <th className="py-2 pr-2 text-right">Increase</th>
            <th className="py-2 pr-2 text-right">Decrease</th>
            <th className="py-2 text-right">Balance</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((row) => (
            <tr key={row.id} className="border-b border-[#F3E8EC]">
              <td className="py-1.5 pr-2 whitespace-nowrap">{formatDateShort(row.occurred_at)}</td>
              <td className="py-1.5 pr-2">{partyLedgerEntryLabel(row.entry_type)}</td>
              <td className="py-1.5 pr-2">{row.reference_id || sanitizePartyLedgerNote(row.notes) || '—'}</td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{formatBDT(Number(row.due_increase ?? 0))}</td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{formatBDT(Number(row.due_decrease ?? 0))}</td>
              <td className="py-1.5 text-right tabular-nums font-medium">
                {formatBDT(row.running_balance)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {lines.length === 0 ? (
        <p className="mt-6 text-center text-sm text-[#735C66]">No ledger movements for this filter.</p>
      ) : null}
    </div>
  )
}
