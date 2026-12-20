import DOMPurify from 'dompurify'
import { h } from '../ui/dom'

/** Cleans HTML from a file so it is safe to put in the page. Links open in a new tab; relative links lead nowhere and are dropped. */
export function sanitize(html: string): DocumentFragment {
  const frag: DocumentFragment = DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true, FORBID_TAGS: ['style', 'form', 'iframe'], FORBID_ATTR: ['id', 'name'] }) ?? document.createDocumentFragment()
  for (const a of frag.querySelectorAll('a')) {
    if (/^(https?:|mailto:)/i.test(a.getAttribute('href') ?? '')) { a.target = '_blank'; a.rel = 'noopener noreferrer' }
    else a.removeAttribute('href')
  }
  for (const img of frag.querySelectorAll('img')) {
    if (!/^(data|blob):/i.test(img.getAttribute('src') ?? '')) img.replaceWith(h('span.dim', null, `[image: ${img.alt || img.getAttribute('src') || 'missing'}]`))
  }
  return frag
}

const POLICY = "default-src 'none'; img-src data:; media-src data:; font-src data:; style-src 'unsafe-inline'"

/** Shows a whole HTML page with its own styles in a locked frame: no scripts, no network, no access to the app. */
export function lockedFrame(html: string, title: string): HTMLIFrameElement {
  return h<HTMLIFrameElement>('iframe.locked-frame', {
    title, sandbox: 'allow-popups allow-popups-to-escape-sandbox', referrerpolicy: 'no-referrer',
    srcdoc: `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><base target="_blank">${html}`,
  })
}
