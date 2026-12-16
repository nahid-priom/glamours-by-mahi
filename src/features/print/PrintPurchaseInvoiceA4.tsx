import type { PrintPurchaseData } from './print.types'
import { formatBDT } from '@/lib/format'
import { InvoiceDocument, InvoiceStatusBadge, type InvoiceTotal } from './InvoiceDocument'

export function PrintPurchaseInvoiceA4({ purchase }: { purchase: PrintPurchaseData }) {
  const totals: InvoiceTotal[] = [
    { label: 'Subtotal', value: purchase.subtotal },
    ...(purchase.discount > 0
      ? [{ label: 'Discount', value: purchase.discount, negative: true }]
      : []),
    ...(purchase.tax > 0 ? [{ label: 'Tax', value: purchase.tax }] : []),
    ...(purchase.shipping > 0 ? [{ label: 'Shipping', value: purchase.shipping }] : []),
    { label: 'Paid', value: purchase.paidAmount, tone: 'paid' },
    { label: 'Due', value: purchase.dueAmount, tone: 'due' },
  ]

  return (
    <InvoiceDocument
      pdfFilename={`Purchase-${purchase.purchaseNo}`}
      title="PURCHASE"
      subtitle="Purchase invoice · Supplier receipt"
      docNo={purchase.purchaseNo}
      date={purchase.createdAt}
      party={{
        heading: 'Supplier',
        name: purchase.supplierName,
        phone: purchase.supplierPhone,
        address: purchase.supplierAddress,
      }}
      branch={{
        name: purchase.branchName,
        address: purchase.branchAddress,
        phone: purchase.branchPhone,
      }}
      details={[
        { label: 'Status', value: <InvoiceStatusBadge status={purchase.status} /> },
        { label: 'Payment', value: <InvoiceStatusBadge status={purchase.paymentStatus} /> },
        { label: 'Items', value: purchase.items.reduce((s, i) => s + i.quantity, 0) },
      ]}
      columns={[
        { key: 'product', label: 'Product' },
        { key: 'qty', label: 'Qty', align: 'center', width: '60px' },
        { key: 'unit', label: 'Unit Cost', width: '100px' },
        { key: 'discount', label: 'Discount', width: '90px' },
        { key: 'total', label: 'Total', width: '110px' },
      ]}
      rows={purchase.items.map((item) => ({
        key: item.variantId,
        title: item.name,
        subtitle: item.sku,
        cells: {
          qty: item.quantity,
          unit: <span className="gi-num">{formatBDT(item.unitCost)}</span>,
          discount: (
            <span className="gi-num">{item.discount > 0 ? formatBDT(item.discount) : '—'}</span>
          ),
          total: <strong className="gi-num">{formatBDT(item.total)}</strong>,
        },
      }))}
      totals={totals}
      grandTotal={purchase.total}
      payments={purchase.payments}
      paymentSummary={purchase.paymentMethod}
      note={purchase.note}
      thankYou={`Purchase record for ${purchase.storeName}`}
    />
  )
}
