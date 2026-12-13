import { AppDateField } from '@/components/date-picker'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ShowHideButton } from './ShowHideButton'
import type { HomepageSettingsInput } from '../types/homepage.types'

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function splitEndsAt(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: '', time: '23:59' }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { date: '', time: '23:59' }
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  }
}

function joinEndsAt(date: string, time: string): string | null {
  const ymd = date.trim()
  if (!ymd) return null
  const hm = (time.trim() || '23:59').slice(0, 5)
  const d = new Date(`${ymd}T${hm}:00`)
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
  const { date: endsDate, time: endsTime } = splitEndsAt(form.flashEndsAt)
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
        <div className="space-y-1.5 sm:col-span-2">
          <Label>Ends at</Label>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <AppDateField
              id="flash-ends-date"
              value={endsDate}
              onChange={(ymd) =>
                setForm({ ...form, flashEndsAt: joinEndsAt(ymd, endsTime) })
              }
              clearable
              className="min-w-[11rem] flex-1"
            />
            <Input
              id="flash-ends-time"
              type="time"
              className="w-[8.5rem]"
              value={endsTime}
              onChange={(e) =>
                setForm({
                  ...form,
                  flashEndsAt: joinEndsAt(endsDate, e.target.value),
                })
              }
              aria-label="Flash sale end time"
            />
          </div>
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
