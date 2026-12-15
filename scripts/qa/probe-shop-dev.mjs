import { chromium } from '@playwright/test'

const url = process.argv[2] || 'http://localhost:5173/shop'
const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 1400, height: 900 },
  serviceWorkers: 'block',
})
const page = await context.newPage()
const rpcs = []
page.on('response', async (res) => {
  const u = res.url()
  if (!u.includes('get_storefront_catalog_page') && !u.includes('/rest/v1/products')) return
  try {
    const json = await res.json()
    if (u.includes('get_storefront_catalog_page')) {
      rpcs.push({
        kind: 'rpc',
        status: res.status(),
        total: json?.total_count,
        n: json?.items?.length,
        names: (json?.items ?? []).map((i) => i.name),
        page_size: json?.page_size,
      })
    } else if (Array.isArray(json)) {
      rpcs.push({
        kind: 'products',
        status: res.status(),
        n: json.length,
        names: json.slice(0, 5).map((i) => i.name),
        countHeader: res.headers()['content-range'] || null,
      })
    }
  } catch {
    /* ignore */
  }
})

await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 })
await page.waitForTimeout(8000)
const ui = await page.evaluate(() => {
  const text = document.body.innerText
  const showings = [...text.matchAll(/Showing[^\n]+/g)].map((m) => m[0])
  const articles = [...document.querySelectorAll('main article')].filter((a) =>
    /৳|Add to Cart/i.test(a.textContent || ''),
  )
  const names = articles.map(
    (a) => a.querySelector('h3, h2')?.textContent?.trim() || a.textContent?.trim()?.slice(0, 80),
  )
  return { showings, productCount: articles.length, names }
})

console.log(JSON.stringify({ ui, rpcs }, null, 2))
await browser.close()
