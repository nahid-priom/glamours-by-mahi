import { chromium } from '@playwright/test'

const base = process.argv[2] || 'http://127.0.0.1:4173'
const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  serviceWorkers: 'block',
})
const page = await context.newPage()

async function shopSnapshot(label) {
  await page.waitForTimeout(2000)
  return page.evaluate((lbl) => {
    const showing = document.body.innerText.match(/Showing[^\n]+/i)?.[0] ?? null
    const grid = document.querySelector('[class*="grid"]')
    const articles = [...document.querySelectorAll('main article')]
    // Prefer product cards in the shop grid: those with prices (৳)
    const productCards = articles.filter((a) => /৳|BDT|Add to/i.test(a.textContent || ''))
    const names = productCards.map((a) => {
      const t = a.querySelector('h3, h2')
      return t?.textContent?.trim() || a.textContent?.trim()?.slice(0, 60)
    })
    return { label: lbl, showing, productCount: productCards.length, names }
  }, label)
}

await page.goto(`${base}/`, { waitUntil: 'networkidle', timeout: 60_000 })
await page.waitForTimeout(1500)
await page.click('a[href="/shop"]').catch(async () => {
  await page.goto(`${base}/shop`, { waitUntil: 'networkidle' })
})
const soft = await shopSnapshot('soft-nav-from-home')
await page.reload({ waitUntil: 'networkidle' })
const hard = await shopSnapshot('hard-reload')
await page.reload({ waitUntil: 'networkidle' })
const hard2 = await shopSnapshot('hard-reload-2')

console.log(JSON.stringify({ soft, hard, hard2 }, null, 2))
await browser.close()
