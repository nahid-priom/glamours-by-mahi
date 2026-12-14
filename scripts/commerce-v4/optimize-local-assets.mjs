/**
 * Optimize Vite-bundled Assets referenced by mahi-assets.ts to AVIF ≤50KB.
 * Writes optimized siblings next to sources and a mapping JSON for import updates.
 *
 * Usage: node scripts/commerce-v4/optimize-local-assets.mjs [--write-avif-copies]
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { optimizeToPublicRaster, contentHashHex } from './lib/avif-optimize.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '../..')
const assetsRoot = path.join(root, 'Assets')
const reportsDir = path.join(root, 'reports')

/** Paths relative to Assets/ that mahi-assets.ts imports (storefront critical). */
const CRITICAL = [
  { rel: 'banners/desktop/mahi-hero-desktop-1920x640.png', profile: 'desktopHero' },
  { rel: 'banners/desktop/mahi-hero-royal-alternative-desktop-1920x640.png', profile: 'desktopHero' },
  { rel: 'image/mahi-hero-desktop.png', profile: 'desktopHero' },
  { rel: 'image/hero-main-banner-full.png', profile: 'desktopHero' },
  { rel: 'image/hero-luxury-banner.png', profile: 'desktopHero' },
  { rel: 'image/hero-slide-products-a.jpg', profile: 'desktopHero' },
  { rel: 'image/hero-slide-products-b.jpg', profile: 'desktopHero' },
  { rel: 'image/hero-slide-luxury.jpg', profile: 'desktopHero' },
  { rel: 'banners/desktop/mahi-free-shipping-desktop-1500x300.png', profile: 'promoBanner' },
  { rel: 'banners/desktop/mahi-hot-selling-desktop-1500x300-illustrative.png', profile: 'promoBanner' },
  { rel: 'banners/desktop/mahi-new-arrivals-desktop-1500x300-illustrative.png', profile: 'promoBanner' },
  { rel: 'banners/desktop/mahi-showroom-offer-desktop-1920x480-illustrative.png', profile: 'promoBanner' },
  { rel: 'banners/mobile/mahi-hero-mobile-1320x480.png', profile: 'mobileHero' },
  { rel: 'banners/mobile/mahi-free-shipping-mobile-1080x480.png', profile: 'mobileHero' },
  { rel: 'banners/mobile/mahi-hot-selling-mobile-1080x480-illustrative.png', profile: 'mobileHero' },
  { rel: 'banners/mobile/mahi-new-arrivals-mobile-1080x480-illustrative.png', profile: 'mobileHero' },
  { rel: 'icons/category/derma-care.png', profile: 'logo' },
  { rel: 'icons/category/stone-consult.png', profile: 'logo' },
  { rel: 'icons/category/wholesale.png', profile: 'logo' },
  { rel: 'icons/category/pre-order.png', profile: 'logo' },
  { rel: 'icons/category/live-offer.png', profile: 'logo' },
  { rel: 'icons/category/special-offer.png', profile: 'logo' },
  { rel: 'icons/category/new-arrivals.png', profile: 'logo' },
  { rel: 'icons/category/best-selling.png', profile: 'logo' },
  { rel: 'icons/category/customer-talk.png', profile: 'logo' },
  { rel: 'decorative/gold-crown.png', profile: 'decorative' },
  { rel: 'decorative/gold-ribbon.png', profile: 'decorative' },
  { rel: 'decorative/pink-flower.png', profile: 'decorative' },
  { rel: 'decorative/gold-divider.png', profile: 'decorative' },
  { rel: 'decorative/burgundy-silk-corner.png', profile: 'decorative' },
  { rel: 'decorative/soft-blush-background-1920x1080.png', profile: 'decorative' },
  { rel: 'decorative/royal-burgundy-background-1920x1080.png', profile: 'decorative' },
]

const writeCopies = process.argv.includes('--write-avif-copies')

await fs.mkdir(reportsDir, { recursive: true })

const results = []
let originalTotal = 0
let optimizedTotal = 0

for (const item of CRITICAL) {
  const abs = path.join(assetsRoot, item.rel)
  let buf
  try {
    buf = await fs.readFile(abs)
  } catch {
    results.push({ rel: item.rel, status: 'missing' })
    continue
  }
  originalTotal += buf.length
  const out = await optimizeToPublicRaster(buf, item.profile)
  const hash = contentHashHex(out.buffer)
  const ext = out.format === 'avif' ? '.avif' : '.webp'
  const outRel = item.rel.replace(/\.(png|jpe?g|webp)$/i, ext)
  const outAbs = path.join(assetsRoot, outRel)

  if (writeCopies && out.ok) {
    await fs.mkdir(path.dirname(outAbs), { recursive: true })
    await fs.writeFile(outAbs, out.buffer)
  }

  if (out.ok) optimizedTotal += out.bytes
  else optimizedTotal += buf.length

  results.push({
    rel: item.rel,
    outRel: out.ok ? outRel : null,
    status: out.ok ? 'optimized' : 'exception',
    exception: out.exception,
    originalBytes: buf.length,
    optimizedBytes: out.bytes,
    format: out.format,
    mime: out.mime,
    width: out.width,
    height: out.height,
    hash,
    profile: item.profile,
  })
  console.log(
    `${out.ok ? 'OK' : 'FAIL'} ${item.rel} ${buf.length} → ${out.bytes} (${out.format})`,
  )
}

const summary = {
  discovered: results.length,
  optimized: results.filter((r) => r.status === 'optimized').length,
  exceptions: results.filter((r) => r.status === 'exception').length,
  missing: results.filter((r) => r.status === 'missing').length,
  originalTotalBytes: originalTotal,
  optimizedTotalBytes: optimizedTotal,
  savingsBytes: originalTotal - optimizedTotal,
  savingsPct: originalTotal
    ? Number((((originalTotal - optimizedTotal) / originalTotal) * 100).toFixed(1))
    : 0,
  wroteCopies: writeCopies,
  results,
}

await fs.writeFile(
  path.join(reportsDir, 'local-assets-avif-migration.json'),
  JSON.stringify(summary, null, 2),
)
console.log(JSON.stringify({ summary: { ...summary, results: undefined } }, null, 2))
