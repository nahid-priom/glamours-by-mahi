import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

const SITE_NAME = 'Glamorous Gallery By Mahi'
const DEFAULT_DESCRIPTION =
  'Shop premium fashion, beauty, and lifestyle products from Glamorous Gallery By Mahi.'

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  const selector = `meta[${attr}="${key}"]`
  let el = document.head.querySelector(selector) as HTMLMetaElement | null
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null
  if (!link) {
    link = document.createElement('link')
    link.rel = 'canonical'
    document.head.appendChild(link)
  }
  link.href = href
}

function titleForPath(pathname: string): { title: string; description: string } {
  if (pathname === '/' || pathname === '') {
    return {
      title: `${SITE_NAME} — Premium Fashion`,
      description: DEFAULT_DESCRIPTION,
    }
  }
  if (pathname.startsWith('/shop')) {
    return {
      title: `Shop All | ${SITE_NAME}`,
      description: 'Browse the full Glamorous Gallery By Mahi collection.',
    }
  }
  if (pathname.startsWith('/category/')) {
    const slug = pathname.split('/')[2] || 'collection'
    const label = slug.replace(/-/g, ' ')
    return {
      title: `${label} | ${SITE_NAME}`,
      description: `Shop ${label} at Glamorous Gallery By Mahi.`,
    }
  }
  if (pathname.startsWith('/product/')) {
    const slug = pathname.split('/')[2] || 'product'
    const label = slug.replace(/-/g, ' ')
    return {
      title: `${label} | ${SITE_NAME}`,
      description: `Buy ${label} from Glamorous Gallery By Mahi.`,
    }
  }
  if (pathname.startsWith('/search')) {
    return {
      title: `Search | ${SITE_NAME}`,
      description: 'Search products at Glamorous Gallery By Mahi.',
    }
  }
  if (pathname.startsWith('/cart')) {
    return { title: `Cart | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION }
  }
  if (pathname.startsWith('/checkout')) {
    return { title: `Checkout | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION }
  }
  return { title: SITE_NAME, description: DEFAULT_DESCRIPTION }
}

/**
 * Client-side document title / OG / canonical updates for public storefront
 * routes. Does not claim SSR; preserves crawlable URL structure.
 */
export function StorefrontDocumentMeta() {
  const { pathname } = useLocation()

  useEffect(() => {
    const { title, description } = titleForPath(pathname)
    document.title = title
    upsertMeta('name', 'description', description)
    upsertMeta('property', 'og:title', title)
    upsertMeta('property', 'og:description', description)
    upsertMeta('property', 'og:type', pathname.startsWith('/product/') ? 'product' : 'website')
    const origin = window.location.origin
    upsertCanonical(`${origin}${pathname}`)
    upsertMeta('property', 'og:url', `${origin}${pathname}`)
  }, [pathname])

  return null
}
