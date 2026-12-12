import { useState } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import {
  MAX_BADGES_PER_PRODUCT,
  MAX_CUSTOM_BADGES,
} from '../lib/default-product-badges'
import type { HomepageSettingsInput, ProductBadgeDefinition } from '../types/homepage.types'

function slugifyBadgeId(label: string): string {
  const base = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24)
  return base || `badge-${Date.now().toString(36)}`
}

function toggleAssignment(
  form: HomepageSettingsInput,
  productId: string,
  badgeId: string,
): HomepageSettingsInput {
  const current = form.productBadgeAssignments[productId] ?? []
  const has = current.includes(badgeId)
  let nextIds: string[]
  if (has) {
    nextIds = current.filter((id) => id !== badgeId)
  } else if (current.length >= MAX_BADGES_PER_PRODUCT) {
    nextIds = [...current.slice(1), badgeId]
  } else {
    nextIds = [...current, badgeId]
  }

  const nextAssignments = { ...form.productBadgeAssignments }
  if (nextIds.length === 0) delete nextAssignments[productId]
  else nextAssignments[productId] = nextIds
  return { ...form, productBadgeAssignments: nextAssignments }
}

/** Compact badge library (HOT/NEW + custom) for use inside any product section. */
export function SectionBadgeLibrary({
  form,
  setForm,
}: {
  form: HomepageSettingsInput
  setForm: (next: HomepageSettingsInput) => void
}) {
  const [customLabel, setCustomLabel] = useState('')
  const [customColor, setCustomColor] = useState('#6B7280')
  const customCount = form.productBadgeDefinitions.filter((b) => !b.locked).length

  const addCustomBadge = () => {
    const label = customLabel.trim().toUpperCase().slice(0, 16)
    if (!label || customCount >= MAX_CUSTOM_BADGES) return
    if (form.productBadgeDefinitions.some((b) => b.label === label)) return

    let id = slugifyBadgeId(label)
    if (form.productBadgeDefinitions.some((b) => b.id === id)) {
      id = `${id}-${Date.now().toString(36).slice(-4)}`
    }

    const next: ProductBadgeDefinition = {
      id,
      label,
      bgColor: customColor,
      textColor: '#FFFFFF',
      locked: false,
    }
    setForm({
      ...form,
      productBadgeDefinitions: [...form.productBadgeDefinitions, next],
    })
    setCustomLabel('')
  }

  const removeBadge = (badgeId: string) => {
    const badge = form.productBadgeDefinitions.find((b) => b.id === badgeId)
    if (!badge || badge.locked) return
    const nextAssignments: Record<string, string[]> = {}
    for (const [productId, ids] of Object.entries(form.productBadgeAssignments)) {
      const filtered = ids.filter((id) => id !== badgeId)
      if (filtered.length > 0) nextAssignments[productId] = filtered
    }
    setForm({
      ...form,
      productBadgeDefinitions: form.productBadgeDefinitions.filter((b) => b.id !== badgeId),
      productBadgeAssignments: nextAssignments,
    })
  }

  return (
    <div className="rounded-xl border border-[var(--sf-border)] bg-[#FFF8FA]/50 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Label>Badges</Label>
          <p className="mt-0.5 text-[11px] text-[var(--sf-muted)]">
            Apply badges on selected products in display order below. No pick =
            no badge on the site. Max {MAX_BADGES_PER_PRODUCT} per product.
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {form.productBadgeDefinitions.map((badge) => (
          <div
            key={badge.id}
            className="flex items-center gap-1.5 rounded-full border border-[var(--sf-border)] bg-white py-1 pl-1 pr-2"
          >
            <span
              className="inline-flex h-6 items-center rounded-full px-2.5 text-[10px] font-bold uppercase tracking-wide"
              style={{ backgroundColor: badge.bgColor, color: badge.textColor }}
            >
              {badge.label}
            </span>
            <input
              type="color"
              value={badge.bgColor}
              onChange={(e) =>
                setForm({
                  ...form,
                  productBadgeDefinitions: form.productBadgeDefinitions.map((b) =>
                    b.id === badge.id ? { ...b, bgColor: e.target.value.toUpperCase() } : b,
                  ),
                })
              }
              className="h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
              aria-label={`${badge.label} color`}
            />
            {!badge.locked ? (
              <button
                type="button"
                className="rounded-full p-0.5 text-[var(--sf-muted)] hover:text-rose-600"
                onClick={() => removeBadge(badge.id)}
                aria-label={`Remove ${badge.label}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="min-w-[140px] flex-1">
          <Input
            className="uppercase"
            value={customLabel}
            maxLength={16}
            placeholder="Add custom (e.g. SALE)"
            onChange={(e) => setCustomLabel(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addCustomBadge()
              }
            }}
          />
        </div>
        <input
          type="color"
          value={customColor}
          onChange={(e) => setCustomColor(e.target.value.toUpperCase())}
          className="h-9 w-10 cursor-pointer rounded-lg border border-[var(--sf-border)] bg-white p-1"
          aria-label="Custom badge color"
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          disabled={!customLabel.trim() || customCount >= MAX_CUSTOM_BADGES}
          onClick={addCustomBadge}
        >
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>
    </div>
  )
}

/** Badge toggles for one product row inside a section. */
export function ProductRowBadgeToggles({
  productId,
  form,
  setForm,
  className,
}: {
  productId: string
  form: HomepageSettingsInput
  setForm: (next: HomepageSettingsInput) => void
  className?: string
}) {
  const selected = form.productBadgeAssignments[productId] ?? []

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <span className="text-[10px] font-medium text-[var(--sf-muted)]">Badges:</span>
      {form.productBadgeDefinitions.map((badge) => {
        const on = selected.includes(badge.id)
        return (
          <button
            key={badge.id}
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setForm(toggleAssignment(form, productId, badge.id))
            }}
            className={cn(
              'inline-flex h-7 items-center gap-1.5 rounded-full pl-1.5 pr-2.5 text-[10px] font-bold uppercase tracking-wide shadow-sm transition',
              'cursor-pointer hover:scale-[1.04] hover:brightness-105 active:scale-[0.98]',
              on
                ? 'ring-2 ring-white ring-offset-1 ring-offset-[var(--sf-ink)]/20'
                : 'ring-1 ring-black/10',
            )}
            style={{ backgroundColor: badge.bgColor, color: badge.textColor }}
            title={on ? `${badge.label} selected — click to remove` : `Click to add ${badge.label}`}
            aria-pressed={on}
          >
            <span
              className={cn(
                'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition',
                on
                  ? 'border-white/90 bg-white/25'
                  : 'border-white/70 bg-transparent',
              )}
              aria-hidden
            >
              {on ? <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} /> : null}
            </span>
            {badge.label}
          </button>
        )
      })}
    </div>
  )
}
