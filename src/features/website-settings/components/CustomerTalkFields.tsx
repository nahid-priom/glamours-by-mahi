import { mahiCategoryIcons } from '@/features/storefront/lib/mahi-assets'
import { ShowHideButton } from './ShowHideButton'
import {
  createDefaultCustomerTalk,
  type HomepageSettingsInput,
} from '../types/homepage.types'

const inputClass =
  'w-full rounded-xl border border-[var(--sf-border)] px-3 py-2.5 text-sm outline-none focus:border-[var(--sf-primary)] focus:ring-2 focus:ring-[var(--sf-primary-soft)]'

export function CustomerTalkFields({
  form,
  setForm,
}: {
  form: HomepageSettingsInput
  setForm: (next: HomepageSettingsInput) => void
}) {
  const talk = form.customerTalk ?? createDefaultCustomerTalk()

  const patch = (next: Partial<typeof talk>) => {
    const merged = { ...talk, ...next }
    // Typing a contact should surface the widget unless user just hit Hide.
    if (
      next.enabled === undefined &&
      (next.whatsapp !== undefined ||
        next.phone !== undefined ||
        next.messenger !== undefined) &&
      (merged.whatsapp.trim() || merged.phone.trim() || merged.messenger.trim())
    ) {
      merged.enabled = true
    }
    setForm({
      ...form,
      customerTalk: merged,
    })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src={mahiCategoryIcons.customerTalk}
            alt=""
            className="h-10 w-10 rounded-full object-contain"
            aria-hidden
          />
          <div>
            <p className="text-sm font-semibold text-[var(--sf-ink)]">Customer Talk</p>
            <p className="text-xs text-[var(--sf-muted)]">
              Floating button on the right — expands WhatsApp, Phone &amp; Messenger.
            </p>
          </div>
        </div>
        <ShowHideButton
          showing={talk.enabled}
          onToggle={() => patch({ enabled: !talk.enabled })}
          showLabel="Show"
          hideLabel="Hide"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm sm:col-span-2">
          <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">WhatsApp</span>
          <input
            value={talk.whatsapp}
            onChange={(e) => patch({ whatsapp: e.target.value })}
            placeholder="01700000001 or https://wa.me/880…"
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Phone</span>
          <input
            value={talk.phone}
            onChange={(e) => patch({ phone: e.target.value })}
            placeholder="01700-000001"
            className={inputClass}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-[var(--sf-ink)]">Messenger</span>
          <input
            value={talk.messenger}
            onChange={(e) => patch({ messenger: e.target.value })}
            placeholder="https://m.me/yourpage"
            className={inputClass}
          />
        </label>
      </div>
    </div>
  )
}
