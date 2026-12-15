import { ArrowDown, ArrowUp, Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  ProductRowBadgeToggles,
  SectionBadgeLibrary,
} from './SectionProductBadges'
import { ShowHideButton } from './ShowHideButton'
import type { HomepageSettingsInput } from '../types/homepage.types'

type ProductRow = {
  id: string
  name: string
  coverUrl?: string | null
  base_sku?: string | null
  sku?: string | null
  totalStock?: number | null
  status?: string | null
  is_active?: boolean | null
  categories?: { name?: string | null } | null
}

function publicationStatusLabel(product: ProductRow): string {
  const stock = product.totalStock ?? 0
  const stockLabel = stock > 0 ? 'In Stock' : 'Out of Stock'
  return `Active · ${stockLabel}`
}

type ProductIdsKey =
  | 'bestSellingProductIds'
  | 'newArrivalsProductIds'
  | 'trendingProductIds'
  | 'featuredProductIds'

export function HomepageProductSectionFields({
  form,
  setForm,
  enabled,
  onEnabledChange,
  title,
  onTitleChange,
  description,
  onDescriptionChange,
  titlePlaceholder,
  descriptionPlaceholder,
  hint,
  productIdsKey,
  productSearch,
  onProductSearchChange,
  productOptions,
  productsLoading,
  productById,
  onSelectNewest,
  selectingNewest = false,
  onSelectHot,
  selectingHot = false,
  autoAssignHotOnSelect = false,
  maxProducts,
}: {
  form: HomepageSettingsInput
  setForm: (next: HomepageSettingsInput) => void
  enabled: boolean
  onEnabledChange: (next: boolean) => void
  title: string
  onTitleChange: (next: string) => void
  description: string
  onDescriptionChange: (next: string) => void
  titlePlaceholder: string
  descriptionPlaceholder: string
  hint: string
  productIdsKey: ProductIdsKey
  productSearch: string
  onProductSearchChange: (next: string) => void
  productOptions: ProductRow[]
  productsLoading: boolean
  productById: Map<string, ProductRow>
  onSelectNewest?: () => void
  selectingNewest?: boolean
  onSelectHot?: () => void
  selectingHot?: boolean
  autoAssignHotOnSelect?: boolean
  maxProducts?: number
}) {
  const selectedIds = form[productIdsKey]

  const toggleProduct = (id: string) => {
    const exists = selectedIds.includes(id)
    if (exists) {
      setForm({
        ...form,
        [productIdsKey]: selectedIds.filter((x) => x !== id),
      })
      return
    }

    if (maxProducts != null && selectedIds.length >= maxProducts) {
      const nextIds = [...selectedIds.slice(1), id]
      if (!autoAssignHotOnSelect) {
        setForm({ ...form, [productIdsKey]: nextIds })
        return
      }
      const current = form.productBadgeAssignments[id] ?? []
      const withHot = current.includes('hot')
        ? current
        : current.length >= 2
          ? [...current.slice(0, 1), 'hot']
          : [...current, 'hot']
      setForm({
        ...form,
        [productIdsKey]: nextIds,
        productBadgeAssignments: {
          ...form.productBadgeAssignments,
          [id]: withHot,
        },
      })
      return
    }

    const nextIds = [...selectedIds, id]
    if (!autoAssignHotOnSelect) {
      setForm({ ...form, [productIdsKey]: nextIds })
      return
    }

    const current = form.productBadgeAssignments[id] ?? []
    const withHot = current.includes('hot')
      ? current
      : current.length >= 2
        ? [...current.slice(0, 1), 'hot']
        : [...current, 'hot']
    setForm({
      ...form,
      [productIdsKey]: nextIds,
      productBadgeAssignments: {
        ...form.productBadgeAssignments,
        [id]: withHot,
      },
    })
  }

  const moveSelected = (index: number, direction: -1 | 1) => {
    const next = [...selectedIds]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setForm({ ...form, [productIdsKey]: next })
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--sf-muted)]">{hint}</p>
        <ShowHideButton
          showing={enabled}
          onToggle={() => onEnabledChange(!enabled)}
          showLabel="Show on site"
          hideLabel="Hide on site"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label>Section title</Label>
          <Input
            className="mt-1"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder={titlePlaceholder}
          />
        </div>
        <div className="sm:col-span-2">
          <Label>Description</Label>
          <Input
            className="mt-1"
            value={description}
            onChange={(e) => onDescriptionChange(e.target.value)}
            placeholder={descriptionPlaceholder}
          />
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label>Select from inventory</Label>
          <div className="flex flex-wrap gap-3">
            {onSelectNewest ? (
              <button
                type="button"
                className="text-xs font-semibold text-[var(--sf-primary)] hover:underline disabled:opacity-50"
                disabled={selectingNewest}
                onClick={() => onSelectNewest()}
              >
                {selectingNewest ? 'Selecting…' : 'Select newest 10'}
              </button>
            ) : null}
            {onSelectHot ? (
              <button
                type="button"
                className="text-xs font-semibold text-[var(--sf-primary)] hover:underline disabled:opacity-50"
                disabled={selectingHot}
                onClick={() => onSelectHot()}
              >
                {selectingHot ? 'Selecting…' : 'Select HOT 10'}
              </button>
            ) : null}
            <button
              type="button"
              className="text-xs font-semibold text-[var(--sf-muted)] hover:underline"
              onClick={() => setForm({ ...form, [productIdsKey]: [] })}
            >
              Clear
            </button>
          </div>
        </div>
        <p className="mt-1 text-[11px] text-[var(--sf-muted)]">
          {productIdsKey === 'newArrivalsProductIds'
            ? 'List shows HQ in-stock website products only. Selected = manual priority; HQ OOS hides on site but stays saved. Empty = full auto New Arrivals.'
            : productIdsKey === 'trendingProductIds'
              ? 'List shows HQ in-stock website products only. Selected = manual priority; HQ OOS hides on site but stays saved. Empty = auto 7-day sales momentum.'
              : productIdsKey === 'featuredProductIds'
                ? `HQ in-stock website products only. Pick up to ${maxProducts ?? 4}. Card label shows that product's category (e.g. 02 — SKIN CARE).`
                : 'Best Selling: Active website products selectable even with HQ stock 0. Selected pins still show on site as Currently Unavailable. Empty slots auto-fill from ranking (HQ stock).'}
        </p>
        <Input
          className="mt-2 max-w-md"
          value={productSearch}
          onChange={(e) => onProductSearchChange(e.target.value)}
          placeholder="Search by name or SKU…"
        />

        {productsLoading ? (
          <p className="mt-4 text-sm text-[var(--sf-muted)]">Loading inventory…</p>
        ) : (
          <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--sf-border)] p-2">
            {productOptions.length === 0 ? (
              <p className="p-3 text-sm text-[var(--sf-muted)]">
                No HQ in-stock website products found.
              </p>
            ) : (
              productOptions.map((product) => {
                const checked = selectedIds.includes(product.id)
                const stock = product.totalStock ?? 0
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => toggleProduct(product.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition',
                      checked
                        ? 'border-[var(--sf-primary)] bg-[var(--sf-primary-soft)]/50'
                        : 'border-transparent hover:bg-[var(--sf-primary-soft)]/30',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border',
                        checked
                          ? 'border-[var(--sf-primary)] bg-[var(--sf-primary)] text-white'
                          : 'border-[var(--sf-border)]',
                      )}
                    >
                      {checked ? <Check className="h-3 w-3" /> : null}
                    </span>
                    <span className="flex h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-[var(--sf-primary-soft)]/40 ring-1 ring-[var(--sf-border)]">
                      {product.coverUrl ? (
                        <img
                          src={product.coverUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="m-auto text-[10px] font-bold text-[var(--sf-primary)]">
                          {product.name.slice(0, 1)}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-[var(--sf-ink)]">
                        {product.name}
                      </span>
                      <span className="block truncate text-[11px] text-[var(--sf-muted)]">
                        {product.base_sku || product.sku || '—'}
                        {product.categories?.name ? ` · ${product.categories.name}` : ''}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        stock > 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800',
                      )}
                      title="HQ saleable stock only"
                    >
                      {publicationStatusLabel(product)}
                    </span>
                  </button>
                )
              })
            )}
          </div>
        )}
      </div>

      {selectedIds.length > 0 ? (
        <div className="space-y-4">
          <SectionBadgeLibrary form={form} setForm={setForm} />
          <div>
            <Label>Manual priority order & badges ({selectedIds.length})</Label>
            <p className="mt-0.5 text-[11px] text-[var(--sf-muted)]">
              {productIdsKey === 'bestSellingProductIds'
                ? 'Manual pins appear first (stock ছাড়াও সাইটে দেখাবে). Remaining slots auto-fill without duplicates. Badges are labels only.'
                : 'Manual pins appear first when HQ stock is available. HQ OOS pins stay saved but hide on the website. Remaining slots auto-fill without duplicates. Badges are labels only.'}
            </p>
            <div className="mt-2 space-y-2">
              {selectedIds.map((id, index) => {
                const product = productById.get(id) ?? null
                return (
                  <div
                    key={id}
                    className="rounded-xl border border-[var(--sf-border)] bg-[#FFF5F8]/60 px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-[#FFC6D8]">
                        {product?.coverUrl ? (
                          <img
                            src={product.coverUrl}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="m-auto text-[10px] font-bold text-[#FF477E]">
                            {(product?.name ?? '?').slice(0, 1)}
                          </span>
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="block truncate text-sm font-medium text-[var(--sf-ink)]">
                            {product?.name ?? id}
                          </span>
                          {productIdsKey !== 'featuredProductIds' ? (
                            <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                              Manual
                            </span>
                          ) : null}
                        </span>
                        <span className="block text-[11px] text-[var(--sf-muted)]">
                          {product
                            ? publicationStatusLabel(product)
                            : 'Saved selection (may be hidden on storefront)'}
                        </span>
                      </span>
                      <button
                        type="button"
                        aria-label="Move up"
                        disabled={index === 0}
                        className="rounded-lg border border-[var(--sf-border)] p-1.5 disabled:opacity-40"
                        onClick={() => moveSelected(index, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move down"
                        disabled={index === selectedIds.length - 1}
                        className="rounded-lg border border-[var(--sf-border)] p-1.5 disabled:opacity-40"
                        onClick={() => moveSelected(index, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <ProductRowBadgeToggles
                      productId={id}
                      form={form}
                      setForm={setForm}
                      className="mt-2"
                    />
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}
