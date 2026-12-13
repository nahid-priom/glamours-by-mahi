import { useEffect, useState } from 'react'
import { ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'

export function BackToTopButton() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 420)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const goTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <button
      type="button"
      onClick={goTop}
      aria-label="Back to top"
      className={cn(
        'fixed z-[55] grid h-11 w-11 place-items-center rounded-full',
        'border border-[var(--sf-border)] bg-[var(--sf-primary-soft)] text-[var(--sf-primary)]',
        'shadow-[0_12px_28px_-14px_rgba(255,71,126,0.75)] transition-all duration-300',
        'hover:bg-[var(--sf-primary)] hover:text-white hover:scale-105',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sf-primary)]',
        'right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))]',
        'lg:right-6 lg:bottom-8',
        visible
          ? 'pointer-events-auto translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-3 opacity-0',
      )}
    >
      <ChevronUp className="h-5 w-5" aria-hidden />
    </button>
  )
}
