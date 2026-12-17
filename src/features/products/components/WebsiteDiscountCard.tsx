import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Globe2, Loader2, PowerOff, Save } from 'lucide-react'
import { AppDateTimeField } from '@/components/date-picker'
import { PermissionGate } from '@/components/permission-gate/PermissionGate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { formatBDT } from '@/lib/format'
import { supabase } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { invalidateStorefrontCache } from '@/features/storefront/storefront.service'
import { PM } from '../lib/product-module-theme'
import {
  applyWebsiteDiscount,
  validateWebsiteDiscountInput,
  type WebsiteDiscountType,
} from '../lib/website-discount'
import { listBranchPrices, upsertBranchPrice } from '../repositories/catalog.repository'

type Props = {
  productId: string
  /** Fallback regular price when HQ retail row is empty (e.g. form selling price). */
  regularPriceHint?: number
  variantId?: string | null
  className?: string
  compact?: boolean
}

type DiscountForm = {
  enabled: boolean
  type: WebsiteDiscountType
  value: string
  startsAt: string
  endsAt: string
}

function toLocalInputValue(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
  return `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}T${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`
}

function fromLocalInputValue(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const d = new Date(trimmed)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

type FieldErrors = Partial<Record<'value' | 'startsAt' | 'endsAt', string>>

/** Value, start and end are all required before a website discount can be switched on. */
function getDiscountFieldErrors(form: DiscountForm, regularPrice: number): FieldErrors {
  const errors: FieldErrors = {}
  const raw = form.value.trim()
  const value = Number(raw)
  if (!raw) errors.value = 'Enter a discount value.'
  else if (!Number.isFinite(value) || value <= 0) errors.value = 'Value must be greater than 0.'
  else if (form.type === 'percent' && value >= 100) errors.value = 'Percent must be less than 100.'
  else if (form.type === 'fixed' && regularPrice > 0 && value >= regularPrice) {
    errors.value = `Must be less than the regular price (${formatBDT(regularPrice)}).`
  }

  const start = fromLocalInputValue(form.startsAt)
  const end = fromLocalInputValue(form.endsAt)
  if (!start) errors.startsAt = 'Select a start date & time.'
  if (!end) errors.endsAt = 'Select an end date & time.'
  else if (new Date(end).getTime() <= Date.now()) errors.endsAt = 'End date & time is already past.'
  else if (start && new Date(end).getTime() <= new Date(start).getTime()) {
    errors.endsAt = 'End must be after the start.'
  }
  return errors
}

export function WebsiteDiscountCard({
  productId,
  regularPriceHint = 0,
  variantId = null,
  className,
  compact = true,
}: Props) {
  const qc = useQueryClient()
  const { toast } = useToast()
  const [form, setForm] = useState<DiscountForm>({
    enabled: false,
    type: 'fixed',
    value: '',
    startsAt: '',
    endsAt: '',
  })
  /** Field errors show after the first save attempt, then update live while editing. */
  const [showErrors, setShowErrors] = useState(false)

  const { data: hqBranch, isLoading: branchLoading } = useQuery({
    queryKey: ['hq-branch-central'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('branches')
        .select('id, name, is_central')
        .is('deleted_at', null)
        .eq('is_active', true)
        .order('is_central', { ascending: false })
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      return data as { id: string; name: string; is_central: boolean } | null
    },
  })

  const { data: prices, isLoading: pricesLoading } = useQuery({
    queryKey: ['branch-prices', productId, variantId],
    queryFn: () => listBranchPrices(productId, variantId),
    enabled: Boolean(productId),
  })

  const hqPrice = useMemo(() => {
    if (!hqBranch || !prices) return null
    return prices.find((p) => p.branch_id === hqBranch.id) ?? null
  }, [hqBranch, prices])

  const regularPrice = useMemo(() => {
    if (hqPrice?.retail_price != null && Number(hqPrice.retail_price) > 0) {
      return Number(hqPrice.retail_price)
    }
    return Number(regularPriceHint) > 0 ? Number(regularPriceHint) : 0
  }, [hqPrice, regularPriceHint])

  useEffect(() => {
    setForm({
      enabled: Boolean(hqPrice?.website_discount_enabled),
      type: (hqPrice?.website_discount_type as WebsiteDiscountType) || 'fixed',
      value:
        hqPrice?.website_discount_value != null
          ? String(hqPrice.website_discount_value)
          : '',
      startsAt: toLocalInputValue(hqPrice?.website_discount_starts_at),
      endsAt: toLocalInputValue(hqPrice?.website_discount_ends_at),
    })
    setShowErrors(false)
  }, [hqPrice])

  const fieldErrors = form.enabled ? getDiscountFieldErrors(form, regularPrice) : {}
  const hasFieldErrors = Object.keys(fieldErrors).length > 0
  const visibleErrors: FieldErrors = showErrors ? fieldErrors : {}

  const preview = applyWebsiteDiscount(regularPrice, {
    enabled: form.enabled,
    type: form.type,
    value: form.value.trim() ? Number(form.value) : null,
    startsAt: fromLocalInputValue(form.startsAt),
    endsAt: fromLocalInputValue(form.endsAt),
  })

  const saveMutation = useMutation({
    mutationFn: async (mode: 'save' | 'deactivate' = 'save') => {
      if (!hqBranch?.id) throw new Error('Head Office branch not found.')

      const enabled = mode === 'deactivate' ? false : form.enabled
      if (enabled) {
        const fieldError = Object.values(getDiscountFieldErrors(form, regularPrice))[0]
        if (fieldError) throw new Error(fieldError)
        const err = validateWebsiteDiscountInput({
          enabled: true,
          type: form.type,
          value: form.value.trim() ? Number(form.value) : null,
          regularPrice,
          startsAt: fromLocalInputValue(form.startsAt),
          endsAt: fromLocalInputValue(form.endsAt),
        })
        if (err) throw new Error(err)
      }

      await upsertBranchPrice({
        branch_id: hqBranch.id,
        product_id: productId,
        variant_id: variantId,
        // Preserve existing retail/wholesale; only patch website discount.
        retail_price: hqPrice?.retail_price ?? (regularPrice > 0 ? regularPrice : null),
        wholesale_price: hqPrice?.wholesale_price ?? null,
        patchWebsiteDiscount: true,
        website_discount_enabled: enabled,
        website_discount_type: enabled ? form.type : null,
        website_discount_value: enabled ? Number(form.value) : null,
        website_discount_starts_at: enabled ? fromLocalInputValue(form.startsAt) : null,
        website_discount_ends_at: enabled ? fromLocalInputValue(form.endsAt) : null,
      })

      if (mode === 'deactivate') {
        setForm((f) => ({ ...f, enabled: false }))
      }

      return { enabled }
    },
    onSuccess: (result) => {
      void qc.invalidateQueries({ queryKey: ['branch-prices', productId, variantId] })
      invalidateStorefrontCache()
      toast(
        result.enabled
          ? 'Website discount saved — live on storefront'
          : 'Website discount deactivated',
      )
    },
    onError: (e) => {
      toast(e instanceof Error ? e.message : 'Could not save website discount', 'error')
    },
  })

  const isDiscountConfigured = Boolean(hqPrice?.website_discount_enabled) || form.enabled

  const loading = branchLoading || pricesLoading

  return (
    <PermissionGate permission="products.manage_prices">
      <div
        className={cn(
          'rounded-xl border border-[#FECDD3] bg-gradient-to-br from-[#FFF7F9] to-white',
          compact ? 'p-3.5' : 'p-4',
          className,
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E11D48] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                <Globe2 className="h-3 w-3" />
                Website only
              </span>
              {form.enabled && preview.active ? (
                <span className={PM.chip}>-{preview.discountPercent}% live</span>
              ) : form.enabled ? (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-medium text-amber-800">
                  Scheduled / check dates
                </span>
              ) : (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-medium text-slate-500">
                  Off
                </span>
              )}
            </div>
            <h4 className="mt-1.5 text-sm font-semibold text-[#111111]">
              Website product discount
            </h4>
            <p className="mt-0.5 text-[11px] leading-snug text-[#6B7280]">
              E-commerce price only · POS retail stays unchanged
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isDiscountConfigured ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-slate-300 text-slate-700 hover:bg-slate-50"
                disabled={saveMutation.isPending || loading || !hqBranch?.id}
                onClick={() => saveMutation.mutate('deactivate')}
              >
                {saveMutation.isPending && saveMutation.variables === 'deactivate' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <>
                    <PowerOff className="mr-1 h-3.5 w-3.5" />
                    Deactivate
                  </>
                )}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              className={cn(PM.btn)}
              disabled={saveMutation.isPending || loading || !hqBranch?.id}
              onClick={() => {
                if (form.enabled && hasFieldErrors) {
                  setShowErrors(true)
                  toast('Fill in the discount value, start and end date before saving.', 'error')
                  return
                }
                saveMutation.mutate('save')
              }}
            >
              {saveMutation.isPending && saveMutation.variables === 'save' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <>
                  <Save className="mr-1 h-3.5 w-3.5" />
                  Save discount
                </>
              )}
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="mt-3 flex items-center gap-2 text-xs text-[#6B7280]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading HQ pricing…
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-[#FECDD3]/80 bg-white/80 px-2.5 py-2">
                <p className="text-[10px] uppercase tracking-wide text-[#9F1239]/80">Regular</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#111111]">
                  {regularPrice > 0 ? formatBDT(regularPrice) : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-[#FECDD3]/80 bg-white/80 px-2.5 py-2">
                <p className="text-[10px] uppercase tracking-wide text-[#9F1239]/80">Website</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#E11D48]">
                  {preview.active
                    ? formatBDT(preview.finalPrice)
                    : regularPrice > 0
                      ? formatBDT(regularPrice)
                      : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-[#FECDD3]/80 bg-white/80 px-2.5 py-2">
                <p className="text-[10px] uppercase tracking-wide text-[#9F1239]/80">Save</p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#111111]">
                  {preview.active ? formatBDT(preview.discountAmount) : formatBDT(0)}
                </p>
              </div>
              <div className="rounded-lg border border-[#FECDD3]/80 bg-white/80 px-2.5 py-2">
                <p className="text-[10px] uppercase tracking-wide text-[#9F1239]/80">POS</p>
                <p className="mt-0.5 text-sm font-semibold text-[#111111]">Unchanged</p>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm font-medium text-[#111111]">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-[#FECDD3] text-[#E11D48] focus:ring-[#E11D48]/30"
                checked={form.enabled}
                onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
              />
              Enable website discount on this product
            </label>

            {form.enabled ? (
              <div className="space-y-2">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Type</Label>
                    <Select
                      value={form.type}
                      onValueChange={(v) =>
                        setForm((f) => ({ ...f, type: v as WebsiteDiscountType }))
                      }
                    >
                      <SelectTrigger className="h-9">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fixed">Fixed ৳</SelectItem>
                        <SelectItem value="percent">Percent %</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Value {form.type === 'percent' ? '(%)' : '(৳)'} *
                    </Label>
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      aria-invalid={Boolean(visibleErrors.value)}
                      className={cn('h-9', visibleErrors.value && 'border-[#E11D48] focus-visible:ring-[#E11D48]/30')}
                      placeholder={form.type === 'percent' ? '20' : '300'}
                      value={form.value}
                      onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
                    />
                    <FieldError message={visibleErrors.value} />
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <AppDateTimeField
                      label="Start (Asia/Dhaka) *"
                      value={form.startsAt}
                      onChange={(next) => setForm((f) => ({ ...f, startsAt: next }))}
                    />
                    <FieldError message={visibleErrors.startsAt} />
                  </div>
                  <div>
                    <AppDateTimeField
                      label="End (Asia/Dhaka) *"
                      value={form.endsAt}
                      onChange={(next) => setForm((f) => ({ ...f, endsAt: next }))}
                    />
                    <FieldError message={visibleErrors.endsAt} />
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </PermissionGate>
  )
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p className="mt-1 text-[11px] font-medium text-[#E11D48]" role="alert">
      {message}
    </p>
  )
}
