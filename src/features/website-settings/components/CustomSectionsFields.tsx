import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Plus,
  Trash2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import {
  listProducts,
  listProductsByIds,
} from '@/features/products/repositories/catalog.repository'
import {
  createEmptyCustomSection,
  type CustomHomepageSection,
  type HomepageSettingsInput,
} from '../types/homepage.types'

type CategoryOption = { id: string; name: string; slug?: string | null }

export function CustomSectionsFields({
  form,
  setForm,
  categories,
}: {
  form: HomepageSettingsInput
  setForm: (next: HomepageSettingsInput) => void
  categories: CategoryOption[]
}) {
  const sections = form.customSections ?? []
  const [openId, setOpenId] = useState<string | null>(sections[0]?.id ?? null)
  const [search, setSearch] = useState('')

  const active = sections.find((s) => s.id === openId) ?? null

  const { data: productsPage, isLoading: productsLoading } = useQuery({
    queryKey: [
      'website',
      'custom-section-products',
      active?.id,
      active?.categoryId,
      search,
    ],
    queryFn: () =>
      listProducts({
        pageSize: 80,
        activeOnly: true,
        search: search.trim() || undefined,
        categoryId: active?.categoryId || undefined,
      }),
    enabled: Boolean(active),
  })

  const selectedIdsForLookup = useMemo(() => {
    return [...new Set(sections.flatMap((s) => s.productIds))]
  }, [sections])

  const { data: selectedProducts = [] } = useQuery({
    queryKey: ['website', 'custom-section-selected', selectedIdsForLookup],
    queryFn: () => listProductsByIds(selectedIdsForLookup),
    enabled: selectedIdsForLookup.length > 0,
  })

  const productById = useMemo(() => {
    const map = new Map<string, (typeof selectedProducts)[number]>()
    for (const p of productsPage?.items ?? []) map.set(p.id, p)
    for (const p of selectedProducts) map.set(p.id, p)
    return map
  }, [productsPage, selectedProducts])

  const updateSection = (id: string, patch: Partial<CustomHomepageSection>) => {
    setForm({
      ...form,
      customSections: sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    })
  }

  const addSection = () => {
    const next = createEmptyCustomSection()
    setForm({ ...form, customSections: [...sections, next] })
    setOpenId(next.id)
    setSearch('')
  }

  const removeSection = (id: string) => {
    const next = sections.filter((s) => s.id !== id)
    setForm({ ...form, customSections: next })
    if (openId === id) setOpenId(next[0]?.id ?? null)
  }

  const moveSection = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= sections.length) return
    const next = [...sections]
    ;[next[index], next[target]] = [next[target], next[index]]
    setForm({ ...form, customSections: next })
  }

  const toggleProduct = (section: CustomHomepageSection, productId: string) => {
    const exists = section.productIds.includes(productId)
    updateSection(section.id, {
      productIds: exists
        ? section.productIds.filter((id) => id !== productId)
        : [...section.productIds, productId],
    })
  }

  const moveProduct = (
    section: CustomHomepageSection,
    index: number,
    direction: -1 | 1,
  ) => {
    const next = [...section.productIds]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    updateSection(section.id, { productIds: next })
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--sf-muted)]">
        প্রতিটি কাস্টম সেকশন category-wise। আগে category সিলেক্ট করুন, তারপর সেই
        ক্যাটাগরির প্রোডাক্ট বেছে নিন। Homepage বাটনে লেখা হবে &quot;All in {'{'}Category{'}'}&quot;।
      </p>

      {sections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--sf-border)] px-4 py-8 text-center text-sm text-[var(--sf-muted)]">
          No custom sections yet.
        </p>
      ) : null}

      <div className="space-y-3">
        {sections.map((section, index) => {
          const open = openId === section.id
          return (
            <div
              key={section.id}
              className="overflow-hidden rounded-2xl border border-[var(--sf-border)] bg-white"
            >
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--sf-primary-soft)]/25"
                onClick={() => {
                  setOpenId(open ? null : section.id)
                  setSearch('')
                }}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--sf-ink)]">
                    {section.title || `Custom section ${index + 1}`}
                  </p>
                  <p className="truncate text-xs text-[var(--sf-muted)]">
                    {!section.enabled
                      ? 'Hidden on homepage'
                      : section.categoryName
                        ? `${section.categoryName} · ${section.productIds.length} products`
                        : 'Category select করুন'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span
                    role="button"
                    tabIndex={0}
                    className="rounded-lg border border-[var(--sf-border)] p-1.5 disabled:opacity-40"
                    onClick={(e) => {
                      e.stopPropagation()
                      moveSection(index, -1)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        e.stopPropagation()
                        moveSection(index, -1)
                      }
                    }}
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="rounded-lg border border-[var(--sf-border)] p-1.5"
                    onClick={(e) => {
                      e.stopPropagation()
                      moveSection(index, 1)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        e.stopPropagation()
                        moveSection(index, 1)
                      }
                    }}
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 text-[var(--sf-muted)] transition',
                      open && 'rotate-180',
                    )}
                  />
                </div>
              </button>

              {open ? (
                <div className="space-y-4 border-t border-[var(--sf-border)] px-4 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-sm font-medium text-[var(--sf-ink)]">
                      <input
                        type="checkbox"
                        checked={section.enabled}
                        onChange={(e) =>
                          updateSection(section.id, { enabled: e.target.checked })
                        }
                      />
                      Show on homepage
                    </label>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
                      onClick={() => removeSection(section.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove section
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label>Category</Label>
                      <select
                        className="mt-1 flex h-9 w-full rounded-xl border border-[var(--sf-border)] bg-white px-3 text-sm"
                        value={section.categoryId ?? ''}
                        onChange={(e) => {
                          const categoryId = e.target.value || null
                          const cat = categories.find((c) => c.id === categoryId)
                          const slug =
                            cat?.slug?.trim() ||
                            (cat?.name
                              ? cat.name
                                  .toLowerCase()
                                  .replace(/[^a-z0-9]+/g, '-')
                                  .replace(/^-+|-+$/g, '')
                              : null)
                          updateSection(section.id, {
                            categoryId,
                            categoryName: cat?.name ?? null,
                            categorySlug: slug,
                            title: section.title?.trim()
                              ? section.title
                              : cat?.name
                                ? cat.name
                                : 'Custom section',
                            productIds: [],
                          })
                          setSearch('')
                        }}
                      >
                        <option value="">Select a category…</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>Title</Label>
                      <Input
                        className="mt-1"
                        value={section.title}
                        onChange={(e) =>
                          updateSection(section.id, { title: e.target.value })
                        }
                        placeholder="e.g. Makeup Essentials"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Label>Description</Label>
                      <Input
                        className="mt-1"
                        value={section.description}
                        onChange={(e) =>
                          updateSection(section.id, { description: e.target.value })
                        }
                        placeholder="Short line under the title"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label>Select products from category</Label>
                      <button
                        type="button"
                        className="text-xs font-semibold text-[var(--sf-muted)] hover:underline"
                        onClick={() => updateSection(section.id, { productIds: [] })}
                        disabled={!section.categoryId}
                      >
                        Clear
                      </button>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--sf-muted)]">
                      {section.categoryId
                        ? `Only ${section.categoryName ?? 'this category'} products. Button on site: All in ${section.categoryName ?? 'category'}.`
                        : 'আগে category সিলেক্ট করুন — তারপর প্রোডাক্ট বেছে নিতে পারবেন।'}
                    </p>
                    <Input
                      className="mt-2 max-w-md"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search by name or SKU…"
                      disabled={!section.categoryId}
                    />

                    {!section.categoryId ? (
                      <p className="mt-3 rounded-xl border border-dashed border-[var(--sf-border)] p-4 text-sm text-[var(--sf-muted)]">
                        Category সিলেক্ট করলে এখানে সেই ক্যাটাগরির প্রোডাক্ট লিস্ট আসবে।
                      </p>
                    ) : productsLoading ? (
                      <p className="mt-4 text-sm text-[var(--sf-muted)]">Loading inventory…</p>
                    ) : (
                      <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--sf-border)] p-2">
                        {(productsPage?.items ?? []).length === 0 ? (
                          <p className="p-3 text-sm text-[var(--sf-muted)]">
                            No products found in this category.
                          </p>
                        ) : (
                          (productsPage?.items ?? []).map((product) => {
                            const checked = section.productIds.includes(product.id)
                            const stock = product.totalStock ?? 0
                            return (
                              <button
                                key={product.id}
                                type="button"
                                onClick={() => toggleProduct(section, product.id)}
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
                                    {product.categories?.name
                                      ? ` · ${product.categories.name}`
                                      : ''}
                                  </span>
                                </span>
                                <span
                                  className={cn(
                                    'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
                                    stock > 0
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-rose-50 text-rose-700',
                                  )}
                                >
                                  Stock {stock}
                                </span>
                              </button>
                            )
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {section.productIds.length > 0 ? (
                    <div>
                      <Label>Display order</Label>
                      <div className="mt-2 space-y-1.5">
                        {section.productIds.map((id, productIndex) => {
                          const product = productById.get(id)
                          return (
                            <div
                              key={id}
                              className="flex items-center gap-2 rounded-lg border border-[var(--sf-border)] px-3 py-2 text-sm"
                            >
                              <span className="min-w-0 flex-1 truncate font-medium text-[var(--sf-ink)]">
                                {product?.name ?? id}
                              </span>
                              <button
                                type="button"
                                className="rounded-lg border border-[var(--sf-border)] p-1 disabled:opacity-40"
                                disabled={productIndex === 0}
                                onClick={() => moveProduct(section, productIndex, -1)}
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                className="rounded-lg border border-[var(--sf-border)] p-1 disabled:opacity-40"
                                disabled={productIndex === section.productIds.length - 1}
                                onClick={() => moveProduct(section, productIndex, 1)}
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      <Button type="button" variant="outline" className="rounded-full" onClick={addSection}>
        <Plus className="h-4 w-4" />
        Add custom section
      </Button>
    </div>
  )
}
