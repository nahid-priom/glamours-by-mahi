/**
 * Real PDF download (no print dialog): renders on-screen documents to a PDF file.
 *
 * - Each `.print-page` inside the root becomes its own section (bulk invoices, labels).
 * - Wide documents (invoices, ledgers, reports, payslips) go onto A4 pages and are
 *   split across pages when longer than one page.
 * - Narrow documents (POS receipts, gift labels) get one page sized to the content.
 * - Elements marked `.no-print` (toolbars, buttons) are left out, like when printing.
 */

const A4 = { w: 210, h: 297 }
const A4_MARGIN = 8
const PX_TO_MM = 25.4 / 96
/** Content narrower than this (CSS px) is treated as a receipt/label, not an A4 document. */
const NARROW_MAX_PX = 480
/** A4 documents up to this many pages tall are shrunk onto a single page. */
const FIT_ONE_PAGE_LIMIT = 1.6

export function safePdfFilename(name: string) {
  const base = name
    .replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
  return `${base || 'document'}.pdf`
}

async function waitForAssets(root: HTMLElement) {
  if (document.fonts?.ready) await document.fonts.ready
  const images = Array.from(root.querySelectorAll('img'))
  await Promise.all(
    images.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.addEventListener('load', () => resolve(), { once: true })
            img.addEventListener('error', () => resolve(), { once: true })
          }),
    ),
  )
}

type PdfLink = { x: number; y: number; w: number; h: number; url: string }

/** External links inside `el`, positioned in the element's own CSS px (as captured). */
function collectLinks(el: HTMLElement, width: number): PdfLink[] {
  const box = el.getBoundingClientRect()
  const ratio = box.width ? width / box.width : 1 // undo any on-screen scaling
  return Array.from(el.querySelectorAll<HTMLAnchorElement>('a[href^="http"]'))
    .filter((a) => !a.closest('.no-print'))
    .map((a) => {
      const r = a.getBoundingClientRect()
      return {
        x: (r.left - box.left) * ratio,
        y: (r.top - box.top) * ratio,
        w: r.width * ratio,
        h: r.height * ratio,
        url: a.href,
      }
    })
    .filter((l) => l.w > 0 && l.h > 0)
}

export async function downloadElementAsPdf(root: HTMLElement, filename: string) {
  const [{ jsPDF }, { toCanvas }] = await Promise.all([import('jspdf'), import('html-to-image')])

  await waitForAssets(root)

  const found = Array.from(root.querySelectorAll<HTMLElement>('.print-page'))
  // Only top-level print pages (ignore nested ones).
  const sections = found.filter((el) => !found.some((o) => o !== el && o.contains(el)))
  const targets = sections.length ? sections : [root]

  let pdf: InstanceType<typeof jsPDF> | null = null

  for (const el of targets) {
    // Capture at the element's own size. Its on-screen centring margin / shadow must be
    // dropped, otherwise the copy is shifted right inside the image and gets cut off.
    const width = Math.ceil(el.offsetWidth)
    const height = Math.ceil(el.scrollHeight)
    // Browsers refuse canvases past ~32k px a side / ~268M px in area: long reports
    // are captured at a lower resolution instead of failing.
    const pixelRatio = Math.max(
      0.75,
      Math.min(2, 32000 / Math.max(height, 1), Math.sqrt(250_000_000 / Math.max(width * height, 1))),
    )
    const canvas = await toCanvas(el, {
      pixelRatio,
      width,
      height,
      backgroundColor: '#ffffff',
      cacheBust: true,
      style: { margin: '0', boxShadow: 'none', transform: 'none' },
      filter: (node) => !(node instanceof HTMLElement && node.classList.contains('no-print')),
    })

    const cssWidth = width || canvas.width / 2
    const narrow = cssWidth <= NARROW_MAX_PX
    const links = collectLinks(el, cssWidth)
    /** Make the links clickable on the page just drawn (image origin ox/oy, mm per CSS px). */
    const addLinks = (ox: number, oy: number, mmPerPx: number, fromPx = 0, toPx = Infinity) => {
      for (const l of links) {
        if (l.y < fromPx || l.y + l.h > toPx) continue
        pdf!.link(ox + l.x * mmPerPx, oy + (l.y - fromPx) * mmPerPx, l.w * mmPerPx, l.h * mmPerPx, {
          url: l.url,
        })
      }
    }

    if (narrow) {
      // Receipt / label: one page exactly the content size.
      const wMm = cssWidth * PX_TO_MM
      const hMm = wMm * (canvas.height / canvas.width)
      const orientation = wMm > hMm ? 'landscape' : 'portrait'
      if (!pdf) pdf = new jsPDF({ unit: 'mm', format: [wMm, hMm], orientation })
      else pdf.addPage([wMm, hMm], orientation)
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, wMm, hMm)
      addLinks(0, 0, wMm / cssWidth)
      continue
    }

    // A4 document: scale to the printable width and slice into pages.
    // Pages already designed at A4 width (with their own padding) go edge to edge.
    const margin = cssWidth >= 780 ? 0 : A4_MARGIN
    const contentW = A4.w - margin * 2
    const contentH = A4.h - margin * 2
    const pxPerMm = canvas.width / contentW
    const heightMm = canvas.height / pxPerMm

    // Keep documents on ONE page: anything up to ~1.6 pages tall is scaled down to fit
    // (this also absorbs sub-pixel rounding that used to add an empty 2nd page).
    if (heightMm <= contentH * FIT_ONE_PAGE_LIMIT) {
      const scale = Math.min(1, contentH / heightMm)
      const w = contentW * scale
      const h = heightMm * scale
      if (!pdf) pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
      else pdf.addPage('a4', 'portrait')
      pdf.addImage(
        canvas.toDataURL('image/jpeg', 0.95),
        'JPEG',
        margin + (contentW - w) / 2,
        margin,
        w,
        h,
      )
      addLinks(margin + (contentW - w) / 2, margin, w / cssWidth)
      continue
    }

    // Genuinely long documents (big ledgers/reports): split across A4 pages.
    const sliceHeightPx = Math.floor(contentH * pxPerMm)

    for (let y = 0; y < canvas.height; y += sliceHeightPx) {
      const h = Math.min(sliceHeightPx, canvas.height - y)
      const slice = document.createElement('canvas')
      slice.width = canvas.width
      slice.height = h
      const ctx = slice.getContext('2d')
      if (!ctx) throw new Error('Canvas is not supported in this browser')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, slice.width, slice.height)
      ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h)

      if (!pdf) pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' })
      else pdf.addPage('a4', 'portrait')
      pdf.addImage(
        slice.toDataURL('image/jpeg', 0.95),
        'JPEG',
        margin,
        margin,
        contentW,
        h / pxPerMm,
      )
      // Canvas is 2x CSS px, so convert the slice bounds back to CSS px.
      const scaleCss = canvas.width / cssWidth
      addLinks(margin, margin, contentW / cssWidth, y / scaleCss, (y + h) / scaleCss)
    }
  }

  if (!pdf) throw new Error('Nothing to export')
  pdf.save(safePdfFilename(filename))
}
