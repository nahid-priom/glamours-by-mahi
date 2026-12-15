const PRELOAD_ATTR = 'data-ggbm-lcp-preload'

/**
 * Ensure the browser discovers the homepage LCP image as early as possible.
 * Replaces any prior LCP preload so carousel / API swaps do not duplicate downloads.
 */
export function preloadLcpImage(href: string | null | undefined, options?: { media?: string }) {
  if (typeof document === 'undefined') return
  const url = href?.trim()
  if (!url || url.startsWith('blob:')) return

  const existing = document.head.querySelectorAll<HTMLLinkElement>(`link[${PRELOAD_ATTR}]`)
  for (const node of existing) {
    if (node.href === url) return
    node.remove()
  }

  const link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'image'
  link.href = url
  link.setAttribute(PRELOAD_ATTR, '1')
  link.setAttribute('fetchpriority', 'high')
  if (options?.media) link.media = options.media
  document.head.appendChild(link)
}

/** DNS/TLS warm-up for Supabase API + Storage (public storefront only). */
export function ensureSupabasePreconnect(supabaseUrl: string) {
  if (typeof document === 'undefined') return
  let origin: string
  try {
    origin = new URL(supabaseUrl).origin
  } catch {
    return
  }

  const ensure = (rel: 'preconnect' | 'dns-prefetch', href: string, crossOrigin?: boolean) => {
    const selector = `link[rel="${rel}"][href="${href}"]`
    if (document.head.querySelector(selector)) return
    const link = document.createElement('link')
    link.rel = rel
    link.href = href
    if (crossOrigin) link.crossOrigin = 'anonymous'
    document.head.appendChild(link)
  }

  ensure('preconnect', origin, true)
  ensure('dns-prefetch', origin)
}
