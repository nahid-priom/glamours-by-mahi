import { useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ImagePlus,
  Loader2,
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
import { homepageService } from '../services/homepage.service'
import {
  createEmptyShopByStyle,
  type HomepageSettingsInput,
  type ShopByStyleItem,
} from '../types/homepage.types'

export function ShopByStyleFields({
  form,
  setForm,
}: {
  form: HomepageSettingsInput
  setForm: (next: HomepageSettingsInput) => void
}) {
  const styles = form.shopByStyles ?? []
  const [openId, setOpenId] = useState<string | null>(styles[0]?.id ?? null)
  const [search, setSearch] = useState('')
  const active = styles.find((s) => s.id === openId) ?? null
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const { data: productsPage, isLoading: productsLoading } = useQuery({
    queryKey: ['website', 'shop-by-style-products', active?.id, search],
    queryFn: () =>
      listProducts({
        pageSize: 80,
        activeOnly: true,
        search: search.trim() || undefined,
      }),
    enabled: Boolean(active),
  })

  const selectedIdsForLookup = useMemo(
    () => [...new Set(styles.flatMap((s) => s.productIds))],
    [styles],
  )

  const { data: selectedProducts = [] } = useQuery({
    queryKey: ['website', 'shop-by-style-selected', selectedIdsForLookup],
    queryFn: () => listProductsByIds(selectedIdsForLookup),
    enabled: selectedIdsForLookup.length > 0,
  })

  const productById = useMemo(() => {
    const map = new Map<string, (typeof selectedProducts)[number]>()
    for (const p of productsPage?.items ?? []) map.set(p.id, p)
    for (const p of selectedProducts) map.set(p.id, p)
    return map
  }, [productsPage, selectedProducts])

  const updateStyle = (id: string, patch: Partial<ShopByStyleItem>) => {
    setForm({
      ...form,
      shopByStyles: styles.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    })
  }

  const addStyle = () => {
    const next = createEmptyShopByStyle()
    setForm({
      ...form,
      shopByStyleEnabled: true,
      shopByStyles: [...styles, next],
    })
    setOpenId(next.id)
    setSearch('')
  }

  const removeStyle = (id: string) => {
    const removed = styles.find((s) => s.id === id)
    if (removed?.imagePath) {
      void homepageService.removeShopByStyleImage(removed.imagePath).catch(() => undefined)
    }
    const next = styles.filter((s) => s.id !== id)
    setForm({ ...form, shopByStyles: next })
    if (openId === id) setOpenId(next[0]?.id ?? null)
  }

  const moveStyle = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= styles.length) return
    const next = [...styles]
    ;[next[index], next[target]] = [next[target], next[index]]
    setForm({ ...form, shopByStyles: next })
  }

  const toggleProduct = (style: ShopByStyleItem, productId: string) => {
    const exists = style.productIds.includes(productId)
    updateStyle(style.id, {
      productIds: exists
        ? style.productIds.filter((id) => id !== productId)
        : [...style.productIds, productId],
    })
  }

  const moveProduct = (style: ShopByStyleItem, index: number, direction: -1 | 1) => {
    const next = [...style.productIds]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    updateStyle(style.id, { productIds: next })
  }

  const handleUpload = async (style: ShopByStyleItem, file: File | undefined) => {
    if (!file) return
    setUploadError(null)
    setUploading(true)
    try {
      const path = await homepageService.uploadShopByStyleImage(file, style.id)
      if (style.imagePath) {
        try {
          await homepageService.removeShopByStyleImage(style.imagePath)
        } catch {
          /* best-effort */
        }
      }
      updateStyle(style.id, { imagePath: path })
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-primary-soft)]/35 px-4 py-3">
        <label className="flex items-center gap-2 text-sm font-medium text-[var(--sf-ink)]">
          <input
            type="checkbox"
            checked={form.shopByStyleEnabled === true}
            onChange={(e) => setForm({ ...form, shopByStyleEnabled: e.target.checked })}
            className="h-4 w-4 rounded border-[var(--sf-border)]"
          />
          Show Shop by Style on homepage
        </label>
        <p className="mt-1 text-sm text-[var(--sf-muted)]">
          Style কার্ড অ্যাড করুন — নাম + ছবি + প্রোডাক্ট। টগল অন না থাকলে homepage-এ
          দেখাবে না। Add style চাপলে টগল অটো অন হবে।
        </p>
      </div>

      {styles.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--sf-border)] px-4 py-8 text-center text-sm text-[var(--sf-muted)]">
          No styles yet — add Office, Party, Wedding…
        </p>
      ) : null}

      <div className="space-y-3">
        {styles.map((style, index) => {
          const open = openId === style.id
          const preview = style.imagePath
            ? homepageService.mediaUrl(style.imagePath)
            : null
          return (
            <div
              key={style.id}
              className="overflow-hidden rounded-2xl border border-[var(--sf-border)] bg-white"
            >
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--sf-primary-soft)]/25"
                onClick={() => {
                  setOpenId(open ? null : style.id)
                  setSearch('')
                  setUploadError(null)
                }}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--sf-ink)]">
                    {style.name || `Style ${index + 1}`}
                  </p>
                  <p className="truncate text-xs text-[var(--sf-muted)]">
                    {style.productIds.length} products
                    {style.imagePath ? ' · image set' : ' · no image'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span
                    role="button"
                    tabIndex={0}
                    className="rounded-lg border border-[var(--sf-border)] p-1.5"
                    onClick={(e) => {
                      e.stopPropagation()
                      moveStyle(index, -1)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        e.stopPropagation()
                        moveStyle(index, -1)
                      }
                    }}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </span>
                  <span
                    role="button"
                    tabIndex={0}
                    className="rounded-lg border border-[var(--sf-border)] p-1.5"
                    onClick={(e) => {
                      e.stopPropagation()
                      moveStyle(index, 1)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        e.stopPropagation()
                        moveStyle(index, 1)
                      }
                    }}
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
                  <div className="flex justify-end">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
                      onClick={() => removeStyle(style.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove style
                    </button>
                  </div>

                  <div>
                    <Label>Style name</Label>
                    <Input
                      className="mt-1"
                      value={style.name}
                      onChange={(e) => updateStyle(style.id, { name: e.target.value })}
                      placeholder="e.g. Party"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Card image</Label>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileRef.current?.click()}
                      className="relative flex aspect-[3/4] w-full max-w-[180px] items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--sf-border)] bg-[var(--sf-primary-soft)]/40"
                    >
                      {preview ? (
                        <img src={preview} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="flex flex-col items-center gap-2 text-sm text-[var(--sf-muted)]">
                          {uploading ? (
                            <Loader2 className="h-5 w-5 animate-spin" />
                          ) : (
                            <ImagePlus className="h-5 w-5" />
                          )}
                          {uploading ? 'Uploading…' : 'Upload image'}
                        </span>
                      )}
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="hidden"
                      onChange={(e) => void handleUpload(style, e.target.files?.[0])}
                    />
                    {preview ? (
                      <button
                        type="button"
                        className="text-xs font-medium text-[var(--sf-muted)] hover:text-[var(--sf-primary)]"
                        onClick={() => updateStyle(style.id, { imagePath: null })}
                      >
                        Remove image
                      </button>
                    ) : null}
                    {uploadError ? (
                      <p className="text-xs text-[var(--sf-danger,#D92D20)]">{uploadError}</p>
                    ) : null}
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label>Select products for this style</Label>
                      <button
                        type="button"
                        className="text-xs font-semibold text-[var(--sf-muted)] hover:underline"
                        onClick={() => updateStyle(style.id, { productIds: [] })}
                      >
                        Clear
                      </button>
                    </div>
                    <Input
                      className="mt-2 max-w-md"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search by name or SKU…"
                    />
                    {productsLoading ? (
                      <p className="mt-4 text-sm text-[var(--sf-muted)]">Loading inventory…</p>
                    ) : (
                      <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto rounded-xl border border-[var(--sf-border)] p-2">
                        {(productsPage?.items ?? []).map((product) => {
                          const checked = style.productIds.includes(product.id)
                          return (
                            <button
                              key={product.id}
                              type="button"
                              onClick={() => toggleProduct(style, product.id)}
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
                              <span className="min-w-0 flex-1 truncate font-medium text-[var(--sf-ink)]">
                                {product.name}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>

                  {style.productIds.length > 0 ? (
                    <div>
                      <Label>Display order</Label>
                      <div className="mt-2 space-y-1.5">
                        {style.productIds.map((id, productIndex) => {
                          const product = productById.get(id)
                          return (
                            <div
                              key={id}
                              className="flex items-center gap-2 rounded-lg border border-[var(--sf-border)] px-3 py-2 text-sm"
                            >
                              <span className="min-w-0 flex-1 truncate font-medium">
                                {product?.name ?? id}
                              </span>
                              <button
                                type="button"
                                className="rounded-lg border border-[var(--sf-border)] p-1 disabled:opacity-40"
                                disabled={productIndex === 0}
                                onClick={() => moveProduct(style, productIndex, -1)}
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                className="rounded-lg border border-[var(--sf-border)] p-1 disabled:opacity-40"
                                disabled={productIndex === style.productIds.length - 1}
                                onClick={() => moveProduct(style, productIndex, 1)}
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

      <Button type="button" variant="outline" className="rounded-full" onClick={addStyle}>
        <Plus className="h-4 w-4" />
        Add style
      </Button>
    </div>
  )
}
