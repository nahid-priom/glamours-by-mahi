import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { Button, type ButtonProps } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { downloadElementAsPdf } from '@/lib/pdf/download-pdf'

/**
 * Documents mark themselves ready for PDF export with `data-pdf-filename="INV-123"`
 * once their data has loaded. That value is used as the file name.
 */
export const PDF_FILENAME_ATTR = 'data-pdf-filename'

function resolveFilename(root: HTMLElement, fallback: string) {
  const named = root.querySelector(`[${PDF_FILENAME_ATTR}]`)?.getAttribute(PDF_FILENAME_ATTR)
  return named || fallback
}

export function usePdfDownload(
  getTarget: () => HTMLElement | null,
  fallbackFilename: string,
) {
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)

  const download = useCallback(async () => {
    const root = getTarget()
    if (!root) return
    setBusy(true)
    try {
      await downloadElementAsPdf(root, resolveFilename(root, fallbackFilename))
      toast('PDF downloaded')
    } catch (e) {
      console.error('PDF export failed', e)
      toast('Could not create the PDF. Please try again.', 'error')
    } finally {
      setBusy(false)
    }
  }, [getTarget, fallbackFilename, toast])

  return { download, busy }
}

/**
 * When the page URL has `?download=1`, download the PDF automatically as soon as the
 * document is ready (used by "Download PDF" buttons in lists and tabs).
 */
export function usePdfAutoDownload(
  enabled: boolean,
  getTarget: () => HTMLElement | null,
  download: () => Promise<void>,
) {
  const done = useRef(false)

  useEffect(() => {
    if (!enabled || done.current) return
    const root = getTarget()
    if (!root) return

    const tryStart = () => {
      if (done.current || !root.querySelector(`[${PDF_FILENAME_ATTR}]`)) return false
      done.current = true
      // Let the final layout settle before capturing.
      window.setTimeout(() => void download(), 400)
      return true
    }

    if (tryStart()) return
    const observer = new MutationObserver(() => {
      if (tryStart()) observer.disconnect()
    })
    observer.observe(root, { childList: true, subtree: true, attributes: true })
    return () => observer.disconnect()
  }, [enabled, getTarget, download])
}

type DownloadPdfButtonProps = Omit<ButtonProps, 'onClick'> & {
  getTarget: () => HTMLElement | null
  filename: string
}

export function DownloadPdfButton({
  getTarget,
  filename,
  children,
  disabled,
  ...buttonProps
}: DownloadPdfButtonProps) {
  const { download, busy } = usePdfDownload(getTarget, filename)

  return (
    <Button
      type="button"
      {...buttonProps}
      disabled={disabled || busy}
      onClick={() => void download()}
    >
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Download className="h-3.5 w-3.5" />
      )}
      {busy ? 'Preparing PDF…' : (children ?? 'Download PDF')}
    </Button>
  )
}
