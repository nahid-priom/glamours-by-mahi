import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Check, Loader2, Save } from 'lucide-react'
import { ShowHideButton } from '../components/ShowHideButton'
import {
  listCategories,
  listNewestProductIds,
  listProducts,
  listProductsByIds,
} from '@/features/products/repositories/catalog.repository'
import { cn } from '@/lib/utils'
import { homepageService } from '../services/homepage.service'
import { HomepageProductSectionFields } from '../components/HomepageProductSectionFields'
import { PromoBannerFields } from '../components/PromoBannerFields'
import { FlashSaleFields } from '../components/FlashSaleFields'
import { CustomSectionsFields } from '../components/CustomSectionsFields'
import { ShopByStyleFields } from '../components/ShopByStyleFields'
import { BeautyGuideFields } from '../components/BeautyGuideFields'
import { CustomerTalkFields } from '../components/CustomerTalkFields'
import {
  ensureHotBadgeOnProducts,
  productIdsWithHotBadge,
} from '../lib/default-product-badges'
import { WebsiteTabs } from './WebsiteSettingsPage'
import {
  createDefaultCustomerTalk,
  type HomepageSettingsInput,
} from '../types/homepage.types'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { toastRpcError } from '@/lib/errors/rpc-error'

function HomepageSectionAccordion({
  sectionLabel,
  title,
  summary,
  open,
  onToggle,
  children,
  footer,
}: {
  sectionLabel: string
  title: string
  summary?: string
  open: boolean
  onToggle: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--sf-border)] bg-white">
      <div className="flex w-full items-center gap-3 px-5 py-4 sm:px-6">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--sf-muted)]">
            {sectionLabel}
          </p>
          <h2 className="mt-0.5 font-serif text-xl text-[var(--sf-ink)] sm:text-2xl">{title}</h2>
          {summary ? (
            <p className="mt-0.5 truncate text-sm text-[var(--sf-muted)]">{summary}</p>
          ) : null}
        </div>
        <ShowHideButton
          showing={open}
          onToggle={onToggle}
          showLabel="Open"
          hideLabel="Close"
          size="sm"
          withIcon={false}
        />
      </div>
      {open ? (
        <div className="space-y-5 border-t border-[var(--sf-border)] px-5 py-5 sm:px-6 sm:py-6">
          {children}
          {footer ? (
            <div className="flex justify-end border-t border-[var(--sf-border)] pt-4">
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function SectionSaveButton({
  saving,
  savedFlash,
  disabled,
  onSave,
}: {
  saving: boolean
  savedFlash: boolean
  disabled: boolean
  onSave: () => void
}) {
  return (
    <Button
      type="button"
      className="rounded-full"
      disabled={disabled || saving}
      onClick={onSave}
    >
      {saving ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : savedFlash ? (
        <Check className="h-4 w-4" />
      ) : (
        <Save className="h-4 w-4" />
      )}
      {savedFlash ? 'Saved' : 'Save section'}
    </Button>
  )
}

export function HomepageSectionsPage() {
  const qc = useQueryClient()
  const { toast } = useToast()
  const { data: settings, isLoading } = useQuery({
    queryKey: ['website', 'homepage-settings'],
    queryFn: () => homepageService.get(),
  })
  const { data: categoriesPage, isLoading: catsLoading } = useQuery({
    queryKey: ['website', 'homepage-categories'],
    queryFn: () => listCategories({ pageSize: 200, activeOnly: true }),
  })

  const [form, setForm] = useState<HomepageSettingsInput | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)
  const [openSection, setOpenSection] = useState<string | null>(null)
  const [bestSellingSearch, setBestSellingSearch] = useState('')
  const [newArrivalsSearch, setNewArrivalsSearch] = useState('')
  const [trendingSearch, setTrendingSearch] = useState('')
  const [featuredSearch, setFeaturedSearch] = useState('')
  const [selectingNewest, setSelectingNewest] = useState(false)
  const [selectingHot, setSelectingHot] = useState(false)
  const [autoNewestTried, setAutoNewestTried] = useState(false)
  const [autoHotTried, setAutoHotTried] = useState(false)

  const categories = useMemo(() => {
    const items = categoriesPage?.items ?? []
    return [...items].sort((a, b) => a.name.localeCompare(b.name))
  }, [categoriesPage])

  const categoryById = useMemo(() => {
    const map = new Map(categories.map((c) => [c.id, c]))
    return map
  }, [categories])

  const activeProductSearch =
    openSection === 'new-arrivals'
      ? newArrivalsSearch
      : openSection === 'trending'
        ? trendingSearch
        : openSection === 'featured'
          ? featuredSearch
          : bestSellingSearch

  const { data: productsPage, isLoading: productsLoading } = useQuery({
    queryKey: [
      'website',
      'homepage-section-products',
      openSection,
      activeProductSearch,
      openSection === 'new-arrivals' ? 'recently_added' : 'name',
    ],
    queryFn: () =>
      listProducts({
        pageSize: 80,
        activeOnly: true,
        search: activeProductSearch.trim() || undefined,
        sort: openSection === 'new-arrivals' ? 'recently_added' : undefined,
      }),
    enabled:
      openSection === 'best-selling' ||
      openSection === 'new-arrivals' ||
      openSection === 'trending' ||
      openSection === 'featured',
  })

  const productOptions = productsPage?.items ?? []

  const selectedIdsForLookup = useMemo(() => {
    if (!form) return [] as string[]
    return [
      ...new Set([
        ...form.bestSellingProductIds,
        ...form.newArrivalsProductIds,
        ...form.trendingProductIds,
        ...form.featuredProductIds,
      ]),
    ]
  }, [form])

  const { data: selectedProducts = [] } = useQuery({
    queryKey: ['website', 'homepage-section-selected', selectedIdsForLookup],
    queryFn: () => listProductsByIds(selectedIdsForLookup),
    enabled: selectedIdsForLookup.length > 0,
  })

  const productById = useMemo(() => {
    const map = new Map<string, (typeof productOptions)[number]>()
    for (const p of productOptions) map.set(p.id, p)
    for (const p of selectedProducts) map.set(p.id, p)
    return map
  }, [productOptions, selectedProducts])

  useEffect(() => {
    if (!settings) return
    setForm({
      categoriesEnabled: settings.categoriesEnabled !== false,
      categoriesTitle: settings.categoriesTitle || 'Categories',
      categoryIds: settings.categoryIds ?? [],
      bestSellingEnabled: settings.bestSellingEnabled !== false,
      bestSellingTitle: settings.bestSellingTitle || 'Best Selling Products',
      bestSellingDescription:
        settings.bestSellingDescription || 'Customer Favorites, Trusted by Thousands.',
      bestSellingProductIds: settings.bestSellingProductIds ?? [],
      newArrivalsEnabled: settings.newArrivalsEnabled !== false,
      newArrivalsTitle: settings.newArrivalsTitle || 'New Arrivals',
      newArrivalsDescription:
        settings.newArrivalsDescription || 'Fresh drops you will love.',
      newArrivalsProductIds: settings.newArrivalsProductIds ?? [],
      trendingEnabled: settings.trendingEnabled !== false,
      trendingTitle: settings.trendingTitle || 'Trending Now',
      trendingDescription: settings.trendingDescription || 'Most loved this week',
      trendingProductIds: settings.trendingProductIds ?? [],
      featuredEnabled: settings.featuredEnabled !== false,
      featuredTitle: settings.featuredTitle || "This week's edit",
      featuredDescription:
        settings.featuredDescription || 'Four handpicked pieces, refreshed every week.',
      featuredProductIds: settings.featuredProductIds ?? [],
      promoBannerEnabled: settings.promoBannerEnabled !== false,
      promoBanners: settings.promoBanners ?? [],
      flashEnabled: settings.flashEnabled === true,
      flashTitle: settings.flashTitle || 'Mahi Flash',
      flashSubtitle: settings.flashSubtitle || 'Ends in',
      flashEndsAt: settings.flashEndsAt ?? null,
      flashLinkUrl: settings.flashLinkUrl || '/shop',
      customSections: (settings.customSections ?? []).map((section) => {
        const cat = categories.find((c) => c.id === section.categoryId)
        const name = section.categoryName || cat?.name || null
        const slug =
          section.categorySlug ||
          cat?.slug ||
          (name
            ? name
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '')
            : null)
        return {
          ...section,
          categoryName: name,
          categorySlug: slug,
        }
      }),
      shopByStyleEnabled: settings.shopByStyleEnabled === true,
      shopByStyles: settings.shopByStyles ?? [],
      beautyGuideEnabled: settings.beautyGuideEnabled === true,
      beautyGuides: settings.beautyGuides ?? [],
      customerTalk: settings.customerTalk ?? createDefaultCustomerTalk(),
      productBadgeDefinitions: settings.productBadgeDefinitions ?? [],
      productBadgeAssignments: settings.productBadgeAssignments ?? {},
    })
    setAutoNewestTried(false)
    setAutoHotTried(false)
  }, [settings, categories])

  const selectNewestNewArrivals = async (opts?: { silent?: boolean }) => {
    setSelectingNewest(true)
    try {
      const ids = await listNewestProductIds(10)
      setForm((prev) => (prev ? { ...prev, newArrivalsProductIds: ids } : prev))
      if (!opts?.silent) {
        if (ids.length > 0) {
          toast(`Selected ${ids.length} newest / new-batch products`, 'success')
        } else {
          toast('No newest products found', 'error')
        }
      }
    } catch (e) {
      if (!opts?.silent) toastRpcError(toast, e, 'Could not load newest products')
    } finally {
      setSelectingNewest(false)
    }
  }

  // First open of New Arrivals with empty selection → pre-select newest batches.
  useEffect(() => {
    if (openSection !== 'new-arrivals' || !form || autoNewestTried) return
    if (form.newArrivalsProductIds.length > 0) {
      setAutoNewestTried(true)
      return
    }
    setAutoNewestTried(true)
    void selectNewestNewArrivals({ silent: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per empty open
  }, [openSection, form, autoNewestTried])

  const selectHotTrending = async (opts?: { silent?: boolean }) => {
    setSelectingHot(true)
    try {
      let ids = productIdsWithHotBadge(form?.productBadgeAssignments ?? {}).slice(0, 10)
      if (ids.length === 0) {
        ids = await listNewestProductIds(10)
      }
      setForm((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          trendingProductIds: ids,
          productBadgeAssignments: ensureHotBadgeOnProducts(
            prev.productBadgeAssignments,
            ids,
          ),
        }
      })
      if (!opts?.silent) {
        if (ids.length > 0) {
          toast(`Selected ${ids.length} HOT products for Trending`, 'success')
        } else {
          toast('No HOT products found', 'error')
        }
      }
    } catch (e) {
      if (!opts?.silent) toastRpcError(toast, e, 'Could not load HOT products')
    } finally {
      setSelectingHot(false)
    }
  }

  // First open of Trending with empty selection → pre-select HOT products.
  useEffect(() => {
    if (openSection !== 'trending' || !form || autoHotTried) return
    if (form.trendingProductIds.length > 0) {
      setAutoHotTried(true)
      return
    }
    setAutoHotTried(true)
    void selectHotTrending({ silent: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per empty open
  }, [openSection, form, autoHotTried])

  const saveMut = useMutation({
    mutationFn: (input: HomepageSettingsInput) => homepageService.save(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['website', 'homepage-settings'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'home-category-circles'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'public-homepage'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'best-sellers'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'new-arrivals'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'trending'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'featured'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'product-badges'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'custom-section'] })
      setSavedFlash(true)
      window.setTimeout(() => setSavedFlash(false), 1600)
      toast('Homepage sections saved', 'success')
    },
    onError: (e) => toastRpcError(toast, e, 'Save failed'),
  })

  const toggleCategory = (id: string) => {
    if (!form) return
    const exists = form.categoryIds.includes(id)
    setForm({
      ...form,
      categoryIds: exists
        ? form.categoryIds.filter((x) => x !== id)
        : [...form.categoryIds, id],
    })
  }

  const moveCategories = (index: number, direction: -1 | 1) => {
    if (!form) return
    const next = [...form.categoryIds]
    const target = index + direction
    if (target < 0 || target >= next.length) return
    ;[next[index], next[target]] = [next[target], next[index]]
    setForm({ ...form, categoryIds: next })
  }

  const categoriesSummary = form
    ? form.categoriesEnabled
      ? form.categoryIds.length > 0
        ? `${form.categoryIds.length} selected · circle strip`
        : 'Auto categories · circle strip'
      : 'Hidden on homepage'
    : undefined

  const bestSellingSummary = form
    ? form.bestSellingEnabled
      ? form.bestSellingProductIds.length > 0
        ? `${form.bestSellingProductIds.length} products selected`
        : 'Auto products'
      : 'Hidden on homepage'
    : undefined

  const newArrivalsSummary = form
    ? form.newArrivalsEnabled
      ? form.newArrivalsProductIds.length > 0
        ? `${form.newArrivalsProductIds.length} products selected`
        : 'Auto products'
      : 'Hidden on homepage'
    : undefined

  const trendingSummary = form
    ? form.trendingEnabled
      ? form.trendingProductIds.length > 0
        ? `${form.trendingProductIds.length} HOT products selected`
        : 'Auto HOT products'
      : 'Hidden on homepage'
    : undefined

  const featuredSummary = form
    ? form.featuredEnabled
      ? form.featuredProductIds.length > 0
        ? `${form.featuredProductIds.length}/4 products selected`
        : 'Auto products'
      : 'Hidden on homepage'
    : undefined

  const promoBannerSummary = form
    ? form.promoBannerEnabled
      ? form.promoBanners.filter((b) => b.desktopPath || b.mobilePath).length > 0
        ? `${form.promoBanners.filter((b) => b.desktopPath || b.mobilePath).length}/3 banners`
        : 'Enabled — add up to 3 banners'
      : 'Hidden on homepage'
    : undefined

  const customSectionsSummary = form
    ? form.customSections.length > 0
      ? `${form.customSections.filter((s) => s.enabled).length} active / ${form.customSections.length} total`
      : 'Add your own product sections'
    : undefined

  const shopByStyleSummary = form
    ? form.shopByStyleEnabled
      ? form.shopByStyles.filter((s) => s.name && s.imagePath && s.productIds.length > 0)
          .length > 0
        ? `${form.shopByStyles.filter((s) => s.name && s.imagePath && s.productIds.length > 0).length} styles live`
        : 'Enabled — add styles with image + products'
      : 'Hidden on homepage'
    : undefined

  const beautyGuideSummary = form
    ? form.beautyGuideEnabled
      ? form.beautyGuides.filter((g) => g.headline && g.imagePath).length > 0
        ? `${form.beautyGuides.filter((g) => g.headline && g.imagePath).length} guides live`
        : 'Enabled — add guides with image + headline'
      : 'Hidden on homepage'
    : undefined

  const customerTalkSummary = form
    ? form.customerTalk?.enabled
      ? [
          form.customerTalk.whatsapp && 'WhatsApp',
          form.customerTalk.phone && 'Phone',
          form.customerTalk.messenger && 'Messenger',
        ]
          .filter(Boolean)
          .join(' · ') || 'Enabled — add contact links'
      : 'Hidden on storefront'
    : undefined

  const flashSummary = form
    ? form.flashEnabled
      ? form.flashEndsAt && new Date(form.flashEndsAt).getTime() > Date.now()
        ? `Live until ${new Date(form.flashEndsAt).toLocaleString()}`
        : 'Flash চালু — future end time সেট করুন'
      : 'Flash চললে এখান থেকে অন করুন'
    : undefined

  const saveSection = () => {
    if (!form) return
    void saveMut.mutateAsync(form)
  }

  const saveFooter = (
    <SectionSaveButton
      saving={saveMut.isPending}
      savedFlash={savedFlash}
      disabled={!form}
      onSave={saveSection}
    />
  )

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="font-serif text-3xl text-[var(--sf-ink)]">Website Settings</h1>
        <p className="mt-1 text-sm text-[var(--sf-muted)]">
          Configure homepage sections below the hero — expand a section to edit and save.
        </p>
      </div>
      <WebsiteTabs />

      {isLoading || !form ? (
        <div className="flex items-center gap-2 rounded-2xl border border-[var(--sf-border)] bg-white p-10 text-sm text-[var(--sf-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading homepage sections…
        </div>
      ) : (
        <div className="space-y-3">
          <HomepageSectionAccordion
            sectionLabel="Under hero"
            title="Flash Sale"
            summary={flashSummary}
            open={openSection === 'flash'}
            onToggle={() => setOpenSection((prev) => (prev === 'flash' ? null : 'flash'))}
            footer={saveFooter}
          >
            <FlashSaleFields form={form} setForm={setForm} />
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Section 1"
            title="Categories"
            summary={categoriesSummary}
            open={openSection === 'categories'}
            onToggle={() =>
              setOpenSection((prev) => (prev === 'categories' ? null : 'categories'))
            }
            footer={saveFooter}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-[var(--sf-muted)]">
                Circular category row under the hero.
              </p>
              <ShowHideButton
                showing={form.categoriesEnabled}
                onToggle={() =>
                  setForm({ ...form, categoriesEnabled: !form.categoriesEnabled })
                }
                showLabel="Show on site"
                hideLabel="Hide on site"
              />
            </div>

            <div className="max-w-md">
              <Label>Section title</Label>
              <Input
                className="mt-1"
                value={form.categoriesTitle}
                onChange={(e) => setForm({ ...form, categoriesTitle: e.target.value })}
                placeholder="Categories"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Select categories</Label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="text-xs font-semibold text-[var(--sf-primary)] hover:underline"
                    onClick={() =>
                      setForm({ ...form, categoryIds: categories.map((c) => c.id) })
                    }
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="text-xs font-semibold text-[var(--sf-muted)] hover:underline"
                    onClick={() => setForm({ ...form, categoryIds: [] })}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <p className="mt-1 text-xs font-medium text-[var(--sf-primary)]">
                Select at least 10
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--sf-muted)]">
                Empty = auto. Order below controls circle order on the site.
              </p>

              {catsLoading ? (
                <p className="mt-4 text-sm text-[var(--sf-muted)]">Loading categories…</p>
              ) : categories.length === 0 ? (
                <p className="mt-4 text-sm text-[var(--sf-muted)]">No active categories found.</p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {categories.map((cat) => {
                    const checked = form.categoryIds.includes(cat.id)
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className={cn(
                          'flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition',
                          checked
                            ? 'border-[var(--sf-primary)] bg-[var(--sf-primary-soft)]/50'
                            : 'border-[var(--sf-border)] bg-white hover:border-[var(--sf-primary)]/40',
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
                        <span className="min-w-0 truncate font-medium text-[var(--sf-ink)]">
                          {cat.name}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {form.categoryIds.length > 0 ? (
              <div>
                <Label>Display order (circles)</Label>
                <div className="mt-2 space-y-2">
                  {form.categoryIds.map((id, index) => {
                    const cat = categoryById.get(id)
                    return (
                      <div
                        key={id}
                        className="flex items-center gap-2 rounded-xl border border-[var(--sf-border)] bg-[#FFF5F8]/60 px-3 py-2"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-[#FFC6D8]">
                          {cat?.image_url ? (
                            <img
                              src={cat.image_url}
                              alt=""
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-[10px] font-bold text-[#FF477E]">
                              {(cat?.name ?? '?').slice(0, 1)}
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-[var(--sf-ink)]">
                          {cat?.name ?? id}
                        </span>
                        <button
                          type="button"
                          aria-label="Move up"
                          disabled={index === 0}
                          className="rounded-lg border border-[var(--sf-border)] p-1.5 disabled:opacity-40"
                          onClick={() => moveCategories(index, -1)}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Move down"
                          disabled={index === form.categoryIds.length - 1}
                          className="rounded-lg border border-[var(--sf-border)] p-1.5 disabled:opacity-40"
                          onClick={() => moveCategories(index, 1)}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : null}
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Section 2"
            title="Best Selling"
            summary={bestSellingSummary}
            open={openSection === 'best-selling'}
            onToggle={() =>
              setOpenSection((prev) => (prev === 'best-selling' ? null : 'best-selling'))
            }
            footer={saveFooter}
          >
            <HomepageProductSectionFields
              form={form}
              setForm={setForm}
              enabled={form.bestSellingEnabled}
              onEnabledChange={(next) => setForm({ ...form, bestSellingEnabled: next })}
              title={form.bestSellingTitle}
              onTitleChange={(next) => setForm({ ...form, bestSellingTitle: next })}
              description={form.bestSellingDescription}
              onDescriptionChange={(next) =>
                setForm({ ...form, bestSellingDescription: next })
              }
              titlePlaceholder="Best Selling Products"
              descriptionPlaceholder="Customer Favorites, Trusted by Thousands."
              hint="Homepage Best Selling Products carousel under Categories."
              productIdsKey="bestSellingProductIds"
              productSearch={bestSellingSearch}
              onProductSearchChange={setBestSellingSearch}
              productOptions={productOptions}
              productsLoading={productsLoading}
              productById={productById}
            />
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Section 3"
            title="New Arrivals"
            summary={newArrivalsSummary}
            open={openSection === 'new-arrivals'}
            onToggle={() =>
              setOpenSection((prev) => (prev === 'new-arrivals' ? null : 'new-arrivals'))
            }
            footer={saveFooter}
          >
            <HomepageProductSectionFields
              form={form}
              setForm={setForm}
              enabled={form.newArrivalsEnabled}
              onEnabledChange={(next) => setForm({ ...form, newArrivalsEnabled: next })}
              title={form.newArrivalsTitle}
              onTitleChange={(next) => setForm({ ...form, newArrivalsTitle: next })}
              description={form.newArrivalsDescription}
              onDescriptionChange={(next) =>
                setForm({ ...form, newArrivalsDescription: next })
              }
              titlePlaceholder="New Arrivals"
              descriptionPlaceholder="Fresh drops you will love."
              hint="Homepage New Arrivals carousel under Best Selling — newest batches preferred."
              productIdsKey="newArrivalsProductIds"
              productSearch={newArrivalsSearch}
              onProductSearchChange={setNewArrivalsSearch}
              productOptions={productOptions}
              productsLoading={productsLoading}
              productById={productById}
              onSelectNewest={() => void selectNewestNewArrivals()}
              selectingNewest={selectingNewest}
            />
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Section 4"
            title="Trending Now"
            summary={trendingSummary}
            open={openSection === 'trending'}
            onToggle={() =>
              setOpenSection((prev) => (prev === 'trending' ? null : 'trending'))
            }
            footer={saveFooter}
          >
            <HomepageProductSectionFields
              form={form}
              setForm={setForm}
              enabled={form.trendingEnabled}
              onEnabledChange={(next) => setForm({ ...form, trendingEnabled: next })}
              title={form.trendingTitle}
              onTitleChange={(next) => setForm({ ...form, trendingTitle: next })}
              description={form.trendingDescription}
              onDescriptionChange={(next) =>
                setForm({ ...form, trendingDescription: next })
              }
              titlePlaceholder="Trending Now"
              descriptionPlaceholder="Most loved this week"
              hint="Homepage Trending Now carousel — HOT products preferred."
              productIdsKey="trendingProductIds"
              productSearch={trendingSearch}
              onProductSearchChange={setTrendingSearch}
              productOptions={productOptions}
              productsLoading={productsLoading}
              productById={productById}
              onSelectHot={() => void selectHotTrending()}
              selectingHot={selectingHot}
              autoAssignHotOnSelect
            />
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Section 5"
            title="Featured"
            summary={featuredSummary}
            open={openSection === 'featured'}
            onToggle={() =>
              setOpenSection((prev) => (prev === 'featured' ? null : 'featured'))
            }
            footer={saveFooter}
          >
            <HomepageProductSectionFields
              form={form}
              setForm={setForm}
              enabled={form.featuredEnabled}
              onEnabledChange={(next) => setForm({ ...form, featuredEnabled: next })}
              title={form.featuredTitle}
              onTitleChange={(next) => setForm({ ...form, featuredTitle: next })}
              description={form.featuredDescription}
              onDescriptionChange={(next) =>
                setForm({ ...form, featuredDescription: next })
              }
              titlePlaceholder="This week's edit"
              descriptionPlaceholder="Four handpicked pieces, refreshed every week."
              hint="This week's edit grid — pick 4 products. Each card shows that product's category (e.g. 02 — SKIN CARE)."
              productIdsKey="featuredProductIds"
              productSearch={featuredSearch}
              onProductSearchChange={setFeaturedSearch}
              productOptions={productOptions}
              productsLoading={productsLoading}
              productById={productById}
              maxProducts={4}
            />
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Section 6"
            title="Promo Banner"
            summary={promoBannerSummary}
            open={openSection === 'promo-banner'}
            onToggle={() =>
              setOpenSection((prev) => (prev === 'promo-banner' ? null : 'promo-banner'))
            }
            footer={saveFooter}
          >
            <PromoBannerFields form={form} setForm={setForm} />
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Custom"
            title="Custom Sections"
            summary={customSectionsSummary}
            open={openSection === 'custom-sections'}
            onToggle={() =>
              setOpenSection((prev) =>
                prev === 'custom-sections' ? null : 'custom-sections',
              )
            }
            footer={saveFooter}
          >
            <CustomSectionsFields
              form={form}
              setForm={setForm}
              categories={categories.map((c) => ({
                id: c.id,
                name: c.name,
                slug: c.slug,
              }))}
            />
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Lifestyle"
            title="Shop by Style"
            summary={shopByStyleSummary}
            open={openSection === 'shop-by-style'}
            onToggle={() =>
              setOpenSection((prev) =>
                prev === 'shop-by-style' ? null : 'shop-by-style',
              )
            }
            footer={saveFooter}
          >
            <ShopByStyleFields form={form} setForm={setForm} />
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Content"
            title="Beauty Guide"
            summary={beautyGuideSummary}
            open={openSection === 'beauty-guide'}
            onToggle={() =>
              setOpenSection((prev) =>
                prev === 'beauty-guide' ? null : 'beauty-guide',
              )
            }
            footer={saveFooter}
          >
            <BeautyGuideFields form={form} setForm={setForm} />
          </HomepageSectionAccordion>

          <HomepageSectionAccordion
            sectionLabel="Contact"
            title="Customer Talk"
            summary={customerTalkSummary}
            open={openSection === 'customer-talk'}
            onToggle={() =>
              setOpenSection((prev) =>
                prev === 'customer-talk' ? null : 'customer-talk',
              )
            }
            footer={saveFooter}
          >
            <CustomerTalkFields form={form} setForm={setForm} />
          </HomepageSectionAccordion>
        </div>
      )}
    </div>
  )
}
