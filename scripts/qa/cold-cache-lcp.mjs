/**
 * Cold-cache storefront LCP probe via Playwright (production preview URL).
 * Fresh browser context each run — empty cache/storage, no service worker.
 *
 * Usage:
 *   node scripts/qa/cold-cache-lcp.mjs --url=http://127.0.0.1:4173/ --runs=5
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
const runs = Math.max(1, Number(args.runs || 5))
const formFactor = args.formFactor === 'desktop' ? 'desktop' : 'mobile'
const outDir = path.resolve('reports/cold-cache-lcp')
fs.mkdirSync(outDir, { recursive: true })

const mobile = devices['iPhone SE']

async function oneRun(browser, index) {
  const context = await browser.newContext({
    ...(formFactor === 'mobile'
      ? {
          ...mobile,
          viewport: { width: 375, height: 667 },
        }
      : {
          viewport: { width: 1365, height: 900 },
          deviceScaleFactor: 1,
        }),
    bypassCSP: false,
    serviceWorkers: 'block',
  })
  await context.clearCookies()
  const page = await context.newPage()

  const metrics = await page.evaluate(() => {
    performance.clearResourceTimings()
    return null
  })

  const started = Date.now()
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60_000 })

  const webVitals = await page.evaluate(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
    await sleep(4000)

    const nav = performance.getEntriesByType('navigation')[0]
    const paints = performance.getEntriesByType('paint')
    const fcp = paints.find((p) => p.name === 'first-contentful-paint')?.startTime ?? null

    let lcp = null
    let lcpUrl = null
    try {
      await new Promise((resolve) => {
        let last = null
        const po = new PerformanceObserver((list) => {
          const entries = list.getEntries()
          last = entries[entries.length - 1] || last
        })
        po.observe({ type: 'largest-contentful-paint', buffered: true })
        setTimeout(() => {
          po.disconnect()
          resolve(last)
        }, 500)
      }).then((entry) => {
        if (entry) {
          lcp = entry.startTime
          lcpUrl = entry.url || entry.element?.getAttribute?.('src') || null
        }
      })
    } catch {
      /* ignore */
    }

    return {
      ttfb: nav ? nav.responseStart : null,
      fcp,
      lcp,
      lcpUrl,
      transferSize: nav ? nav.transferSize : null,
      domContentLoaded: nav ? nav.domContentLoadedEventEnd : null,
    }
  })

  await context.close()
  return {
    run: index + 1,
    elapsedMs: Date.now() - started,
    ...webVitals,
    unused: metrics,
  }
}

function summarize(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b)
  if (nums.length === 0) return { min: null, median: null, max: null }
  const mid = Math.floor(nums.length / 2)
  const median = nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2
  return { min: nums[0], median, max: nums[nums.length - 1] }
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
  capturedAt: new Date().toISOString(),
  lcpMs: summarize(results.map((r) => r.lcp)),
  fcpMs: summarize(results.map((r) => r.fcp)),
  ttfbMs: summarize(results.map((r) => r.ttfb)),
  results,
}

const outFile = path.join(outDir, `cold-cache-${formFactor}-${Date.now()}.json`)
fs.writeFileSync(outFile, JSON.stringify(summary, null, 2))
console.log(JSON.stringify(summary, null, 2))
console.log(`\nWrote ${outFile}`)
