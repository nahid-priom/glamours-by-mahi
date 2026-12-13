import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ShowHideButton } from './ShowHideButton'
import type { HomepageSettingsInput } from '../types/homepage.types'

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromDatetimeLocalValue(local: string): string | null {
  if (!local.trim()) return null
  const d = new Date(local)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

export function FlashSaleFields({
  form,
  setForm,
}: {
  form: HomepageSettingsInput
  setForm: (next: HomepageSettingsInput) => void
}) {
  const endsLocal = toDatetimeLocalValue(form.flashEndsAt)
  const endsMs = form.flashEndsAt ? new Date(form.flashEndsAt).getTime() : NaN
  const isLive =
    form.flashEnabled && Number.isFinite(endsMs) && endsMs > Date.now()

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[var(--sf-border)] bg-[var(--sf-primary-soft)]/35 px-4 py-3 text-sm text-[var(--sf-ink)]">
        <p className="font-medium">Flash চললে এখান থেকে অন করুন</p>
        <p className="mt-1 text-[var(--sf-muted)]">
          যখন Flash Sale চালাবেন, এই সেকশন থেকে enable করুন + end time সেট করুন — তখনই
          homepage-এর hero-এর নিচে countdown ব্যানার দেখাবে। সময় শেষ হলে অটো হাইড হবে।
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-[var(--sf-ink)]">
          Flash Sale (hero-এর নিচে দেখাবে)
        </p>
        <ShowHideButton
          showing={form.flashEnabled}
          onToggle={() => setForm({ ...form, flashEnabled: !form.flashEnabled })}
          showLabel="Show on site"
          hideLabel="Hide on site"
        />
      </div>

      <div
        className={`rounded-xl border px-3 py-2 text-xs font-medium ${
          isLive
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : 'border-[var(--sf-border)] bg-white text-[var(--sf-muted)]'
        }`}
      >
        {isLive
          ? 'এখন লাইভ — স্টোরফ্রন্টে দেখা যাচ্ছে'
          : form.flashEnabled
            ? 'এখনো দেখা যাচ্ছে না — future end time সেট করুন'
            : 'বন্ধ আছে — Flash চালাতে চাইলে উপরের টগল অন করুন'}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="flash-title">Title</Label>
          <Input
            id="flash-title"
            value={form.flashTitle ?? 'Mahi Flash'}
            onChange={(e) => setForm({ ...form, flashTitle: e.target.value })}
            placeholder="Mahi Flash"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="flash-subtitle">Subtitle</Label>
          <Input
            id="flash-subtitle"
            value={form.flashSubtitle ?? 'Ends in'}
            onChange={(e) => setForm({ ...form, flashSubtitle: e.target.value })}
            placeholder="Ends in"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="flash-ends">Ends at</Label>
          <Input
            id="flash-ends"
            type="datetime-local"
            value={endsLocal}
            onChange={(e) =>
              setForm({ ...form, flashEndsAt: fromDatetimeLocalValue(e.target.value) })
            }
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="flash-link">Link URL</Label>
          <Input
            id="flash-link"
            value={form.flashLinkUrl ?? '/shop'}
            onChange={(e) => setForm({ ...form, flashLinkUrl: e.target.value })}
            placeholder="/shop"
          />
        </div>
      </div>
    </div>
  )
}
