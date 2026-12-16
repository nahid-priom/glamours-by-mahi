import { Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function ValuationInfoTooltip({
  label,
  formula,
  className,
}: {
  label: string
  formula: string
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-1', className)} title={formula}>
      <span>{label}</span>
      <Info className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" aria-hidden />
      <span className="sr-only">{formula}</span>
    </span>
  )
}

export function InventoryKpiCard({
  label,
  value,
  hint,
  accent,
}: {
  label: ReactNode
  value: string
  hint?: string
  /** highlight = pink lead card, warning = amber, danger = rose; the rest are plain white. */
  accent?: 'highlight' | 'primary' | 'cost' | 'value' | 'profit' | 'warning' | 'danger'
}) {
  // Same look as the Products page stat cards (ProductKpiCards).
  const toneClass =
    accent === 'highlight'
      ? 'border-[#FECDD3] bg-[#FFF1F2]'
      : accent === 'warning'
        ? 'border-amber-200 bg-amber-50'
        : accent === 'danger'
          ? 'border-rose-200 bg-rose-50'
          : 'border-border bg-white'

  return (
    <div className={cn('min-w-0 rounded-xl border px-3 py-3 shadow-sm', toneClass)}>
      <p className="text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">{label}</p>
      <p className="mt-1 truncate text-lg font-semibold tabular-nums text-[#111111]">{value}</p>
      {hint ? <p className="mt-1 text-xs text-[#9CA3AF]">{hint}</p> : null}
    </div>
  )
}

export function MoneyValue({
  amount,
  hidden,
  className,
}: {
  amount: number | null | undefined
  hidden?: boolean
  className?: string
}) {
  if (hidden || amount == null) {
    return <span className={cn('text-[#9CA3AF]', className)}>—</span>
  }
  return (
    <span className={className}>
      ৳{amount.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
    </span>
  )
}

export function QuantityValue({ qty, className }: { qty: number; className?: string }) {
  return (
    <span className={className}>
      {qty.toLocaleString('en-BD', { maximumFractionDigits: 3 })}
    </span>
  )
}
