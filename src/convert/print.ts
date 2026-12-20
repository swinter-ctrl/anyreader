import { h } from '../ui/dom'
import { htmlPage } from './documents'

/**
 * Opens the system print dialog, where "Save as PDF" makes a PDF with real text in any language.
 * The frame runs no scripts. Pass HTML that was already cleaned.
 */
export async function printHtml(body: string, title: string, css: string): Promise<void> {
  const frame = h<HTMLIFrameElement>('iframe', {
    title: 'Print', 'aria-hidden': 'true', tabindex: -1, sandbox: 'allow-same-origin allow-modals', 'data-print': '',
    style: 'position:fixed;width:0;height:0;border:0;visibility:hidden', srcdoc: htmlPage(body, title, css),
  })
  const ready = new Promise((r) => { frame.onload = r })
  document.body.append(frame)
  await ready
  const win = frame.contentWindow!, doc = frame.contentDocument!
  await Promise.all([...doc.images].map((i) => i.decode().catch(() => {})))
  // The dialog suggests the page title as the file name
  const own = document.title
  document.title = title
  const closed = new Promise<void>((ok) => win.addEventListener('afterprint', () => ok(), { once: true }))
  try {
    win.focus()
    win.print()
    await Promise.race([closed, new Promise((r) => setTimeout(r, 1500))])
  } finally {
    document.title = own
    // Some browsers return at once and still read the frame while the dialog is open
    setTimeout(() => frame.remove(), 120_000)
  }
}

export const DOCUMENT_CSS = `@page{margin:18mm}body{margin:0;font:11.5pt/1.5 system-ui,sans-serif;color:#000}h1,h2,h3,h4{line-height:1.25;break-after:avoid}img{max-width:100%;height:auto}
table{border-collapse:collapse}th,td{border:1px solid #999;padding:4px 8px;text-align:left;vertical-align:top}tr,img{break-inside:avoid}pre{white-space:pre-wrap;font-size:9.5pt}blockquote{margin-left:0;padding-left:1em;border-left:3px solid #bbb}a{color:inherit}`
