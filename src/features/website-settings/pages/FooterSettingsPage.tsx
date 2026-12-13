import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Loader2, Plus, Save, Trash2 } from 'lucide-react'
import {
  createEmptyFooterColumn,
  createEmptyFooterLink,
  createEmptyFooterShowroom,
} from '../lib/default-footer-content'
import { footerService } from '../services/footer.service'
import { WebsiteTabs } from './WebsiteSettingsPage'
import type {
  FooterColumn,
  FooterLink,
  FooterSettingsInput,
  FooterShowroom,
} from '../types/footer.types'

const inputClass =
  'w-full rounded-xl border border-[var(--sf-border)] px-3 py-2.5 text-sm outline-none focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[var(--sf-primary-soft)]'

export function FooterSettingsPage() {
  const qc = useQueryClient()
  const { data: settings, isLoading } = useQuery({
    queryKey: ['website', 'footer-settings'],
    queryFn: () => footerService.get(),
  })

  const [form, setForm] = useState<FooterSettingsInput | null>(null)
  const [savedFlash, setSavedFlash] = useState(false)

  useEffect(() => {
    if (!settings) return
    setForm({
      aboutText: settings.aboutText,
      address: settings.address,
      phone: settings.phone,
      email: settings.email,
      facebookUrl: settings.facebookUrl,
      instagramUrl: settings.instagramUrl,
      whatsapp: settings.whatsapp,
      columns: settings.columns,
      showrooms: settings.showrooms ?? [],
    })
  }, [settings])

  const saveMut = useMutation({
    mutationFn: (input: FooterSettingsInput) => footerService.save(input),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['website', 'footer-settings'] })
      await qc.invalidateQueries({ queryKey: ['storefront', 'public-footer'] })
      setSavedFlash(true)
      window.setTimeout(() => setSavedFlash(false), 1600)
    },
  })

  const updateColumn = (id: string, patch: Partial<FooterColumn>) => {
    if (!form) return
    setForm({
      ...form,
      columns: form.columns.map((col) => (col.id === id ? { ...col, ...patch } : col)),
    })
  }

  const updateLink = (columnId: string, linkId: string, patch: Partial<FooterLink>) => {
    if (!form) return
    setForm({
      ...form,
      columns: form.columns.map((col) =>
        col.id !== columnId
          ? col
          : {
              ...col,
              links: col.links.map((l) => (l.id === linkId ? { ...l, ...patch } : l)),
            },
      ),
    })
  }

  const addColumn = () => {
    if (!form) return
    setForm({ ...form, columns: [...form.columns, createEmptyFooterColumn()] })
  }

  const removeColumn = (id: string) => {
    if (!form) return
    setForm({ ...form, columns: form.columns.filter((c) => c.id !== id) })
  }

  const addLink = (columnId: string) => {
    if (!form) return
    setForm({
      ...form,
      columns: form.columns.map((col) =>
        col.id === columnId
          ? { ...col, links: [...col.links, createEmptyFooterLink()] }
          : col,
      ),
    })
  }

  const removeLink = (columnId: string, linkId: string) => {
    if (!form) return
    setForm({
      ...form,
      columns: form.columns.map((col) =>
        col.id === columnId
          ? { ...col, links: col.links.filter((l) => l.id !== linkId) }
          : col,
      ),
    })
  }

  const updateShowroom = (id: string, patch: Partial<FooterShowroom>) => {
    if (!form) return
    setForm({
      ...form,
      showrooms: form.showrooms.map((room) =>
        room.id === id ? { ...room, ...patch } : room,
      ),
    })
  }

  const addShowroom = () => {
    if (!form) return
    setForm({ ...form, showrooms: [...form.showrooms, createEmptyFooterShowroom()] })
  }

  const removeShowroom = (id: string) => {
    if (!form) return
    setForm({ ...form, showrooms: form.showrooms.filter((r) => r.id !== id) })
  }

  const updateShowroomPhone = (id: string, index: number, value: string) => {
    if (!form) return
    setForm({
      ...form,
      showrooms: form.showrooms.map((room) => {
        if (room.id !== id) return room
        const phones = [...room.phones]
        phones[index] = value
        return { ...room, phones }
      }),
    })
  }

  const addShowroomPhone = (id: string) => {
    if (!form) return
    setForm({
      ...form,
      showrooms: form.showrooms.map((room) =>
        room.id === id ? { ...room, phones: [...room.phones, ''] } : room,
      ),
    })
  }

  const removeShowroomPhone = (id: string, index: number) => {
    if (!form) return
    setForm({
      ...form,
      showrooms: form.showrooms.map((room) => {
        if (room.id !== id) return room
        const phones = room.phones.filter((_, i) => i !== index)
        return { ...room, phones: phones.length > 0 ? phones : [''] }
      }),
    })
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="font-serif text-3xl text-[var(--sf-ink)]">Website Settings</h1>
        <p className="mt-1 text-sm text-[var(--sf-muted)]">
          Configure storefront footer — about text, contact details and link columns.
        </p>
      </div>
      <WebsiteTabs />

      {isLoading || !form ? (
        <div className="flex items-center gap-2 rounded-2xl border border-[var(--sf-border)] bg-white p-10 text-sm text-[var(--sf-muted)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading footer settings…
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-2xl border border-[var(--sf-border)] bg-white p-5 sm:p-6">
            <h2 className="font-serif text-xl text-[var(--sf-ink)]">Brand column</h2>
            <p className="mt-1 text-sm text-[var(--sf-muted)]">
              Left side of the footer. Brand name stays fixed; edit about text and contact info.
            </p>

            <div className="mt-5 grid gap-4">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">About text</span>
                <textarea
                  value={form.aboutText}
                  onChange={(e) => setForm({ ...form, aboutText: e.target.value })}
                  rows={3}
                  className={inputClass}
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm sm:col-span-2">
                  <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Address</span>
                  <input
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Phone</span>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="01700-000001"
                    className={inputClass}
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Email</span>
                  <input
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="hello@example.com"
                    className={inputClass}
                  />
                </label>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--sf-border)] bg-white p-5 sm:p-6">
            <h2 className="font-serif text-xl text-[var(--sf-ink)]">Social &amp; contact icons</h2>
            <p className="mt-1 text-sm text-[var(--sf-muted)]">
              Shown as pink circles on the storefront footer. Leave blank to hide an icon.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Facebook URL</span>
                <input
                  value={form.facebookUrl}
                  onChange={(e) => setForm({ ...form, facebookUrl: e.target.value })}
                  placeholder="https://facebook.com/…"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Instagram URL</span>
                <input
                  value={form.instagramUrl}
                  onChange={(e) => setForm({ ...form, instagramUrl: e.target.value })}
                  placeholder="https://instagram.com/…"
                  className={inputClass}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">WhatsApp</span>
                <input
                  value={form.whatsapp}
                  onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                  placeholder="01700000001 or https://wa.me/880…"
                  className={inputClass}
                />
              </label>
              <div className="rounded-xl border border-dashed border-[var(--sf-border)] bg-[#FFF8FA] px-4 py-3 text-xs text-[var(--sf-muted)] sm:col-span-2">
                Phone &amp; Email above also appear as pink circle icons (call / mail) when filled.
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--sf-border)] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl text-[var(--sf-ink)]">Showrooms</h2>
                <p className="mt-1 text-sm text-[var(--sf-muted)]">
                  Outlet cards on the footer — name, category, address, phones &amp; directions.
                </p>
              </div>
              <button
                type="button"
                onClick={addShowroom}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sf-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-ink)] hover:bg-[var(--sf-primary-soft)]"
              >
                <Plus className="h-3.5 w-3.5" /> Add showroom
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {form.showrooms.map((room, roomIndex) => (
                <div
                  key={room.id}
                  className="rounded-2xl border border-[var(--sf-border)] bg-[#FFF8FA]/50 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--sf-muted)]">
                      Showroom #{roomIndex + 1}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeShowroom(room.id)}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-[#E11D48] hover:bg-[#FFE4ED]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-[var(--sf-ink)]">Name</span>
                      <input
                        value={room.name}
                        onChange={(e) => updateShowroom(room.id, { name: e.target.value })}
                        placeholder="Showroom 02"
                        className={inputClass}
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-[var(--sf-ink)]">
                        Subtitle / category
                      </span>
                      <input
                        value={room.subtitle}
                        onChange={(e) => updateShowroom(room.id, { subtitle: e.target.value })}
                        placeholder="Fashion, Shoes & Bags"
                        className={inputClass}
                      />
                    </label>
                    <label className="block text-sm sm:col-span-2">
                      <span className="mb-1 block font-medium text-[var(--sf-ink)]">Address</span>
                      <textarea
                        value={room.address}
                        onChange={(e) => updateShowroom(room.id, { address: e.target.value })}
                        rows={2}
                        placeholder="Mall name, level, block, shop numbers…"
                        className={inputClass}
                      />
                    </label>
                    <label className="block text-sm sm:col-span-2">
                      <span className="mb-1 block font-medium text-[var(--sf-ink)]">
                        Get directions URL
                      </span>
                      <input
                        value={room.directionsUrl}
                        onChange={(e) =>
                          updateShowroom(room.id, { directionsUrl: e.target.value })
                        }
                        placeholder="https://maps.google.com/…"
                        className={inputClass}
                      />
                    </label>
                  </div>

                  <div className="mt-4">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--sf-muted)]">
                      Phone numbers
                    </p>
                    <div className="space-y-2">
                      {room.phones.map((phone, phoneIndex) => (
                        <div key={`${room.id}-phone-${phoneIndex}`} className="flex gap-2">
                          <input
                            value={phone}
                            onChange={(e) =>
                              updateShowroomPhone(room.id, phoneIndex, e.target.value)
                            }
                            placeholder="01XXXXXXXXX"
                            className={inputClass}
                          />
                          <button
                            type="button"
                            onClick={() => removeShowroomPhone(room.id, phoneIndex)}
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E11D48] hover:bg-[#FFE4ED]"
                            aria-label="Remove phone"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => addShowroomPhone(room.id)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--sf-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-ink)] hover:bg-white"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add phone
                    </button>
                  </div>
                </div>
              ))}

              {form.showrooms.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--sf-border)] px-4 py-6 text-center text-sm text-[var(--sf-muted)]">
                  No showrooms yet. Click &quot;Add showroom&quot; to create one.
                </p>
              ) : null}
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--sf-border)] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl text-[var(--sf-ink)]">Link columns</h2>
                <p className="mt-1 text-sm text-[var(--sf-muted)]">
                  Column title + links (label &amp; URL). Current footer links are prefilled.
                </p>
              </div>
              <button
                type="button"
                onClick={addColumn}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sf-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-ink)] hover:bg-[var(--sf-primary-soft)]"
              >
                <Plus className="h-3.5 w-3.5" /> Add column
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {form.columns.map((col, colIndex) => (
                <div
                  key={col.id}
                  className="rounded-2xl border border-[var(--sf-border)] bg-[#FFF8FA]/40 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--sf-muted)]">
                      Column #{colIndex + 1}
                    </p>
                    <button
                      type="button"
                      onClick={() => removeColumn(col.id)}
                      className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-semibold text-[#E11D48] hover:bg-[#FFE4ED]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove column
                    </button>
                  </div>

                  <label className="mt-3 block text-sm">
                    <span className="mb-1 block font-medium text-[var(--sf-ink)]">
                      Column title
                    </span>
                    <input
                      value={col.title}
                      onChange={(e) => updateColumn(col.id, { title: e.target.value })}
                      className={inputClass}
                    />
                  </label>

                  <div className="mt-4 space-y-3">
                    {col.links.map((link, linkIndex) => (
                      <div
                        key={link.id}
                        className="grid gap-3 rounded-xl border border-[var(--sf-border)] bg-white p-3 sm:grid-cols-[1fr_1fr_auto]"
                      >
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-medium text-[var(--sf-muted)]">
                            Link #{linkIndex + 1} label
                          </span>
                          <input
                            value={link.label}
                            onChange={(e) =>
                              updateLink(col.id, link.id, { label: e.target.value })
                            }
                            className={inputClass}
                          />
                        </label>
                        <label className="block text-sm">
                          <span className="mb-1 block text-xs font-medium text-[var(--sf-muted)]">
                            URL
                          </span>
                          <input
                            value={link.href}
                            onChange={(e) =>
                              updateLink(col.id, link.id, { href: e.target.value })
                            }
                            placeholder="/shop or https://… or tel:…"
                            className={inputClass}
                          />
                        </label>
                        <div className="flex items-end">
                          <button
                            type="button"
                            onClick={() => removeLink(col.id, link.id)}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#E11D48] hover:bg-[#FFE4ED]"
                            aria-label="Remove link"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => addLink(col.id)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--sf-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sf-ink)] hover:bg-white"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add link
                  </button>
                </div>
              ))}
            </div>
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
              {savedFlash ? 'Saved' : 'Save footer settings'}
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
