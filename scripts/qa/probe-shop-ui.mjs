import { chromium } from '@playwright/test'

const url = process.argv[2] || 'http://127.0.0.1:4173/shop'
const runs = Number(process.argv[3] || 3)

const browser = await chromium.launch()
const results = []

for (let i = 1; i <= runs; i++) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  const apiPayloads = []
  page.on('response', async (res) => {
    const u = res.url()
    if (!u.includes('get_storefront_catalog_page') && !u.includes('/rest/v1/products')) return
    try {
      const json = await res.json()
      apiPayloads.push({ url: u.slice(0, 120), status: res.status(), json })
    } catch {
      apiPayloads.push({ url: u.slice(0, 120), status: res.status(), json: null })
    }
  })
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 })
  await page.waitForTimeout(2500)
  const info = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('article')]
    const names = cards
      .map((el) => el.querySelector('h3, h2, p')?.textContent?.trim() || el.textContent?.trim()?.slice(0, 80))
      .filter(Boolean)
    const showing = document.body.innerText.match(/Showing[^\n]+/i)?.[0] ?? null
    return { cardCount: cards.length, names: names.slice(0, 10), showing }
  })
  results.push({ run: i, ...info, apiCount: apiPayloads.length, apis: apiPayloads.slice(0, 4) })
  await context.close()
}

await browser.close()
console.log(JSON.stringify(results, null, 2))
