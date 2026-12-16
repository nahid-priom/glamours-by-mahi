import { Download, FileSpreadsheet, Loader2, Printer } from 'lucide-react'
import { PermissionGate } from '@/components/permission-gate/PermissionGate'
import { Button } from '@/components/ui/button'

type Props = {
  onExportCsv?: () => void
  onPrint?: () => void
  onDownloadPdf?: () => void
  pdfBusy?: boolean
  /** When false, cost/margin columns must already be excluded by caller. */
  exportingSensitive?: boolean
}

/**
 * Shared export/print controls. Callers must enforce the same filter contract
 * and omit unauthorized cost/payroll columns from CSV payloads.
 */
export function ReportExportMenu({ onExportCsv, onPrint, onDownloadPdf, pdfBusy }: Props) {
  return (
    <div className="no-print flex flex-wrap gap-2">
      {onPrint || onDownloadPdf ? (
        <PermissionGate permission={['reports.print', 'reports.export', 'reports.read']}>
          {onPrint ? (
            <Button size="sm" variant="outline" onClick={onPrint}>
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
          ) : null}
          {onDownloadPdf ? (
            <Button size="sm" variant="purple" onClick={onDownloadPdf} disabled={pdfBusy}>
              {pdfBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              Save as PDF
            </Button>
          ) : null}
        </PermissionGate>
      ) : null}
      {onExportCsv ? (
        <PermissionGate permission={['reports.export', 'reports.read']}>
          <Button size="sm" variant="outline" onClick={onExportCsv}>
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </PermissionGate>
      ) : null}
    </div>
  )
}
