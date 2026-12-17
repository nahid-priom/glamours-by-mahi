import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { MapPin, Phone, RefreshCcw, ShieldCheck, Truck } from 'lucide-react'
import { brandConfig } from '@/config/brand'
import { navbarService } from '@/features/website-settings/services/navbar.service'

function SocialIcon({
  label,
  href,
  children,
}: {
  label: string
  href: string
  children: ReactNode
}) {
  if (!href) return null
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className="text-white/85 transition hover:text-[#D4AF37]"
    >
      {children}
    </a>
  )
}

export function UtilityBar() {
  const { data, isPending } = useQuery({
    queryKey: ['storefront', 'public-navbar'],
    queryFn: () => navbarService.fetchPublic(),
    staleTime: 5 * 60 * 1000,
  })

  // Defaults only hold the space while loading; they are never shown before the real data.
  const pendingClass = isPending ? 'invisible' : ''
  const location = data?.locationText || 'Dhaka, Bangladesh'
  const phone = data?.phone || brandConfig.phone
  const socialFallback = isPending ? '#' : ''
  const facebook = data?.facebookUrl || socialFallback
  const instagram = data?.instagramUrl || socialFallback
  const youtube = data?.youtubeUrl || socialFallback
  const tiktok = data?.tiktokUrl || socialFallback

  return (
    <div className="hidden border-b border-white/10 bg-[#4A0E1A] text-white sm:block">
      <div className="sf-container flex h-9 max-w-[1440px] items-center justify-between gap-3 text-[11px] font-medium">
        <div className="flex min-w-0 items-center gap-4 text-white/90">
          <span className={`hidden items-center gap-1.5 xl:inline-flex ${pendingClass}`}>
            <MapPin className="h-3 w-3 text-[#D4AF37]" aria-hidden />
            {location}
          </span>
          {phone ? (
            <a
              href={`tel:${phone.replace(/\s+/g, '')}`}
              className={`inline-flex items-center gap-1.5 transition hover:text-white ${pendingClass}`}
            >
              <Phone className="h-3 w-3 text-[#D4AF37]" aria-hidden />
              {phone}
            </a>
          ) : null}
        </div>

        <div className="hidden flex-1 items-center justify-center gap-5 text-white/90 md:flex">
          <span className="inline-flex items-center gap-1.5">
            <Truck className="h-3 w-3 text-[#D4AF37]" aria-hidden />
            Free Shipping Nationwide
          </span>
          <span className="h-3 w-px bg-white/25" aria-hidden />
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3 w-3 text-[#D4AF37]" aria-hidden />
            100% Authentic Products
          </span>
          <span className="h-3 w-px bg-white/25" aria-hidden />
          <span className="inline-flex items-center gap-1.5">
            <RefreshCcw className="h-3 w-3 text-[#D4AF37]" aria-hidden />
            Easy Return (7 Days)
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden text-white/70 lg:inline">Follow Us:</span>
          <div className={`flex items-center gap-2.5 ${pendingClass}`}>
          <SocialIcon label="Facebook" href={facebook}>
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
              <path d="M14 9h3V6h-3c-1.7 0-3 1.3-3 3v2H8v3h3v7h3v-7h3l1-3h-4V9c0-.6.4-1 1-1Z" />
            </svg>
          </SocialIcon>
          <SocialIcon label="Instagram" href={instagram}>
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <rect x="3" y="3" width="18" height="18" rx="5" />
              <circle cx="12" cy="12" r="4" />
              <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
            </svg>
          </SocialIcon>
          <SocialIcon label="YouTube" href={youtube}>
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
              <path d="M22 12.2s0-3.2-.4-4.7c-.2-.8-.8-1.4-1.6-1.6C18.6 5.5 12 5.5 12 5.5s-6.6 0-8 .4c-.8.2-1.4.8-1.6 1.6C2 9 2 12.2 2 12.2s0 3.2.4 4.7c.2.8.8 1.4 1.6 1.6 1.4.4 8 .4 8 .4s6.6 0 8-.4c.8-.2 1.4-.8 1.6-1.6.4-1.5.4-4.7.4-4.7ZM10 15.2v-6l5.2 3-5.2 3Z" />
            </svg>
          </SocialIcon>
          <SocialIcon label="TikTok" href={tiktok}>
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
              <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.2a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.76 1.52V6.8a4.85 4.85 0 0 1-1-.11Z" />
            </svg>
          </SocialIcon>
          </div>
        </div>
      </div>
    </div>
  )
}
