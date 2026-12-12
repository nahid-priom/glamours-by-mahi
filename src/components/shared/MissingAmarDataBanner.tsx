import { AlertTriangle } from 'lucide-react'
import { cn } from '@/lib/utils'

export const MISSING_AMAR_MESSAGE = 'Missing data in Amar Solutions'

export function hasMissingAmarData(...texts: Array<string | null | undefined>) {
  const blob = texts.filter(Boolean).join(' ')
  return (
    blob.includes('MISSING_AMAR_DATA') ||
    blob.includes('ITEMS_SOURCE_404') ||
    blob.includes('PENDING_LEDGER_SUMMARY_ONLY') ||
    blob.includes(MISSING_AMAR_MESSAGE)
  )
}

type Props = {
  className?: string
  detail?: string | null
}

/** Clear amber banner when Amar source detail/party is incomplete; amounts remain on the document. */
export function MissingAmarDataBanner({ className, detail }: Props) {
  return (
    <div
      role="status"
      className={cn(
        'flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950',
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium">{MISSING_AMAR_MESSAGE}</p>
        {detail ? <p className="mt-0.5 text-xs text-amber-800/90">{detail}</p> : null}
      </div>
    </div>
  )
}
