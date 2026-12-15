import { cn } from '@/lib/utils'
import type { JobStatus } from '../types'

const LABELS: Record<JobStatus, string> = {
  queued: 'Queued',
  processing: 'Processing',
  ready: 'Ready',
  approved: 'Approved',
  published: 'Published',
  failed: 'Failed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
}

const STYLES: Record<JobStatus, string> = {
  queued: 'bg-slate-100 text-slate-700',
  processing: 'bg-amber-50 text-amber-800 ring-amber-200',
  ready: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  approved: 'bg-sky-50 text-sky-800 ring-sky-200',
  published: 'bg-primary/10 text-primary ring-primary/20',
  failed: 'bg-red-50 text-red-700 ring-red-200',
  rejected: 'bg-red-50 text-red-700 ring-red-200',
  cancelled: 'bg-slate-100 text-slate-600',
}

type Props = {
  status: JobStatus | string
  className?: string
}

export function AIGenerationStatus({ status, className }: Props) {
  const key = (status in LABELS ? status : 'queued') as JobStatus
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset',
        STYLES[key],
        className,
      )}
    >
      {LABELS[key]}
    </span>
  )
}