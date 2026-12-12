import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Zap } from 'lucide-react'

function pad2(n: number) {
  return String(Math.max(0, n)).padStart(2, '0')
}

function splitRemaining(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return { hours, minutes, seconds, total }
}

function GoldStar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="currentColor">
      <path d="M12 2.2l2.35 6.1 6.55.4-5.05 4.1 1.55 6.35L12 15.9l-5.4 3.25 1.55-6.35-5.05-4.1 6.55-.4L12 2.2z" />
    </svg>
  )
}

function SparkDot({ className }: { className?: string }) {
  return (
    <span
      className={`pointer-events-none absolute text-[#F8D580] ${className ?? ''}`}
      aria-hidden
    >
      ✦
    </span>
  )
}

export function HomeFlashSaleBar({
  title,
  subtitle,
  endsAt,
  linkUrl,
}: {
  title: string
  subtitle: string
  endsAt: string
  linkUrl: string
}) {
  const endMs = useMemo(() => new Date(endsAt).getTime(), [endsAt])
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!Number.isFinite(endMs)) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [endMs])

  if (!Number.isFinite(endMs)) return null

  const remaining = splitRemaining(endMs - now)
  if (remaining.total <= 0) return null

  const to = linkUrl.trim() || '/shop'
  const external = /^https?:\/\//i.test(to)
  const displayTitle = title.trim() || 'Mahi Flash'
  const displaySubtitle = subtitle.trim() || 'Ends in'
  const clock = `${pad2(remaining.hours)}:${pad2(remaining.minutes)}:${pad2(remaining.seconds)}`

  const titleParts = displayTitle.split(/\s+/)
  const lastWord = titleParts.length > 1 ? titleParts[titleParts.length - 1] : null
  const leadWords = titleParts.length > 1 ? titleParts.slice(0, -1).join(' ') : displayTitle

  const inner = (
    <div
      className="group relative overflow-hidden rounded-[1.15rem] px-5 py-4 sm:rounded-2xl sm:px-8 sm:py-5 md:px-10"
      style={{
        background:
          'radial-gradient(85% 160% at 50% 45%, #5C1424 0%, #3E0C18 48%, #24060D 100%)',
        boxShadow:
          '0 14px 36px rgba(36,6,13,0.35), inset 0 1px 0 rgba(248,213,128,0.22), inset 0 -1px 0 rgba(0,0,0,0.25)',
      }}
    >
      {/* soft vignette + gold wash */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(60% 90% at 22% 50%, rgba(212,175,55,0.14) 0%, transparent 55%), radial-gradient(50% 80% at 78% 50%, rgba(255,71,126,0.08) 0%, transparent 60%)',
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-y-0 left-0 w-1/3 opacity-60"
        style={{
          background:
            'linear-gradient(90deg, rgba(248,213,128,0.08) 0%, transparent 100%)',
        }}
        aria-hidden
      />
      {/* slow shimmer sweep */}
      <div
        className="pointer-events-none absolute inset-0 -translate-x-full opacity-0 transition duration-700 group-hover:translate-x-full group-hover:opacity-100"
        style={{
          background:
            'linear-gradient(105deg, transparent 30%, rgba(248,213,128,0.16) 50%, transparent 70%)',
        }}
        aria-hidden
      />

      <SparkDot className="left-[11%] top-[18%] animate-pulse text-[10px] opacity-80" />
      <SparkDot className="left-[28%] top-[22%] text-[8px] opacity-60 [animation-delay:400ms] animate-pulse" />
      <SparkDot className="left-[19%] bottom-[20%] text-[9px] opacity-70 [animation-delay:700ms] animate-pulse" />

      <div className="relative z-[1] flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center sm:gap-6">
        {/* Brand lockup */}
        <div className="relative min-w-0 flex-1">
          <p
            className="font-serif text-[1.65rem] font-semibold leading-none tracking-wide sm:text-[2rem] md:text-[2.35rem]"
            style={{
              background:
                'linear-gradient(180deg, #FFF1C2 0%, #F3D77C 28%, #D4AF37 62%, #A67C2A 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
              filter: 'drop-shadow(0 2px 0 rgba(74,14,26,0.55))',
            }}
          >
            {lastWord ? (
              <>
                <span>{leadWords} </span>
                <span className="relative inline-flex items-baseline">
                  <Zap
                    className="absolute -left-3 top-0.5 h-3.5 w-3.5 -rotate-12 fill-[#F3D77C] text-[#F3D77C] sm:-left-4 sm:h-4 sm:w-4"
                    strokeWidth={1.25}
                    aria-hidden
                  />
                  <span>{lastWord}</span>
                </span>
              </>
            ) : (
              displayTitle
            )}
          </p>

          {/* flourish under title */}
          <svg
            className="mt-1.5 h-3 w-36 text-[#D4AF37]/85 sm:mt-2 sm:h-3.5 sm:w-44"
            viewBox="0 0 180 14"
            fill="none"
            aria-hidden
          >
            <path
              d="M2 8c28-8 52-8 88 0 28 6 52 6 78-1"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <path
              d="M48 11c18-4 36-4 54 0"
              stroke="currentColor"
              strokeWidth="1"
              strokeLinecap="round"
              opacity="0.55"
            />
            <circle cx="90" cy="7.5" r="1.6" fill="currentColor" />
          </svg>

          <p className="mt-1.5 text-[10px] font-medium uppercase tracking-[0.28em] text-white/50 sm:text-[11px]">
            {displaySubtitle}
          </p>
        </div>

        {/* Countdown panel */}
        <div className="relative mx-auto w-full max-w-[220px] shrink-0 sm:mx-0 sm:max-w-none sm:w-auto">
          <GoldStar className="absolute -top-2.5 left-1/2 h-4 w-4 -translate-x-1/2 text-[#F3D77C] drop-shadow-[0_0_8px_rgba(243,215,124,0.55)] sm:-top-3 sm:h-5 sm:w-5" />
          <div
            className="rounded-xl border px-4 py-2.5 text-center sm:px-6 sm:py-3"
            style={{
              borderColor: 'rgba(212,175,55,0.55)',
              background:
                'linear-gradient(180deg, rgba(74,14,26,0.35) 0%, rgba(20,4,8,0.55) 100%)',
              boxShadow:
                'inset 0 1px 0 rgba(248,213,128,0.18), 0 8px 20px rgba(0,0,0,0.22)',
            }}
          >
            <p
              className="font-mono text-[1.35rem] font-bold tabular-nums tracking-[0.12em] sm:text-[1.65rem] md:text-[1.85rem]"
              style={{
                background:
                  'linear-gradient(180deg, #FFF1C2 0%, #F3D77C 40%, #D4AF37 100%)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                textShadow: '0 0 24px rgba(243,215,124,0.25)',
              }}
              aria-live="polite"
            >
              {clock}
            </p>
            <p className="mt-0.5 text-[8px] font-semibold uppercase tracking-[0.28em] text-[#D4AF37]/70">
              Hrs · Min · Sec
            </p>
          </div>
        </div>
      </div>
    </div>
  )

  const className = 'sf-container block max-w-[1440px] py-3 sm:py-3.5'

  if (external) {
    return (
      <a
        href={to}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        aria-label={`${displayTitle} — ends soon`}
      >
        {inner}
      </a>
    )
  }

  return (
    <Link to={to} className={className} aria-label={`${displayTitle} — ends soon`}>
      {inner}
    </Link>
  )
}
