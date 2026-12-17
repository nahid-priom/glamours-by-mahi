/**
 * Export a whole list (all rows, not just the visible page) as CSV, print or PDF.
 *
 * - CSV opens correctly in Excel, Bangla included (UTF-8 BOM).
 * - Print builds a plain branded table and opens the browser print dialog, which can
 *   also "Save as PDF". The browser paginates, so even very long lists work.
 * - PDF downloads a file directly. Long lists would make thousands of image pages, so
 *   above PDF_DIRECT_LIMIT rows it opens the print dialog instead.
 */
import { brandConfig } from '@/config/brand'
import { downloadElementAsPdf } from '@/lib/pdf/download-pdf'
import { printElement } from '@/lib/pdf/print-element'

export type ExportCell = string | number | null | undefined

export type ExportColumn<T> = {
  header: string
  value: (row: T) => ExportCell
  /** Right-align numbers and amounts. */
  numeric?: boolean
}

export type ExportDoc<T> = {
  title: string
  subtitle?: string
  filenameBase: string
  columns: ExportColumn<T>[]
  rows: T[]
}

/** Above this many rows, "Save as PDF" uses the print dialog instead of an image PDF. */
export const PDF_DIRECT_LIMIT = 1200
const ROWS_PER_PDF_PAGE = 30

const today = () => new Date().toISOString().slice(0, 10)

function cellText(value: ExportCell) {
  return value == null ? '' : String(value)
}

export function exportRowsCsv<T>({ filenameBase, columns, rows }: ExportDoc<T>) {
  const escape = (val: string) =>
    /[",\n\r]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val
  const lines = [
    columns.map((c) => escape(c.header)).join(','),
    ...rows.map((row) => columns.map((c) => escape(cellText(c.value(row)))).join(',')),
  ]
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${filenameBase}-${today()}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text != null) node.textContent = text
  return node
}

function buildHeader(title: string, subtitle: string | undefined, total: number, pageLabel?: string) {
  const header = el('header', 'report-print-header')
  header.append(el('p', 'report-print-brand', brandConfig.name))
  header.append(el('h1', 'report-print-title', title))
  const meta = [
    subtitle,
    `${total.toLocaleString('en-US')} rows`,
    `Generated ${new Date().toLocaleString('en-GB')}`,
    pageLabel,
  ]
    .filter(Boolean)
    .join(' · ')
  header.append(el('p', 'report-print-meta', meta))
  return header
}

function buildFooter() {
  const footer = el('footer', 'report-print-footer')
  const link = el('a', undefined, 'ggbmstore.com')
  link.href = 'https://ggbmstore.com'
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  footer.append(link, el('p', undefined, `Powered by ${brandConfig.poweredBy}`))
  return footer
}

function buildTable<T>(columns: ExportColumn<T>[], rows: T[], startIndex: number) {
  const table = el('table', 'data-export-table')
  const headRow = el('tr')
  headRow.append(el('th', 'num', '#'))
  for (const c of columns) headRow.append(el('th', c.numeric ? 'num' : undefined, c.header))
  const thead = el('thead')
  thead.append(headRow)
  const tbody = el('tbody')
  rows.forEach((row, i) => {
    const tr = el('tr')
    tr.append(el('td', 'num', String(startIndex + i + 1)))
    for (const c of columns) tr.append(el('td', c.numeric ? 'num' : undefined, cellText(c.value(row))))
    tbody.append(tr)
  })
  table.append(thead, tbody)
  return table
}

/** Off-screen host so the document can be measured and captured without showing it. */
function mountHost() {
  const host = el('div', 'data-export-host')
  host.setAttribute('aria-hidden', 'true')
  document.body.append(host)
  return host
}

export async function exportRowsPrint<T>({ title, subtitle, columns, rows }: ExportDoc<T>) {
  const host = mountHost()
  try {
    const doc = el('div', 'data-export-doc')
    doc.append(buildHeader(title, subtitle, rows.length), buildTable(columns, rows, 0), buildFooter())
    host.append(doc)
    await printElement(doc, [title, subtitle].filter(Boolean).join(' · '))
  } finally {
    host.remove()
  }
}

/** Returns 'print' when the list was too long and the print dialog was used instead. */
export async function exportRowsPdf<T>(docDef: ExportDoc<T>): Promise<'pdf' | 'print'> {
  if (docDef.rows.length > PDF_DIRECT_LIMIT) {
    await exportRowsPrint(docDef)
    return 'print'
  }
  const { title, subtitle, filenameBase, columns, rows } = docDef
  const host = mountHost()
  try {
    const pageCount = Math.max(1, Math.ceil(rows.length / ROWS_PER_PDF_PAGE))
    for (let p = 0; p < pageCount; p++) {
      const start = p * ROWS_PER_PDF_PAGE
      const page = el('div', 'print-page data-export-doc data-export-pdf-page')
      page.append(
        buildHeader(title, subtitle, rows.length, pageCount > 1 ? `Page ${p + 1} of ${pageCount}` : undefined),
        buildTable(columns, rows.slice(start, start + ROWS_PER_PDF_PAGE), start),
        buildFooter(),
      )
      host.append(page)
    }
    await downloadElementAsPdf(host, `${filenameBase}-${today()}`)
    return 'pdf'
  } finally {
    host.remove()
  }
}

/** Loads every page of a paged source, a few pages at a time. */
export async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<{ items: T[]; total: number }>,
  pageSize: number,
  concurrency = 4,
): Promise<T[]> {
  const first = await fetchPage(1)
  // The server may cap the page size below what was asked: page by what it really returned.
  const size =
    first.items.length > 0 && first.items.length < pageSize && first.items.length < first.total
      ? first.items.length
      : pageSize
  const pages = Math.ceil((first.total || first.items.length) / size)
  const results: T[][] = [first.items]
  for (let start = 2; start <= pages; start += concurrency) {
    const batch = []
    for (let p = start; p < start + concurrency && p <= pages; p++) batch.push(fetchPage(p))
    for (const res of await Promise.all(batch)) results.push(res.items)
  }
  return results.flat()
}
