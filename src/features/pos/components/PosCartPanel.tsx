import { memo } from 'react'
import { Minus, Plus, Tag, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { ProductImage } from '@/components/common/ProductImage'
import { Button } from '@/components/ui/button'
import { formatBDT } from '@/lib/format'
import { cn } from '@/lib/utils'
import { calcLineTotal, formatPosVariantAttrs } from '../cart-utils'
import type { CartLine, CartTotals } from '../types'

export type PosCartPanelProps = {
  lines: CartLine[]
  totals: CartTotals
  showDiscount?: boolean
  onAdjustQty: (variantId: string, delta: number) => void
  onSetLineDiscount?: (variantId: string, discount: number) => void
  /** Called when the cashier presses Enter in a line discount (e.g. refocus scanner). */
  onDiscountCommit?: () => void
  onRemove: (variantId: string) => void
  children?: ReactNode
  /** Editable invoice discount row shown inside the totals box (replaces the read-only Discount row). */
  discountSlot?: ReactNode
  className?: string
}

function CartRow({
  line,
  showDiscount,
  onAdjustQty,
  onSetLineDiscount,
  onDiscountCommit,
  onRemove,
}: {
  line: CartLine
  showDiscount: boolean
  onAdjustQty: (variantId: string, delta: number) => void
  onSetLineDiscount?: (variantId: string, discount: number) => void
  onDiscountCommit?: () => void
  onRemove: (variantId: string) => void
}) {
  const variantAttrs = formatPosVariantAttrs(line.productName, line.variantLabel)

  return (
    <div className="flex gap-2.5 rounded-xl border border-border bg-white p-2.5 transition hover:border-[#E11D48]/30">
      <ProductImage
        product={{
          id: line.productId,
          name: line.productName,
          imageUrl: line.thumbnailUrl,
        }}
        alt={line.productName}
        className="h-12 w-12 shrink-0 overflow-hidden rounded-lg"
        imgClassName="h-full w-full object-cover object-center"
        loading="lazy"
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[#0f172a]" title={line.productName}>
              {line.productName}
            </p>
            {variantAttrs ? (
              <p className="truncate text-xs text-text-muted" title={variantAttrs}>
                {variantAttrs}
              </p>
            ) : null}
            <p className="truncate text-[11px] text-text-muted">
              {formatBDT(line.unitPrice)}
              {line.barcode ? (
                <span className="font-mono" title={line.barcode}>
                  {' · '}
                  {line.barcode}
                </span>
              ) : null}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 rounded-full text-slate-400 hover:bg-rose-50 hover:text-danger"
            aria-label={`Remove ${line.productName}`}
            onClick={() => onRemove(line.variantId)}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-full border border-border bg-slate-50">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full"
              aria-label="Decrease quantity"
              onClick={() => onAdjustQty(line.variantId, -1)}
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <span className="min-w-7 text-center text-sm font-semibold tabular-nums">{line.qty}</span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full"
              aria-label="Increase quantity"
              disabled={line.qty >= line.availableStock}
              onClick={() => onAdjustQty(line.variantId, 1)}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>

          {showDiscount && onSetLineDiscount ? (
            <label
              className={cn(
                'flex h-7 items-stretch overflow-hidden rounded-full border bg-white transition',
                'focus-within:border-[#E11D48] focus-within:ring-2 focus-within:ring-[#E11D48]/15',
                line.lineDiscount > 0 ? 'border-[#E11D48]/60' : 'border-rose-200',
              )}
              title="Item discount (৳)"
            >
              <span className="flex items-center gap-1 bg-[#FFF1F2] pl-2 pr-1.5 text-[10px] font-semibold text-[#E11D48]">
                <Tag className="h-3 w-3" aria-hidden />
                Disc ৳
              </span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={line.lineDiscount || ''}
                placeholder="0"
                aria-label={`Discount for ${line.productName}`}
                className="w-14 bg-transparent px-2 text-xs font-semibold text-[#0f172a] outline-none placeholder:font-normal placeholder:text-slate-400 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                onChange={(e) => onSetLineDiscount(line.variantId, Number(e.target.value) || 0)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    onDiscountCommit?.()
                  }
                }}
              />
            </label>
          ) : null}

          <span className="ml-auto text-sm font-semibold text-[#0f172a] tabular-nums">
            {formatBDT(calcLineTotal(line))}
          </span>
        </div>
      </div>
    </div>
  )
}

const MemoCartRow = memo(CartRow)

export function PosCartPanel({
  lines,
  totals,
  showDiscount = false,
  onAdjustQty,
  onSetLineDiscount,
  onDiscountCommit,
  onRemove,
  children,
  discountSlot,
  className,
}: PosCartPanelProps) {
  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      <div className="scrollbar-thin min-h-[180px] flex-1 space-y-2 overflow-y-auto overscroll-contain pb-3 pr-1.5">
        {lines.length === 0 ? (
          <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-rose-200 bg-[#FFF1F2]/40">
            <p className="text-center text-sm font-medium text-[#0f172a]">Cart is empty</p>
            <p className="text-center text-xs text-text-muted">Scan a barcode or tap a product to add</p>
          </div>
        ) : (
          lines.map((line) => (
            <MemoCartRow
              key={line.variantId}
              line={line}
              showDiscount={showDiscount}
              onAdjustQty={onAdjustQty}
              onSetLineDiscount={onSetLineDiscount}
              onDiscountCommit={onDiscountCommit}
              onRemove={onRemove}
            />
          ))
        )}
      </div>

      <div className="mt-1 shrink-0 space-y-1 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-tight">
        {discountSlot || totals.discount > 0 || totals.tax > 0 || totals.shipping > 0 ? (
          <Row label="Subtotal" value={formatBDT(totals.subtotal)} />
        ) : null}
        {discountSlot ?? (totals.discount > 0 ? (
          <Row label="Discount" value={`−${formatBDT(totals.discount)}`} />
        ) : null)}
        {totals.tax > 0 ? <Row label="Tax" value={formatBDT(totals.tax)} /> : null}
        {totals.shipping > 0 ? (
          <Row label="Shipping" value={formatBDT(totals.shipping)} />
        ) : null}
        <Row label="Total" value={formatBDT(totals.grandTotal)} strong />
        {totals.paid > 0 ? <Row label="Paid" value={formatBDT(totals.paid)} /> : null}
        {totals.due > 0 ? <Row label="Due" value={formatBDT(totals.due)} /> : null}
        {totals.change > 0 ? <Row label="Change" value={formatBDT(totals.change)} /> : null}
      </div>

      {children ? <div className="mt-2.5 shrink-0 space-y-2">{children}</div> : null}
    </div>
  )
}

function Row({
  label,
  value,
  strong,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-baseline justify-between gap-2',
        strong && 'border-t border-slate-200 pt-1.5 text-base font-bold text-[#0f172a] first:border-t-0 first:pt-0',
      )}
    >
      <span className={strong ? 'text-sm font-semibold text-[#0f172a]' : 'text-text-muted'}>{label}</span>
      <span className={cn('tabular-nums', strong && 'text-[#E11D48]')}>{value}</span>
    </div>
  )
}
