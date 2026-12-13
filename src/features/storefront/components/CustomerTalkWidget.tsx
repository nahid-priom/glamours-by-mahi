import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { MessageCircle, Phone } from 'lucide-react'
import { mahiCategoryIcons } from '../lib/mahi-assets'
import { createDefaultCustomerTalk } from '@/features/website-settings/types/homepage.types'
import { cn } from '@/lib/utils'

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

function toPhoneHref(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('tel:')) return trimmed
  return `tel:${trimmed.replace(/[^\d+]/g, '')}`
}

function toMessengerHref(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  // bare page username → m.me
  return `https://m.me/${trimmed.replace(/^@/, '')}`
}

export function CustomerTalkWidget() {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const { data: homepage } = useQuery({
    queryKey: ['storefront', 'public-homepage'],
    queryFn: async () => {
      const { homepageService } = await import(
        '@/features/website-settings/services/homepage.service'
      )
      return homepageService.fetchPublic()
    },
    staleTime: 60 * 1000,
  })

  const talk = homepage?.customerTalk ?? createDefaultCustomerTalk()
  const whatsappHref = toWhatsAppHref(talk.whatsapp)
  const phoneHref = toPhoneHref(talk.phone)
  const messengerHref = toMessengerHref(talk.messenger)
  const actions = [
    whatsappHref
      ? {
          key: 'whatsapp',
          label: 'WhatsApp',
          href: whatsappHref,
          className: 'bg-[#25D366] text-white',
          icon: (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
              <path d="M20.5 3.5A11 11 0 0 0 3.2 17.6L2 22l4.5-1.2A11 11 0 1 0 20.5 3.5Zm-8.6 17a9.1 9.1 0 0 1-4.6-1.3l-.3-.2-2.7.7.7-2.6-.2-.3a9.1 9.1 0 1 1 7.1 3.7Zm5-6.8c-.3-.1-1.6-.8-1.9-.9-.3-.1-.4-.1-.6.1-.2.3-.7.9-.8 1-.2.2-.3.2-.6.1a7.4 7.4 0 0 1-2.2-1.4 8.2 8.2 0 0 1-1.5-1.9c-.2-.3 0-.4.1-.6l.4-.5.1-.3c0-.1 0-.3-.1-.4-.1-.1-.6-1.4-.8-1.9-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.2 1.6 2.5 3.9 3.5 2.3 1 2.3.7 2.7.7.4 0 1.3-.5 1.5-1 .2-.5.2-.9.1-1 0-.1-.2-.2-.5-.3Z" />
            </svg>
          ),
        }
      : null,
    phoneHref
      ? {
          key: 'phone',
          label: 'Phone',
          href: phoneHref,
          className: 'bg-[var(--sf-primary)] text-white',
          icon: <Phone className="h-4 w-4" aria-hidden />,
        }
      : null,
    messengerHref
      ? {
          key: 'messenger',
          label: 'Messenger',
          href: messengerHref,
          className: 'bg-[#0084FF] text-white',
          icon: <MessageCircle className="h-4 w-4" aria-hidden />,
        }
      : null,
  ].filter(Boolean) as Array<{
    key: string
    label: string
    href: string
    className: string
    icon: ReactNode
  }>

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    return () => document.removeEventListener('mousedown', onPointer)
  }, [open])

  if (!talk.enabled || actions.length === 0) return null

  return (
    <div
      ref={rootRef}
      className={cn(
        'fixed z-[56] flex flex-col items-end gap-2',
        'right-3 bottom-[calc(9.75rem+env(safe-area-inset-bottom,0px))]',
        'lg:right-5 lg:bottom-28',
      )}
    >
      <div
        className={cn(
          'flex flex-col items-end gap-2 transition-all duration-300',
          open
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-2 opacity-0',
        )}
        aria-hidden={!open}
      >
        {actions.map((action, index) => (
          <a
            key={action.key}
            href={action.href}
            target={action.href.startsWith('http') ? '_blank' : undefined}
            rel={action.href.startsWith('http') ? 'noreferrer' : undefined}
            aria-label={action.label}
            style={{ transitionDelay: open ? `${index * 40}ms` : '0ms' }}
            className={cn(
              'inline-flex h-10 items-center gap-2 rounded-full px-3 text-xs font-semibold shadow-lg transition',
              'hover:scale-105',
              action.className,
            )}
          >
            {action.icon}
            <span>{action.label}</span>
          </a>
        ))}
      </div>

      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? 'Close customer talk' : 'Open customer talk'}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'grid h-12 w-12 place-items-center rounded-full',
          'border border-[var(--sf-border)] bg-white shadow-[0_12px_28px_-14px_rgba(255,71,126,0.7)]',
          'transition-transform duration-300 ease-out hover:scale-105',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sf-primary)]',
          open && 'rotate-45',
        )}
      >
        <img
          src={mahiCategoryIcons.customerTalk}
          alt=""
          className="h-7 w-7 object-contain"
          aria-hidden
        />
      </button>
    </div>
  )
}
