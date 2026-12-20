import { escapeHtml } from './escape'

/** Converts the body of an OpenDocument text file: headings, paragraphs, lists, tables, links, bold and italic. */
export function odtToHtml(doc: Document): string {
  const styles = new Map<string, { b: boolean; i: boolean; u: boolean }>()
  for (const s of doc.getElementsByTagName('style:style')) {
    const t = s.getElementsByTagName('style:text-properties')[0]
    if (t) {
      styles.set(s.getAttribute('style:name') ?? '', {
        b: t.getAttribute('fo:font-weight') === 'bold', i: t.getAttribute('fo:font-style') === 'italic',
        u: !['none', null].includes(t.getAttribute('style:text-underline-style')),
      })
    }
  }
  const kids = (n: Node): string => [...n.childNodes].map(convert).join('')
  const wrap = (tag: string, n: Node) => `<${tag}>${kids(n)}</${tag}>`
  function convert(n: Node): string {
    if (n.nodeType === Node.TEXT_NODE) return escapeHtml(n.textContent ?? '')
    if (!(n instanceof Element)) return ''
    switch (n.tagName) {
      case 'text:h': return wrap(`h${Math.min(6, Number(n.getAttribute('text:outline-level')) || 1)}`, n)
      case 'text:p': return wrap('p', n)
      case 'text:list': return wrap('ul', n)
      case 'text:list-item': return wrap('li', n)
      case 'table:table': return wrap('table', n)
      case 'table:table-row': return wrap('tr', n)
      case 'table:table-cell': return wrap('td', n)
      case 'text:a': return `<a href="${escapeHtml(n.getAttribute('xlink:href') ?? '')}">${kids(n)}</a>`
      case 'text:line-break': return '<br>'
      case 'text:tab': return '\u2003'
      case 'text:s': return '\u00a0'.repeat(Number(n.getAttribute('text:c')) || 1)
      case 'text:span': {
        const s = styles.get(n.getAttribute('text:style-name') ?? '')
        let x = kids(n)
        if (s?.b) x = `<strong>${x}</strong>`
        if (s?.i) x = `<em>${x}</em>`
        if (s?.u) x = `<u>${x}</u>`
        return x
      }
      case 'text:tracked-changes': case 'office:annotation': case 'text:sequence-decls': return ''
      default: return kids(n)
    }
  }
  const body = doc.getElementsByTagName('office:text')[0]
  return body ? kids(body) : ''
}
