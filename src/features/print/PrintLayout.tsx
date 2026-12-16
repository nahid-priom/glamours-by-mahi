import { useCallback, useRef } from 'react'
import { Link, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DownloadPdfButton,
  usePdfAutoDownload,
  usePdfDownload,
} from '@/components/common/DownloadPdfButton'
import { printService } from './print.service'
import './print.css'

/** Readable fallback file name from the print route, e.g. "sale-a4-1a2b3c4d". */
function fallbackPdfName(pathname: string) {
  const parts = pathname.replace(/^\/print\/?/, '').split('/').filter(Boolean)
  return parts.map((p) => (p.length > 12 ? p.slice(0, 8) : p)).join('-') || 'document'
}

export function PrintLayout() {
  const location = useLocation()
  const [params] = useSearchParams()
  const contentRef = useRef<HTMLDivElement>(null)
  const getTarget = useCallback(() => contentRef.current, [])
  const fallbackName = fallbackPdfName(location.pathname)

  const isReportRoute =
    location.pathname.startsWith('/print/reports') ||
    location.pathname.startsWith('/print/sales/report')
  const isPurchaseRoute = location.pathname.startsWith('/print/purchases')
  const isLedgerRoute = location.pathname.startsWith('/print/parties')
  const backTo = isPurchaseRoute ? '/purchases' : '/sales'
  const backLabel = isPurchaseRoute ? 'Back to Purchases' : 'Back to Sales'

  const { download } = usePdfDownload(getTarget, fallbackName)
  usePdfAutoDownload(params.get('download') === '1', getTarget, download)

  return (
    <div className="print-root">
      {!isReportRoute && (
        <div className="no-print print-toolbar">
          {isLedgerRoute ? (
            <Button variant="outline" size="sm" onClick={() => window.history.back()}>
              <ArrowLeft className="h-3.5 w-3.5" />
              Back
            </Button>
          ) : (
            <Link to={backTo}>
              <Button variant="outline" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" />
                {backLabel}
              </Button>
            </Link>
          )}
          <Button size="sm" onClick={() => printService.triggerPrint()}>
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
          <DownloadPdfButton variant="purple" size="sm" getTarget={getTarget} filename={fallbackName}>
            Save as PDF
          </DownloadPdfButton>
        </div>
      )}
      <div ref={contentRef}>
        <Outlet />
      </div>
    </div>
  )
}
