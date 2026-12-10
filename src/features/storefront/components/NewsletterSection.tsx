import { mahiDecor } from '../lib/mahi-assets'

export function NewsletterSection() {
  return (
    <section className="relative overflow-hidden px-4 py-14 sm:px-6 lg:py-20">
      <img
        src={mahiDecor.softBlushBg}
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-40"
        aria-hidden
      />
      <div className="relative mx-auto max-w-2xl overflow-hidden rounded-3xl bg-[linear-gradient(135deg,#2D070F_0%,#4A0E1A_55%,#701B30_100%)] px-8 py-12 text-center text-white shadow-[var(--sf-shadow-hover)] sm:px-12">
        <img
          src={mahiDecor.goldCrown}
          alt=""
          className="mx-auto mb-3 h-9 w-9 drop-shadow"
          aria-hidden
        />
        <p className="text-[11px] uppercase tracking-[0.35em] text-[var(--sf-gold-light)]">
          Stay in the loop
        </p>
        <h2 className="mt-3 font-serif text-3xl">Join Our Newsletter</h2>
        <p className="mt-3 text-sm text-white/65">
          Early access to new arrivals, exclusive offers, and style edits.
        </p>
        <form className="mt-8 flex flex-col gap-3 sm:flex-row" onSubmit={(e) => e.preventDefault()}>
          <input
            type="email"
            placeholder="Your email address"
            className="flex-1 rounded-full border-0 bg-white/10 px-5 py-3.5 text-sm text-white placeholder:text-white/40 outline-none ring-1 ring-white/15 focus:ring-2 focus:ring-[var(--sf-gold)]"
          />
          <button
            type="submit"
            className="rounded-full bg-[var(--sf-cta)] px-8 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--sf-cta-hover)]"
          >
            Subscribe
          </button>
        </form>
      </div>
    </section>
  )
}
