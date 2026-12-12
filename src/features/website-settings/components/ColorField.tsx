import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const HEX = /^#([0-9A-Fa-f]{6})$/

function normalizeHex(value: string, fallback: string): string {
  const v = value.trim()
  if (HEX.test(v)) return v.toUpperCase()
  if (/^[0-9A-Fa-f]{6}$/.test(v)) return `#${v.toUpperCase()}`
  return fallback
}

export function ColorField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string
  value: string
  onChange: (next: string) => void
  hint?: string
}) {
  const safe = normalizeHex(value || '', '#FFFFFF')

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={safe}
          onChange={(e) => onChange(normalizeHex(e.target.value, safe))}
          className="h-10 w-12 cursor-pointer rounded-lg border border-[var(--sf-border)] bg-white p-1"
          aria-label={label}
        />
        <Input
          className="font-mono uppercase"
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          onBlur={() => onChange(normalizeHex(value, safe))}
          placeholder="#FFFFFF"
        />
        <span
          className="h-10 w-10 shrink-0 rounded-lg border border-[var(--sf-border)]"
          style={{ backgroundColor: safe }}
          aria-hidden
        />
      </div>
      {hint ? <p className="text-[11px] text-[var(--sf-muted)]">{hint}</p> : null}
    </div>
  )
}
