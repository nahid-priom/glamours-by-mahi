import type { ReactNode } from 'react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, Mail, MapPin, Phone, Store } from 'lucide-react'
import { STOREFRONT_BRAND } from '@/lib/constants'
import { brandConfig } from '@/config/brand'
import { PoweredByCodeBondhu } from '@/components/brand/PoweredByCodeBondhu'
import { getDefaultFooterSettingsInput } from '@/features/website-settings/lib/default-footer-content'
import type { FooterShowroom } from '@/features/website-settings/types/footer.types'
import { cn } from '@/lib/utils'

function isExternalHref(href: string) {
  return (
    href.startsWith('http://') ||
    href.startsWith('https://') ||
    href.startsWith('tel:') ||
    href.startsWith('mailto:')
  )
}

function toWhatsAppHref(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return ''
  const withCountry =
    digits.length === 11 && digits.startsWith('0') ? `88${digits}` : digits
  return `https://wa.me/${withCountry}`
}

function FooterSocialCircle({
  label,
  href,
  children,
}: {
  label: string
  href: string
  children: ReactNode
}) {
  if (!href) return null
  const external = isExternalHref(href)
  const className = cn(
    'inline-flex h-10 w-10 items-center justify-center rounded-full',
    'border border-[var(--sf-border)] bg-[var(--sf-primary-soft)] text-[var(--sf-primary)]',
    'shadow-[0_8px_18px_-12px_rgba(255,71,126,0.7)] transition hover:scale-105',
    'hover:bg-[var(--sf-primary)] hover:text-white focus-visible:outline-none',
    'focus-visible:ring-2 focus-visible:ring-[var(--sf-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sf-ink)]',
  )

  if (external) {
    return (
      <a
        href={href}
        target={href.startsWith('http') ? '_blank' : undefined}
        rel={href.startsWith('http') ? 'noreferrer' : undefined}
        aria-label={label}
        className={className}
      >
        {children}
      </a>
    )
  }

  return (
    <Link to={href} aria-label={label} className={className}>
      {children}
    </Link>
  )
}

