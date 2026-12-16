import { useState } from 'react'
import { Download, FileSpreadsheet, FileText, Loader2, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useToast } from '@/components/ui/toast'
import {
  exportRowsCsv,
  exportRowsPdf,
  exportRowsPrint,
  type ExportColumn,
} from '@/lib/export/table-export'

type Props<T> = {
  /** Shown on the printout / PDF, e.g. "Customer Directory". */
  title: string
  /** Extra line on the printout, e.g. the active filters. */
  subtitle?: string
  /** File name start, e.g. "customers" → customers-2026-12-17.csv */
  filenameBase: string
  columns: ExportColumn<T>[]
  /** Loads ALL rows that match the current filters (not just the visible page). */
  fetchAll: () => Promise<T[]>
  disabled?: boolean
  label?: string
}

type Action = 'csv' | 'print' | 'pdf'

/** "Export all" dropdown: CSV, Print and PDF of every row matching the filters. */
export function DataExportMenu<T>({
  title,
  subtitle,
  filenameBase,
  columns,
  fetchAll,
  disabled,
  label = 'Export all',
}: Props<T>) {
  const { toast } = useToast()
  const [busy, setBusy] = useState<Action | null>(null)

  const run = async (action: Action) => {
    setBusy(action)
    try {
      const rows = await fetchAll()
      if (rows.length === 0) {
        toast('Nothing to export for these filters', 'error')
        return
      }
      const doc = { title, subtitle, filenameBase, columns, rows }
      if (action === 'csv') {
        exportRowsCsv(doc)
        toast(`CSV downloaded · ${rows.length.toLocaleString('en-US')} rows`)
      } else if (action === 'print') {
        await exportRowsPrint(doc)
      } else {
        const result = await exportRowsPdf(doc)
        toast(
          result === 'pdf'
            ? `PDF downloaded · ${rows.length.toLocaleString('en-US')} rows`
            : 'Long list: choose “Save as PDF” in the print window',
        )
      }
    } catch (e) {
      console.error('Export failed', e)
      toast('Export failed. Please try again.', 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" className="h-9" disabled={disabled || busy !== null}>
          {busy ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <Download className="mr-1.5 h-4 w-4" />
          )}
          {busy ? 'Preparing…' : label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel className="text-xs text-text-muted">All matching rows</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void run('csv')}>
          <FileSpreadsheet className="mr-2 h-4 w-4" /> Export CSV
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void run('print')}>
          <Printer className="mr-2 h-4 w-4" /> Print
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void run('pdf')}>
          <FileText className="mr-2 h-4 w-4" /> Save as PDF
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
