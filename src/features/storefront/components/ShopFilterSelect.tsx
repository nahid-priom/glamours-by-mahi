import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export type ShopFilterOption = {
  value: string
  label: string
  hint?: string
}

type Props = {
  label: string
  value: string
  options: ShopFilterOption[]
  onChange: (value: string) => void
  searchable?: boolean
  searchPlaceholder?: string
  placeholder?: string
  className?: string
  /** Wider panel for long category lists */
  wide?: boolean
}

export function ShopFilterSelect({
  label,
  value,
  options,
  onChange,
  searchable = false,
  searchPlaceholder = 'Search…',
  placeholder = 'Select',
  className,
  wide = false,
}: Props) {
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const selected = options.find((o) => o.value === value)
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        o.value.toLowerCase().includes(q) ||
        (o.hint?.toLowerCase().includes(q) ?? false),
    )
  }, [options, query])

  useEffect(() => {
    if (!open) {
      setQuery('')
      return
    }
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    if (open && searchable) {
      window.requestAnimationFrame(() => searchRef.current?.focus())
    }
  }, [open, searchable])

  return (
    <div ref={rootRef} className={cn('relative shrink-0', className)}>
      <span className="mb-1 block text-[9px] font-semibold uppercase tracking-[0.2em] text-[var(--sf-muted)]">
        {label}
      </span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex min-w-[148px] max-w-[220px] items-center justify-between gap-2 rounded-xl border border-[var(--sf-border)] bg-white px-3 py-2 text-left text-xs font-medium text-[var(--sf-ink)] outline-none transition',
          'hover:border-[var(--sf-primary)]/40 focus-visible:border-[var(--sf-primary)] focus-visible:ring-2 focus-visible:ring-[var(--sf-primary-soft)]',
          open && 'border-[var(--sf-primary)] ring-2 ring-[var(--sf-primary-soft)]',
        )}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown
          className={cn('h-3.5 w-3.5 shrink-0 text-[var(--sf-muted)] transition', open && 'rotate-180')}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          className={cn(
            'absolute left-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border border-[var(--sf-border)] bg-white shadow-[0_18px_40px_-18px_rgba(45,7,15,0.45)]',
            wide ? 'w-[min(280px,calc(100vw-2rem))]' : 'min-w-full w-[200px]',
          )}
        >
          {searchable ? (
            <div className="border-b border-[var(--sf-border)] p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sf-primary)]" />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={`Search ${label}`}
                  className="w-full rounded-lg border border-[var(--sf-border)] bg-[#FFF9FB] py-2 pl-8 pr-2.5 text-xs outline-none focus:border-[var(--sf-primary)]"
                />
              </div>
            </div>
          ) : null}

          <ul
            id={listId}
            role="listbox"
            aria-label={label}
            className="max-h-64 overflow-y-auto overscroll-contain py-1"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-3 text-xs text-[var(--sf-muted)]">No matches</li>
            ) : (
              filtered.map((option) => {
                const active = option.value === value
                return (
                  <li key={option.value} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(option.value)
                        setOpen(false)
                      }}
                      className={cn(
                        'flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition',
                        active
                          ? 'bg-[var(--sf-primary-soft)] font-semibold text-[var(--sf-primary)]'
                          : 'text-[var(--sf-ink)] hover:bg-[#FFF5F8]',
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{option.label}</span>
                      {option.hint ? (
                        <span className="shrink-0 text-[10px] text-[var(--sf-muted)]">{option.hint}</span>
                      ) : null}
                      {active ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