function ShowroomCard({ room }: { room: FooterShowroom }) {
  const [open, setOpen] = useState(false)
  const phones = room.phones.map((p) => p.trim()).filter(Boolean)
  const directions = room.directionsUrl.trim()

  return (
    <article className="group rounded-xl border border-white/70 bg-white/95 p-3 shadow-[0_10px_24px_-18px_rgba(45,7,15,0.5)] backdrop-blur-sm transition hover:-translate-y-0.5 hover:shadow-[0_14px_28px_-16px_rgba(255,71,126,0.45)]">
      <div className="flex items-center gap-2.5">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--sf-primary-soft)] text-[var(--sf-primary)] ring-1 ring-[var(--sf-border)]">
          <Store className="h-3.5 w-3.5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[13px] font-bold leading-tight text-[var(--sf-ink)]">
            {room.name}
          </h3>
          {room.subtitle ? (
            <p className="mt-0.5 truncate text-[11px] leading-tight text-[var(--sf-muted)]">
              {room.subtitle}
            </p>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--sf-primary)]"
        aria-expanded={open}
      >
        <ChevronDown
          className={cn(
            'h-3 w-3 transition-transform duration-200',
            open ? 'rotate-180' : 'rotate-0',
          )}
          aria-hidden
        />
        Address &amp; contact
      </button>

      {open ? (
        <div className="mt-2 space-y-1.5 border-t border-[var(--sf-border)]/80 pt-2">
          {room.address ? (
            <p className="flex gap-1.5 text-[11px] leading-snug text-[var(--sf-muted)]">
              <MapPin className="mt-px h-3 w-3 shrink-0 text-[var(--sf-primary)]" aria-hidden />
              <span>{room.address}</span>
            </p>
          ) : null}

          {phones.length > 0 ? (
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-[var(--sf-primary)]">
              <Phone className="h-3 w-3 shrink-0" aria-hidden />
              {phones.map((phone, index) => (
                <span key={`${room.id}-${phone}`} className="inline-flex items-center gap-1.5">
                  {index > 0 ? <span className="text-[var(--sf-muted)]">·</span> : null}
                  <a
                    href={`tel:${phone.replace(/[^\d+]/g, '')}`}
                    className="underline decoration-[var(--sf-primary)]/35 underline-offset-2 transition hover:decoration-[var(--sf-primary)]"
                  >
                    {phone}
                  </a>
                </span>
              ))}
            </p>
          ) : null}

          {directions ? (
            <a
              href={directions}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[var(--sf-primary)] transition hover:text-[var(--sf-cta)]"
            >
              Get directions →
            </a>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

export function Footer() {
  const { data } = useQuery({
    queryKey: ['storefront', 'public-footer'],
    queryFn: async () => {
      const { footerService } = await import(
        '@/features/website-settings/services/footer.service'
      )
      return footerService.fetchPublic()
    },
    staleTime: 60 * 1000,
  })

  const footer = data ?? getDefaultFooterSettingsInput()
  const phoneHref = footer.phone.trim()
    ? `tel:${footer.phone.replace(/[^\d+]/g, '')}`
    : ''
  const emailHref = footer.email.trim() ? `mailto:${footer.email.trim()}` : ''
  const whatsappHref = toWhatsAppHref(footer.whatsapp)
  const hasSocial =
    Boolean(footer.facebookUrl?.trim()) ||
    Boolean(footer.instagramUrl?.trim()) ||
    Boolean(whatsappHref) ||
    Boolean(phoneHref) ||
    Boolean(emailHref)
  const showrooms = (footer.showrooms ?? []).filter((room) => room.name.trim())

  return (
    <footer className="bg-[var(--sf-ink)] text-white">
      <div className="sf-container grid max-w-[1440px] gap-10 py-14 sm:grid-cols-2 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <p className="font-serif text-2xl tracking-[0.08em]">
            <span className="brand-gradient-text">{brandConfig.displayLine1}</span>
            <span className="text-white"> {brandConfig.displayLine2}</span>
          </p>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/55">
            {footer.aboutText}
          </p>
          <p className="mt-4 text-xs text-white/40">
            {footer.address}
            {(footer.phone || footer.email) && (
              <>
                <br />
                {[footer.phone, footer.email].filter(Boolean).join(' · ')}
              </>
            )}
          </p>

          {hasSocial ? (
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <FooterSocialCircle label="Facebook" href={footer.facebookUrl.trim()}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
                  <path d="M14 9h3V6h-3c-1.7 0-3 1.3-3 3v2H8v3h3v7h3v-7h3l1-3h-4V9c0-.6.4-1 1-1Z" />
                </svg>
              </FooterSocialCircle>
              <FooterSocialCircle label="Instagram" href={footer.instagramUrl.trim()}>
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden
                >
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                </svg>
              </FooterSocialCircle>
              <FooterSocialCircle label="WhatsApp" href={whatsappHref}>
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
                  <path d="M20.5 3.5A11 11 0 0 0 3.2 17.6L2 22l4.5-1.2A11 11 0 1 0 20.5 3.5Zm-8.6 17a9.1 9.1 0 0 1-4.6-1.3l-.3-.2-2.7.7.7-2.6-.2-.3a9.1 9.1 0 1 1 7.1 3.7Zm5-6.8c-.3-.1-1.6-.8-1.9-.9-.3-.1-.4-.1-.6.1-.2.3-.7.9-.8 1-.2.2-.3.2-.6.1a7.4 7.4 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.1-.3c0-.1 0-.3-.1-.4-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.2 1.6 2.5 3.9 3.5 2.3 1 2.3.7 2.7.7.4 0 1.3-.5 1.5-1 .2-.5.2-.9.1-1 0-.1-.2-.2-.5-.3Z" />
                </svg>
              </FooterSocialCircle>
              <FooterSocialCircle label="Call" href={phoneHref}>
                <Phone className="h-4 w-4" aria-hidden />
              </FooterSocialCircle>
              <FooterSocialCircle label="Email" href={emailHref}>
                <Mail className="h-4 w-4" aria-hidden />
              </FooterSocialCircle>
            </div>
          ) : null}
        </div>

        {footer.columns.map((col) => (
          <div key={col.id}>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">
              {col.title}
            </p>
            <ul className="mt-4 space-y-2.5 text-sm text-white/70">
              {col.links.map((link) => (
                <li key={link.id}>
                  {isExternalHref(link.href) ? (
                    <a
                      href={link.href}
                      className="transition-colors hover:text-[var(--sf-cta)]"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <Link
                      to={link.href}
                      className="transition-colors hover:text-[var(--sf-cta)]"
                    >
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {showrooms.length > 0 ? (
        <div className="border-t border-white/10 bg-[var(--sf-primary)]/12">
          <div className="sf-container max-w-[1440px] py-7">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/50">
              Our showrooms
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {showrooms.map((room) => (
                <ShowroomCard key={room.id} room={room} />
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div className="border-t border-white/10">
        <div className="sf-container flex max-w-[1440px] flex-col items-center justify-between gap-2 py-5 text-center text-xs text-white/40 sm:flex-row sm:text-left">
          <p>
            © {new Date().getFullYear()} {STOREFRONT_BRAND}. All rights reserved.
          </p>
          <PoweredByCodeBondhu
            align="right"
            className="text-white/50"
            prefixClassName="text-white/50"
          />
        </div>
      </div>
    </footer>
  )
}
