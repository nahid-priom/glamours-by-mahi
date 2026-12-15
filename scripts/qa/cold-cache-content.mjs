/**
 * Cold-cache content visibility probe (production-equivalent preview URL).
 * Measures real Categories + Product Cards — skeletons do not count.
 *
 * Usage:
 *   node scripts/qa/cold-cache-content.mjs --url=http://127.0.0.1:4173/ --runs=3
 *   node scripts/qa/cold-cache-content.mjs --url=... --formFactor=mobile --runs=3
 */
import { chromium, devices } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const args = Object.fromEntries(
  process.argv.slice(2).map((raw) => {
    const [k, ...rest] = raw.replace(/^--/, '').split('=')
    return [k, rest.join('=') || 'true']
  }),
)

const baseUrl = args.url || 'http://127.0.0.1:4173/'
const runs = Math.max(1, Number(args.runs || 3))
const formFactor = args.formFactor === 'desktop' ? 'desktop' : 'mobile'
const outDir = path.resolve('reports/cold-cache-content')
fs.mkdirSync(outDir, { recursive: true })

const mobile = devices['iPhone SE']

async function oneRun(browser, index) {
  const context = await browser.newContext({
    ...(formFactor === 'mobile'
      ? { ...mobile, viewport: { width: 375, height: 667 } }
      : { viewport: { width: 1365, height: 900 }, deviceScaleFactor: 1 }),
    serviceWorkers: 'block',
  })
  await context.clearCookies()

  const orgUrls = []
  const fulfillmentUrls = []
  const page = await context.newPage()
  page.on('request', (req) => {
    const u = req.url()
    if (u.includes('/rest/v1/organizations')) orgUrls.push(u)
    if (u.includes('get_storefront_fulfillment_context')) fulfillmentUrls.push(u)
  })

  if (formFactor === 'mobile') {
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
      latency: 150,
    })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  }

  const started = Date.now()
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })

  const markers = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    const t0 = performance.now()

    const waitFor = async (selector, timeoutMs = 25000) => {
      const start = performance.now()
      while (performance.now() - start < timeoutMs) {
        const el = document.querySelector(selector)
        if (el) {
          const rect = el.getBoundingClientRect()
          if (rect.width > 8 && rect.height > 8) {
            return performance.now() - t0
          }
        }
        await sleep(50)
      }
      return null
    }

    // Prefer real product cards / category circles — avoid skeleton-only matches.
    const categoryMs = await waitFor(
      '[data-category-card], [data-testid="home-category-card"], a[href^="/category/"] img',
    )
    const productCardMs = await waitFor(
      '[data-testid="product-card"], a[href^="/product/"] img',
    )

    let productImageMs = null
    if (productCardMs != null) {
      const imgStart = performance.now()
      while (performance.now() - imgStart < 15000) {
        const img = document.querySelector(
          '[data-testid="product-card"] img, a[href^="/product/"] img',
        )
        if (img && img.complete && img.naturalWidth > 0) {
          productImageMs = performance.now() - t0
          break
        }
        await sleep(50)
      }
    }

    const paints = performance.getEntriesByType('paint')
    const fcp = paints.find((p) => p.name === 'first-contentful-paint')?.startTime ?? null
    const nav = performance.getEntriesByType('navigation')[0]
    const resources = performance.getEntriesByType('resource')
    const jsTransfer = resources
      .filter((r) => r.name.includes('/assets/') && r.name.endsWith('.js'))
      .reduce((sum, r) => sum + (r.transferSize || 0), 0)

    return {
      categoryVisibleMs: categoryMs,
      productCardVisibleMs: productCardMs,
      productImageReadyMs: productImageMs,
      fcp,
      ttfb: nav ? nav.responseStart : null,
      jsTransferBytes: jsTransfer,
      resourceCount: resources.length,
    }
  })

  await context.close()
  return {
    run: index + 1,
    elapsedMs: Date.now() - started,
    orgRequestCount: orgUrls.length,
    fulfillmentRequestCount: fulfillmentUrls.length,
    ...markers,
  }
}

function summarize(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b)
  if (nums.length === 0) return { min: null, median: null, p75: null, max: null, n: 0 }
  const mid = Math.floor(nums.length / 2)
  const median = nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2
  const p75 = nums[Math.min(nums.length - 1, Math.ceil(nums.length * 0.75) - 1)]
  return { min: nums[0], median, p75, max: nums[nums.length - 1], n: nums.length }
}

const browser = await chromium.launch({ headless: true })
const results = []
for (let i = 0; i < runs; i += 1) {
  results.push(await oneRun(browser, i))
}
await browser.close()

const summary = {
  url: baseUrl,
  formFactor,
  runs,
  environment: 'local-preview',
  note: 'Not Production CDN. Skeletons excluded from content selectors.',
  capturedAt: new Date().toISOString(),
  categoryVisibleMs: summarize(results.map((r) => r.categoryVisibleMs)),
  productCardVisibleMs: summarize(results.map((r) => r.productCardVisibleMs)),
  productImageReadyMs: summarize(results.map((r) => r.productImageReadyMs)),
  orgRequestCount: summarize(results.map((r) => r.orgRequestCount)),
  fulfillmentRequestCount: summarize(results.map((r) => r.fulfillmentRequestCount)),
  jsTransferBytes: summarize(results.map((r) => r.jsTransferBytes)),
  results,
}

const outFile = path.join(outDir, `cold-content-${formFactor}-${Date.now()}.json`)
fs.writeFileSync(outFile, JSON.stringify(summary, null, 2))
console.log(JSON.stringify(summary, null, 2))
console.log(`\nWrote ${outFile}`)
