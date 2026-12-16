import type { PrintSaleData } from './print.types'
import { formatBDT } from '@/lib/format'
import { InvoiceDocument, InvoiceStatusBadge, type InvoiceTotal } from './InvoiceDocument'

function salePaymentStatus(sale: PrintSaleData) {
  if (sale.dueAmount <= 0) return 'paid'
  return sale.paidAmount > 0 ? 'partial' : 'due'
}

export function PrintSaleInvoiceA4({ sale }: { sale: PrintSaleData }) {
  const totals: InvoiceTotal[] = [
    { label: 'Subtotal', value: sale.subtotal },
    ...(sale.discount > 0 ? [{ label: 'Discount', value: sale.discount, negative: true }] : []),
    { label: 'Paid', value: sale.paidAmount, tone: 'paid' },
    { label: 'Due', value: sale.dueAmount, tone: 'due' },
  ]

  return (
    <InvoiceDocument
      pdfFilename={`Invoice-${sale.saleNo}`}
      title="INVOICE"
      subtitle="Sales invoice · Customer receipt"
      docNo={sale.saleNo}
      date={sale.createdAt}
      party={{
        heading: 'Bill to',
        name: sale.customerName,
        phone: sale.customerPhone,
        address: sale.customerAddress,
      }}
      branch={{ name: sale.branchName, address: sale.branchAddress, phone: sale.branchPhone }}
      details={[
        { label: 'Payment', value: <InvoiceStatusBadge status={salePaymentStatus(sale)} /> },
        { label: 'Salesperson', value: sale.salespersonName || '—' },
        { label: 'Channel', value: <span className="uppercase">{sale.channel}</span> },
      ]}
      columns={[
        { key: 'product', label: 'Product' },
        { key: 'qty', label: 'Qty', align: 'center', width: '60px' },
        { key: 'unit', label: 'Unit Price', width: '100px' },
        { key: 'discount', label: 'Discount', width: '90px' },
        { key: 'total', label: 'Total', width: '110px' },
      ]}
      rows={sale.items.map((item, i) => ({
        key: `${item.productId}-${i}`,
        title: item.name,
        subtitle: item.barcode,
        cells: {
          qty: item.quantity,
          unit: <span className="gi-num">{formatBDT(item.unitPrice)}</span>,
          discount: (
            <span className="gi-num">{item.discount > 0 ? formatBDT(item.discount) : '—'}</span>
          ),
          total: <strong className="gi-num">{formatBDT(item.total)}</strong>,
        },
      }))}
      totals={totals}
      grandTotal={sale.total}
      payments={sale.payments}
      paymentSummary={sale.paymentMethod}
      note={sale.note}
      thankYou={`Thank you for shopping with ${sale.storeName}`}
    />
  )
}
