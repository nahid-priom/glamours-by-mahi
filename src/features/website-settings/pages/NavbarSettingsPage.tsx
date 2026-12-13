import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import { listCategories } from '@/features/products/repositories/catalog.repository'
import { cn } from '@/lib/utils'
import { navbarService } from '../services/navbar.service'
import { NavbarLinkIconUploader } from '../components/NavbarLinkIconUploader'
import { WebsiteTabs } from './WebsiteSettingsPage'
import type { NavbarNavLink, NavbarSettingsInput } from '../types/navbar.types'
import { mahiCategoryIcons } from '@/features/storefront/lib/mahi-assets'

const inputClass =
  'w-full rounded-xl border border-[var(--sf-border)] px-3 py-2.5 text-sm outline-none focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[var(--sf-primary-soft)]'

export function NavbarSettingsPage() {
  const qc = useQueryClient()
  const { data: settings, isLoading } = useQuery({
    queryKey: ['website', 'navbar-settings'],
    queryFn: () => navbarService.get(),
  })
  const { data: categoriesPage, isLoading: catsLoading } = useQuery({
    queryKey: ['website', 'navbar-categories'],
    queryFn: () => listCategories({ pageSize: 200, activeOnly: true }),
  })

  const [form, setForm] = useState<NavbarSettingsInput | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)

  const categories = useMemo(() => {
    const items = categoriesPage?.items ?? []
    return [...items].sort((a, b) => a.name.localeCompare(b.name))
  }, [categoriesPage])

  useEffect(() => {
    if (!settings || !categoriesPage) return
    const fromSettings = settings.menuCategoryIds
    const fromFlags =
      fromSettings.length > 0
        ? fromSettings
        : (categoriesPage.items ?? [])
            .filter((c) => (c as { show_in_menu?: boolean | null }).show_in_menu !== false)
            .map((c) => c.id)

    // Only strip bare fixed routes (Home `/`, Shop `/shop`).
    // Keep `/shop?…` custom links — those are valid nav items.
    const navLinks = (settings.navLinks ?? []).filter((l) => {
      const href = l.href.trim()
      const path = (href.split('?')[0] ?? href).replace(/\/$/, '') || '/'
      const hasQuery = href.includes('?')
      if (path === '/') return false
      if (path === '/shop' && !hasQuery) return false
      return true
    })

    setForm({
      locationText: settings.locationText,
      phone: settings.phone,
      facebookUrl: settings.facebookUrl,
      instagramUrl: settings.instagramUrl,
      youtubeUrl: settings.youtubeUrl,
      tiktokUrl: settings.tiktokUrl,
      menuCategoryIds: fromFlags,
      navLinks,
    })
  }, [settings, categoriesPage])

  const saveMut = useMutation({
    mutationFn: (input: NavbarSettingsInput) => navbarService.save(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['website', 'navbar-settings'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'menu-categories'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'public-navbar'] })
      setSavedFlash(true)
      window.setTimeout(() => setSavedFlash(false), 1600)
    },
  })

  const toggleCategory = (id: string) => {
    if (!form) return
    const set = new Set(form.menuCategoryIds)
    if (set.has(id)) set.delete(id)
    else set.add(id)
    setForm({ ...form, menuCategoryIds: [...set] })
  }

  const updateLink = (id: string, patch: Partial<NavbarNavLink>) => {
    if (!form) return
    setForm({
      ...form,
      navLinks: form.navLinks.map((link) => (link.id === id ? { ...link, ...patch } : link)),
    })
  }

  const addLink = () => {
    if (!form) return
    const id = `link-${Date.now()}`
    setForm({
      ...form,
      navLinks: [
        ...form.navLinks,
        {
          id,
          label: 'New link',
          // Not bare `/shop` — that path is reserved for the fixed Shop link.
          href: '/shop?collection=new-arrivals',
          iconUrl: mahiCategoryIcons.specialOffer,
          iconPath: null,
        },
      ],
    })
  }

  const removeLink = (id: string) => {
    if (!form) return
    setForm({ ...form, navLinks: form.navLinks.filter((l) => l.id !== id) })
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="font-serif text-3xl text-[var(--sf-ink)]">Website Settings</h1>
        <p className="mt-1 text-sm text-[var(--sf-muted)]">
          Configure storefront navbar — utility bar, nav links and All Categories menu.
        </p>
      </div>
      <WebsiteTabs />

      {isLoading || !form ? (
        <div className="flex items-center gap-2 rounded-2xl border border-[var(--sf-border)] bg-white p-10 text-sm text-[var(--sf-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading navbar settings…
        </div>
      ) : (
        <div className="space-y-6">
          {/* Section 1 — Utility bar */}
          <section className="rounded-2xl border border-[var(--sf-border)] bg-white p-5 sm:p-6">
            <h2 className="font-serif text-xl text-[var(--sf-ink)]">1st section — Utility bar</h2>
            <p className="mt-1 text-sm text-[var(--sf-muted)]">
              Location, phone and social links shown on the top burgundy bar.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Location</span>
                <input
                  value={form.locationText}
                  onChange={(e) => setForm({ ...form, locationText: e.target.value })}
                  placeholder="Dhaka, Bangladesh"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Phone number</span>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="01700-000001"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Facebook URL</span>
                <input
                  value={form.facebookUrl}
                  onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Instagram URL</span>
                <input
                  value={form.instagramUrl}
                  onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">YouTube URL</span>
                <input
                  value={form.youtubeUrl}
                  onChange={(e) => setForm({ ...form, youtubeUrl: e.target.value })}
                  className={inputClass}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">TikTok URL</span>
                <input
                  value={form.tiktokUrl}
                  onChange={(e) => setForm({ ...form, tiktokUrl: e.target.value })}
                  className={inputClass}
                />
              </label>
            </div>
          </section>

          {/* Section 3 — Nav links */}
          <section className="rounded-2xl border border-[var(--sf-border)] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl text-[var(--sf-ink)]">3rd section — Nav links</h2>
                <p className="mt-1 text-sm text-[var(--sf-muted)]">
                  Home and Shop are fixed. Customize the links after them (name, image, URL).
                </p>
              </div>
              <button
                type="button"
                onClick={addLink}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sf-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-ink)] hover:bg-[var(--sf-primary-soft)]"
              >
                <Plus className="h-3.5 w-3.5" /> Add link
              </button>
            </div>

            {/* Fixed Home + Shop */}
            <div className="mt-4 space-y-2 rounded-xl border border-dashed border-[var(--sf-border)] bg-[#FFF8FA] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sf-muted)]">
                Fixed
              </p>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-bold text-[var(--sf-ink)]">Home</span>
                <span className="text-[var(--sf-muted)]">→ always goes to</span>
                <code className="rounded bg-white px-2 py-0.5 text-xs">/</code>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-bold text-[var(--sf-ink)]">Shop</span>
                <span className="text-[var(--sf-muted)]">→ always goes to</span>
                <code className="rounded bg-white px-2 py-0.5 text-xs">/shop</code>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {form.navLinks.map((link, index) => (
                <div
                  key={link.id}
                  className="rounded-xl border border-[var(--sf-border)] bg-white p-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--sf-muted)]">
                      Custom link #{index + 1}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeLink(link.id)}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-[#E11D48] hover:bg-[#FFE4ED]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
                    <NavbarLinkIconUploader
                      linkId={link.id}
                      currentUrl={link.iconUrl || null}
                      onUploaded={(next) => {
                        if (!next) {
                          updateLink(link.id, { iconUrl: '', iconPath: null })
                          return
                        }
                        updateLink(link.id, { iconUrl: next.url, iconPath: next.path })
                      }}
                    />

                    <div className="grid gap-3 sm:grid-cols-2 self-start">
                      <label className="block text-sm sm:col-span-1">
                        <span className="mb-1 block font-medium text-[var(--sf-ink)]">Name</span>
                        <input
                          value={link.label}
                          onChange={(e) => updateLink(link.id, { label: e.target.value })}
                          className={inputClass}
                        />
                      </label>
                      <label className="block text-sm sm:col-span-1">
                        <span className="mb-1 block font-medium text-[var(--sf-ink)]">Link URL</span>
                        <input
                          value={link.href}
                          onChange={(e) => updateLink(link.id, { href: e.target.value })}
                          placeholder="/shop or https://…"
                          className={inputClass}
                        />
                      </label>
                      <p className="text-xs text-[var(--sf-muted)] sm:col-span-2">
                        Image upload uses the same rules as products (JPEG / PNG / WebP, max 2MB).
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* All Categories selection */}
          <section className="rounded-2xl border border-[var(--sf-border)] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl text-[var(--sf-ink)]">
                  All Categories menu
                </h2>
                <p className="mt-1 text-sm text-[var(--sf-muted)]">
                  Select which DB categories appear when customers open All Categories.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm({ ...form, menuCategoryIds: categories.map((c) => c.id) })
                  }
                  className="rounded-full border border-[var(--sf-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-ink)] hover:bg-[var(--sf-primary-soft)]"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, menuCategoryIds: [] })}
                  className="rounded-full border border-[var(--sf-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-ink)] hover:bg-[var(--sf-primary-soft)]"
                >
                  Clear
                </button>
              </div>
            </div>

            {catsLoading ? (
              <p className="mt-4 text-sm text-[var(--sf-muted)]">Loading categories…</p>
            ) : categories.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--sf-muted)]">No active categories found in DB.</p>
            ) : (
              <div className="mt-4 grid max-h-[420px] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((cat) => {
                  const checked = form.menuCategoryIds.includes(cat.id)
                  return (
                    <label
                      key={cat.id}
                      className={cn(
                        'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition',
                        checked
                          ? 'border-[var(--sf-primary)] bg-[var(--sf-primary-soft)]'
                          : 'border-[var(--sf-border)] bg-white hover:border-[var(--sf-primary)]/40',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCategory(cat.id)}
                        className="h-4 w-4 accent-[var(--sf-primary)]"
                      />
                      <span className="min-w-0 truncate font-medium text-[var(--sf-ink)]">
                        {cat.name}
                      </span>
                    </label>
                  )
                })}
              </div>
            )}
          </section>

          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={saveMut.isPending}
              onClick={() => form && saveMut.mutate(form)}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--sf-primary)] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-60"
            >
              {saveMut.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : savedFlash ? (
                <Check className="h-4 w-4" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {savedFlash ? 'Saved' : 'Save navbar settings'}
            </button>
            {saveMut.isError ? (
              <p className="text-sm text-[#E11D48]">
                {(saveMut.error as Error)?.message || 'Save failed.'}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}
