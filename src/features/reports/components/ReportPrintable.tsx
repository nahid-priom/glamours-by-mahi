import { forwardRef, useCallback, useRef, useState, type ReactNode } from 'react'
import { useToast } from '@/components/ui/toast'
import { brandConfig } from '@/config/brand'
import { downloadElementAsPdf } from '@/lib/pdf/download-pdf'
import { printElement } from '@/lib/pdf/print-element'

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

/**
 * Print / PDF for a report page. Put `regionRef` on a `ReportPrintRegion` around the
 * report content (KPIs, tables, charts); filters and buttons stay outside it.
 */
export function useReportPrint(title: string, subtitle?: string) {
  const regionRef = useRef<HTMLDivElement>(null)
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)

  const print = useCallback(async () => {
    const el = regionRef.current
    if (!el) return
    await printElement(el, [title, subtitle].filter(Boolean).join(' · '))
  }, [title, subtitle])

  const downloadPdf = useCallback(async () => {
    const el = regionRef.current
    if (!el) return
    setBusy(true)
    el.classList.add('report-capturing')
    try {
      await nextFrame()
      // Wide tables scroll sideways on screen: widen the region so nothing is cut off.
      if (el.scrollWidth > el.offsetWidth) el.style.width = `${el.scrollWidth}px`
      await nextFrame()
      await downloadElementAsPdf(el, [title, subtitle].filter(Boolean).join(' '))
      toast('PDF downloaded')
    } catch (e) {
      console.error('Report PDF export failed', e)
      toast('Could not create the PDF. Try Print → Save as PDF instead.', 'error')
    } finally {
      el.classList.remove('report-capturing')
      el.style.width = ''
      setBusy(false)
    }
  }, [title, subtitle, toast])

  return { regionRef, print, downloadPdf, busy }
}

/**
 * Wraps report content. On screen it looks unchanged; in print / PDF it adds a branded
 * header (report name, period, time) and footer.
 */
export const ReportPrintRegion = forwardRef<
  HTMLDivElement,
  { title: string; subtitle?: string; children: ReactNode; className?: string }
>(function ReportPrintRegion({ title, subtitle, children, className }, ref) {
  return (
    <div ref={ref} className={`report-print-region space-y-4 ${className ?? ''}`}>
      <header className="report-print-only report-print-header">
        <p className="report-print-brand">{brandConfig.name}</p>
        <h1 className="report-print-title">{title}</h1>
        <p className="report-print-meta">
          {subtitle ? <span>{subtitle} · </span> : null}
          Generated {new Date().toLocaleString('en-GB')}
        </p>
      </header>
      {children}
      <footer className="report-print-only report-print-footer">
        <a href="https://ggbmstore.com" target="_blank" rel="noopener noreferrer">
          ggbmstore.com
        </a>
        <p>Powered by {brandConfig.poweredBy}</p>
      </footer>
    </div>
  )
})
