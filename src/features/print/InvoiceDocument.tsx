import type { ReactNode } from 'react'
import { brandConfig } from '@/config/brand'
import { formatBDT, formatDateShort } from '@/lib/format'

/** Brand logo (maroon banner) served from /public so PDF export can capture it. */
export const BRAND_LOGO_SRC = '/images/brand-logo.png'

export type InvoiceColumn = {
  key: string
  label: string
  align?: 'left' | 'center' | 'right'
  width?: string
}

export type InvoiceRow = {
  key: string
  /** Main text of the first (product) column. */
  title: string
  subtitle?: string | null
  cells: Record<string, ReactNode>
}

export type InvoiceTotal = {
  label: string
  value: number
  /** Show as a negative amount (discounts). */
  negative?: boolean
  tone?: 'paid' | 'due'
}

type InfoLine = { label: string; value: ReactNode }

type Props = {
  /** Used for the PDF file name (and marks the document ready for export). */
  pdfFilename: string
  title: string
  subtitle: string
  docNo: string
  date: string
  party: { heading: string; name: string; phone?: string | null; address?: string | null }
  branch: { name: string; address?: string | null; phone?: string | null }
  details: InfoLine[]
  columns: InvoiceColumn[]
  rows: InvoiceRow[]
  totals: InvoiceTotal[]
  grandTotal: number
  payments?: Array<{ method: string; amount: number; reference?: string | null }>
  paymentSummary?: string
  note?: string | null
  thankYou: string
}

const BADGE_TONES: Record<string, string> = {
  paid: 'gi-badge-green',
  overpaid: 'gi-badge-green',
  completed: 'gi-badge-green',
  partial: 'gi-badge-amber',
  unpaid: 'gi-badge-red',
  due: 'gi-badge-red',
  voided: 'gi-badge-grey',
  cancelled: 'gi-badge-grey',
  draft: 'gi-badge-grey',
}

export function InvoiceStatusBadge({ status }: { status: string | null | undefined }) {
  if (!status) return <span>—</span>
  const key = status.toLowerCase()
  return (
    <span className={`gi-badge ${BADGE_TONES[key] ?? 'gi-badge-grey'}`}>
      {key.replace(/_/g, ' ')}
    </span>
  )
}

export function InvoiceDocument({
  pdfFilename,
  title,
  subtitle,
  docNo,
  date,
  party,
  branch,
  details,
  columns,
  rows,
  totals,
  grandTotal,
  payments,
  paymentSummary,
  note,
  thankYou,
}: Props) {
  const [first, ...rest] = columns

  return (
    <div className="print-page invoice-page gi-doc print-safe" data-pdf-filename={pdfFilename}>
      {/* Header band */}
      <header className="gi-band">
        <img src={BRAND_LOGO_SRC} alt={brandConfig.name} className="gi-logo" />
        <div className="gi-band-right">
          <p className="gi-title">{title}</p>
          <p className="gi-subtitle">{subtitle}</p>
          <p className="gi-docno">#{docNo}</p>
          <p className="gi-date">{formatDateShort(date)}</p>
        </div>
      </header>
      <div className="gi-gold-rule" />

      <main className="gi-body">
        {/* Info cards */}
        <section className="gi-cards">
          <div className="gi-card">
            <p className="gi-card-label">{party.heading}</p>
            <p className="gi-card-title">{party.name || '—'}</p>
            {party.phone ? <p className="gi-card-line">{party.phone}</p> : null}
            {party.address ? <p className="gi-card-line gi-muted">{party.address}</p> : null}
          </div>
          <div className="gi-card">
            <p className="gi-card-label">Branch</p>
            <p className="gi-card-title">{branch.name || '—'}</p>
            {branch.address ? <p className="gi-card-line gi-muted">{branch.address}</p> : null}
            {branch.phone ? <p className="gi-card-line">{branch.phone}</p> : null}
          </div>
          <div className="gi-card">
            <p className="gi-card-label">Details</p>
            <dl className="gi-details">
              {details.map((d) => (
                <div key={d.label} className="gi-detail-row">
                  <dt>{d.label}</dt>
                  <dd>{d.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Items */}
        <table className="gi-table">
          <thead>
            <tr>
              <th className="gi-col-index">#</th>
              <th style={first?.width ? { width: first.width } : undefined}>{first?.label}</th>
              {rest.map((c) => (
                <th
                  key={c.key}
                  className={`gi-${c.align ?? 'right'}`}
                  style={c.width ? { width: c.width } : undefined}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length + 1} className="gi-center gi-muted">
                  No items
                </td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr key={row.key}>
                  <td className="gi-col-index">{i + 1}</td>
                  <td>
                    <p className="gi-item-title">{row.title}</p>
                    {row.subtitle ? <p className="gi-item-sub">{row.subtitle}</p> : null}
                  </td>
                  {rest.map((c) => (
                    <td key={c.key} className={`gi-${c.align ?? 'right'}`}>
                      {row.cells[c.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Payments / note + totals */}
        <section className="gi-summary">
          <div className="gi-summary-left">
            {payments && payments.length > 0 ? (
              <div className="gi-panel">
                <p className="gi-card-label">Payments received</p>
                {payments.map((p, i) => (
                  <div key={`${p.method}-${i}`} className="gi-pay-row">
                    <span>
                      {p.method}
                      {p.reference ? <span className="gi-muted"> · {p.reference}</span> : null}
                    </span>
                    <span className="gi-num">{formatBDT(p.amount)}</span>
                  </div>
                ))}
              </div>
            ) : paymentSummary ? (
              <div className="gi-panel">
                <p className="gi-card-label">Payment method</p>
                <p className="gi-card-line">{paymentSummary}</p>
              </div>
            ) : null}
            {note ? (
              <div className="gi-panel gi-note">
                <p className="gi-card-label">Note</p>
                <p className="gi-card-line">{note}</p>
              </div>
            ) : null}
          </div>

          <div className="gi-totals">
            {totals.map((t) => (
              <div
                key={t.label}
                className={`gi-total-row ${t.tone === 'paid' ? 'gi-paid' : ''} ${t.tone === 'due' ? 'gi-due' : ''}`}
              >
                <span>{t.label}</span>
                <span className="gi-num">
                  {t.negative && t.value > 0 ? '−' : ''}
                  {formatBDT(t.value)}
                </span>
              </div>
            ))}
            <div className="gi-grand">
              <span>Grand Total</span>
              <span className="gi-num">{formatBDT(grandTotal)}</span>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="gi-footer">
        <p className="gi-thanks">{thankYou}</p>
        <div className="gi-gold-rule gi-gold-rule-thin" />
        <p className="gi-contact">
          <a className="gi-site-link" href="https://ggbmstore.com" target="_blank" rel="noopener noreferrer">
            ggbmstore.com
          </a>
        </p>
        <p className="gi-contact gi-muted gi-powered">Powered by {brandConfig.poweredBy}</p>
      </footer>
    </div>
  )
}
