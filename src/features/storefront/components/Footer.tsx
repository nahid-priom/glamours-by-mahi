import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { STOREFRONT_BRAND } from '@/lib/constants'
import { brandConfig } from '@/config/brand'
import { PoweredByCodeBondhu } from '@/components/brand/PoweredByCodeBondhu'
import { getDefaultFooterSettingsInput } from '@/features/website-settings/lib/default-footer-content'

function isExternalHref(href: string) {
  return (
    href.startsWith('http://') ||
    href.startsWith('https://') ||
    href.startsWith('tel:') ||
    href.startsWith('mailto:')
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
            <br />
            {footer.phone} · {footer.email}
          </p>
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

      <div className="border-t border-white/10">
        <div className="sf-container flex max-w-[1440px] flex-col items-center justify-between gap-2 py-5 text-center text-xs text-white/40 sm:flex-row sm:text-left">
          <p>
            © {new Date().getFullYear()} {STOREFRONT_BRAND}. All rights reserved.
          </p>
          <PoweredByCodeBondhu align="right" className="text-white/50" prefixClassName="text-white/50" />
        </div>
      </div>
    </footer>
  )
}
