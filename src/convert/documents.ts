import { sanitize } from '../core/html'
import { escapeHtml } from '../viewers/richtext/escape'
import { stem } from './files'

/** Cleans HTML from a file and puts it in a detached element. */
export function tidy(html: string): HTMLElement {
  const el = document.createElement('div')
  el.append(sanitize(html))
  return el
}

const PAGE_CSS = `body{max-width:46rem;margin:2rem auto;padding:0 1rem;font:16px/1.6 system-ui,sans-serif;color:#1c1c1c;background:#fff;overflow-wrap:anywhere}
h1,h2,h3,h4{line-height:1.25}img{max-width:100%;height:auto}table{border-collapse:collapse}th,td{border:1px solid #bbb;padding:.35em .6em;text-align:left;vertical-align:top}
pre{white-space:pre-wrap;background:#f4f4f4;padding:.8em}blockquote{margin-left:0;padding-left:1em;border-left:3px solid #bbb}`

export const htmlPage = (body: string, title: string, css = PAGE_CSS) =>
  `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escapeHtml(title)}</title>\n<style>${css}</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`

/** Turns a document, given as HTML, into another format. */
export async function fromHtml(html: string, to: string, name: string): Promise<Blob> {
  const root = tidy(html)
  const title = root.querySelector('h1')?.textContent?.trim() || stem(name)
  switch (to) {
    case 'html': return new Blob([htmlPage(root.innerHTML, title)], { type: 'text/html' })
    case 'md': return new Blob([await toMarkdown(root)], { type: 'text/markdown' })
    case 'txt': return new Blob([toText(root)], { type: 'text/plain' })
    case 'docx': return (await import('./docx-write')).toDocx(root, title)
    case 'epub': return (await import('./epub-write')).toEpub(root, title)
  }
  throw new Error(`no writer for .${to}`)
}

async function toMarkdown(root: HTMLElement): Promise<string> {
  const [{ default: Turndown }, { gfm }] = await Promise.all([import('turndown'), import('turndown-plugin-gfm')])
  const service = new Turndown({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' })
  service.use(gfm)
  // Markdown tables need a heading row and one line per cell
  for (const table of root.querySelectorAll('table')) {
    if (table.querySelector('table, ul, ol, pre') || !table.rows.length) continue
    for (const c of table.querySelectorAll('td, th')) {
      const blocks = [...c.children].filter((x) => /^(P|DIV)$/.test(x.tagName))
      blocks.forEach((b, i) => b.replaceWith(...(i ? [document.createElement('br')] : []), ...b.childNodes))
    }
    if (table.querySelector('th')) continue
    for (const c of [...table.rows[0].cells]) {
      const th = document.createElement('th')
      th.append(...c.childNodes)
      c.replaceWith(th)
    }
  }
  return service.turndown(root).trim() + '\n'
}

const BLOCK = new Set('P DIV H1 H2 H3 H4 H5 H6 UL OL LI TABLE TR BLOCKQUOTE PRE SECTION ARTICLE HEADER FOOTER FIGURE FIGCAPTION HR DL DT DD MAIN ASIDE NAV'.split(' '))

/** Plain text with a blank line between paragraphs, list marks, and tabs between table cells. */
export function toText(root: HTMLElement): string {
  let out = ''
  const breakTo = (n: number) => {
    out = out.replace(/[ \t]+$/, '')
    while (out && !out.endsWith('\n'.repeat(n))) out += '\n'
  }
  const walk = (n: Node, pre: boolean, depth: number) => {
    if (n.nodeType === Node.TEXT_NODE) {
      const t = pre ? n.textContent ?? '' : (n.textContent ?? '').replace(/\s+/g, ' ')
      out += !pre && (!out || /\s$/.test(out)) ? t.trimStart() : t
      return
    }
    if (!(n instanceof HTMLElement)) return
    const tag = n.tagName
    if (tag === 'BR') { out += '\n'; return }
    if (tag === 'IMG') { if (n.getAttribute('alt')) out += `[${n.getAttribute('alt')}]`; return }
    const inside = !!n.parentElement?.closest('li, td, th')
    const gap = inside || /^(LI|TR|DT|DD)$/.test(tag) ? 1 : 2
    // Text that starts a list item or cell stays on its line
    const opens = inside && !n.previousSibling?.textContent?.trim() && n.parentElement!.matches('li, td, th')
    const block = BLOCK.has(tag)
    if (block && !opens) breakTo(gap)
    if (tag === 'LI') {
      const list = n.parentElement
      out += '  '.repeat(Math.max(0, depth - 1)) + (list?.tagName === 'OL' ? `${(Number(list.getAttribute('start')) || 1) + [...list.children].indexOf(n)}. ` : '- ')
    }
    if (tag === 'HR') out += '---'
    if (/^T[DH]$/.test(tag) && n.previousElementSibling) out = out.replace(/\s+$/, '') + '\t'
    for (const c of n.childNodes) walk(c, pre || tag === 'PRE', depth + (tag === 'UL' || tag === 'OL' ? 1 : 0))
    if (block) breakTo(gap)
  }
  walk(root, false, 0)
  return out.trim() + '\n'
}
