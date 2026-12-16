/**
 * Prints just one element (e.g. a report) instead of the whole app screen.
 *
 * The element is copied into a hidden iframe together with the page's styles, so the
 * sidebar, filters and buttons are left out and the browser paginates the content itself.
 * In the print dialog the user can also choose "Save as PDF".
 */

const PRINT_CSS = `
@page { size: A4; margin: 10mm; }
html, body { background: #fff !important; margin: 0; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.no-print { display: none !important; }
.report-print-only { display: block !important; }
.report-print-region { width: auto !important; max-width: none !important; padding: 0 !important; }
.report-print-region * { overflow: visible !important; max-height: none !important; }
table { width: 100%; }
tr, .report-print-avoid-break { break-inside: avoid; }
thead { display: table-header-group; }
`

function escapeHtml(text: string) {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
}

export function printElement(el: HTMLElement, title: string): Promise<void> {
  return new Promise((resolve) => {
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((node) => node.outerHTML)
      .join('\n')

    const iframe = document.createElement('iframe')
    iframe.setAttribute('aria-hidden', 'true')
    Object.assign(iframe.style, {
      position: 'fixed',
      right: '0',
      bottom: '0',
      width: '0',
      height: '0',
      border: '0',
      visibility: 'hidden',
    })

    const cleanup = () => {
      iframe.remove()
      resolve()
    }

    iframe.onload = async () => {
      const win = iframe.contentWindow
      const doc = iframe.contentDocument
      if (!win || !doc) return cleanup()
      try {
        if (doc.fonts?.ready) await doc.fonts.ready
      } catch {
        /* fonts are optional */
      }
      // Give stylesheets and images a moment to apply before opening the dialog.
      window.setTimeout(() => {
        win.addEventListener('afterprint', () => window.setTimeout(cleanup, 100), { once: true })
        win.focus()
        win.print()
        // Some browsers never fire afterprint; never leave the iframe behind for long.
        window.setTimeout(cleanup, 60_000)
      }, 300)
    }

    iframe.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8">
<title>${escapeHtml(title)}</title><base href="${location.origin}/">
${styles}
<style>${PRINT_CSS}</style></head>
<body>${el.outerHTML}</body></html>`

    document.body.appendChild(iframe)
  })
}
