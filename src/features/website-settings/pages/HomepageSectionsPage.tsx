import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Save } from 'lucide-react'
import { ShowHideButton } from '../components/ShowHideButton'
import { listCategories } from '@/features/products/repositories/catalog.repository'
import {
  listHomepageSelectableNewestIds,
  listHomepageSelectableProducts,
  listHomepageSelectedProductsByIds,
} from '../repositories/homepage-selectable-products'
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
  const { data: categoriesPage } = useQuery({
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

  const categories = useMemo(() => {
    const items = categoriesPage?.items ?? []
    return [...items].sort((a, b) => a.name.localeCompare(b.name))
  }, [categoriesPage])

  const activeProductSearch =
    openSection === 'new-arrivals'
      ? newArrivalsSearch
      : openSection === 'trending'
        ? trendingSearch
        : openSection === 'featured'
          ? featuredSearch
          : bestSellingSearch

  const requireHqStockForPicker = openSection !== 'best-selling'

  const { data: productsPage, isLoading: productsLoading } = useQuery({
    queryKey: [
      'website',
      'homepage-section-products',
      openSection,
      activeProductSearch,
      openSection === 'new-arrivals' ? 'new_arrivals' : 'name',
      requireHqStockForPicker ? 'hq-stock' : 'allow-oos',
    ],
    queryFn: () =>
      listHomepageSelectableProducts({
        pageSize: 80,
        search: activeProductSearch.trim() || undefined,
        sort: openSection === 'new-arrivals' ? 'new_arrivals' : 'name',
        // Best Selling manual picker: website-eligible even when HQ stock is 0.
        requireHqStock: requireHqStockForPicker,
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
    queryFn: () => listHomepageSelectedProductsByIds(selectedIdsForLookup),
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
  }, [settings, categories])

  const selectNewestNewArrivals = async () => {
    setSelectingNewest(true)
    try {
      const ids = await listHomepageSelectableNewestIds(10)
      setForm((prev) => (prev ? { ...prev, newArrivalsProductIds: ids } : prev))
      if (ids.length > 0) {
        toast(`Pinned ${ids.length} products as manual New Arrivals priority`, 'success')
      } else {
        toast('No HQ in-stock newest products found', 'error')
      }
    } catch (e) {
      toastRpcError(toast, e, 'Could not load newest products')
    } finally {
      setSelectingNewest(false)
    }
  }

  const selectHotTrending = async () => {
    setSelectingHot(true)
    try {
      const hotCandidates = productIdsWithHotBadge(form?.productBadgeAssignments ?? {})
      let ids: string[] = []
      if (hotCandidates.length > 0) {
        const hqRows = await listHomepageSelectedProductsByIds(hotCandidates)
        ids = hqRows
          .filter((p) => Number(p.totalStock ?? 0) > 0)
          .map((p) => p.id)
          .slice(0, 10)
      }
      if (ids.length === 0) {
        ids = await listHomepageSelectableNewestIds(10)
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
      if (ids.length > 0) {
        toast(`Pinned ${ids.length} products as manual Trending priority`, 'success')
      } else {
        toast('No HQ in-stock HOT products found', 'error')
      }
    } catch (e) {
      toastRpcError(toast, e, 'Could not load HOT products')
    } finally {
      setSelectingHot(false)
    }
  }

  const saveMut = useMutation({
    mutationFn: (input: HomepageSettingsInput) => homepageService.save(input),
    onSuccess: async () => {
      const { invalidateHomepageAutoRankCache } = await import(
        '@/features/storefront/storefront.service'
      )
      invalidateHomepageAutoRankCache()
      await qc.invalidateQueries({ queryKey: ['website', 'homepage-settings'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'shop-filter-categories'] })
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

  const categoriesSummary = form
    ? form.categoriesEnabled
      ? 'Auto · all public categories'
      : 'Hidden on homepage'
    : undefined

  const bestSellingSummary = form
    ? form.bestSellingEnabled
      ? form.bestSellingProductIds.length > 0
        ? `${form.bestSellingProductIds.length} manual + auto fill`
        : 'Auto · net sales 30d'
      : 'Hidden on homepage'
    : undefined

  const newArrivalsSummary = form
    ? form.newArrivalsEnabled
      ? form.newArrivalsProductIds.length > 0
        ? `${form.newArrivalsProductIds.length} manual + auto fill`
        : 'Auto · published 30d'
      : 'Hidden on homepage'
    : undefined

  const trendingSummary = form
    ? form.trendingEnabled
      ? form.trendingProductIds.length > 0
        ? `${form.trendingProductIds.length} manual + auto fill`
        : 'Auto · sales momentum 7d'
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
                Homepage category carousel — auto-filled from all public storefront
                categories (independent of Navbar selection).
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

            <div className="rounded-xl border border-dashed border-[var(--sf-border)] bg-[#FFF5F8]/50 px-4 py-3 text-sm text-[var(--sf-muted)]">
              Manual category selection was removed. The storefront shows every active
              public category automatically — including empty or out-of-stock categories.
              Navbar categories are still managed under Navbar Settings.
            </div>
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
              hint="Manual pins keep priority (stock ছাড়াও সাইটে দেখাবে — Currently Unavailable). Empty slots auto-fill from last-30-day net sales (HQ stock only)."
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
              hint="Manual pins keep priority. Empty slots auto-fill by first website publish date (30-day window). HQ stock required."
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
              hint="Manual pins keep priority (not claimed as data-driven). Empty slots auto-fill from 7-day sales momentum. HQ stock required."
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
