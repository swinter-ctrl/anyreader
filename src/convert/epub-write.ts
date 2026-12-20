import { escapeHtml } from '../viewers/richtext/escape'
import { makeZip } from './files'

/** EPUB 3 with a contents page. A chapter starts at each of the biggest headings that repeat. */
export async function toEpub(root: HTMLElement, title: string): Promise<Blob> {
  const pictures: { path: string; type: string; data: Blob }[] = []
  for (const img of root.querySelectorAll('img')) {
    const data = await fetch(img.src).then((r) => r.blob()).catch(() => null)
    if (!data || !/^image\//.test(data.type)) { img.remove(); continue }
    const ext = { 'image/jpeg': 'jpg', 'image/svg+xml': 'svg' }[data.type] ?? data.type.slice(6).replace(/\W/g, '')
    const path = `images/${pictures.length + 1}.${ext}`
    pictures.push({ path, type: data.type, data })
    const alt = img.alt
    img.setAttribute('src', path)
    img.setAttribute('alt', alt)
  }

  // Look inside wrappers that hold the whole text
  let body: Element = root
  while (body.children.length === 1 && /^(DIV|SECTION|ARTICLE|MAIN)$/.test(body.children[0].tagName)) body = body.children[0]
  const level = ['H1', 'H2', 'H3'].find((t) => [...body.children].filter((c) => c.tagName === t).length > 1)
  const chapters: { name: string; nodes: Node[] }[] = [{ name: title, nodes: [] }]
  for (const n of [...body.childNodes]) {
    const starts = !!level && (n as Element).tagName === level
    if (starts && chapters.at(-1)!.nodes.some((x) => x.textContent?.trim())) chapters.push({ name: '', nodes: [] })
    const c = chapters.at(-1)!
    if (starts) c.name = n.textContent?.trim() || `Part ${chapters.length}`
    c.nodes.push(n)
  }

  const xml = new XMLSerializer()
  const page = (name: string, inner: string) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><title>${escapeHtml(name)}</title><link rel="stylesheet" href="style.css"/></head>
<body>${inner}</body>
</html>`
  const files = chapters.map((c, i) => {
    const section = document.createElement('section')
    section.append(...c.nodes)
    // Characters that XML forbids would make the whole chapter unreadable
    return { id: `c${i + 1}`, path: `c${i + 1}.xhtml`, name: c.name, text: page(c.name, xml.serializeToString(section).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')) }
  })
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:${crypto.randomUUID()}</dc:identifier><dc:title>${escapeHtml(title)}</dc:title><dc:language>und</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+/, '')}</meta></metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/>
${files.map((f) => `<item id="${f.id}" href="${f.path}" media-type="application/xhtml+xml"/>`).join('\n')}
${pictures.map((p, i) => `<item id="p${i + 1}" href="${p.path}" media-type="${p.type}"/>`).join('\n')}</manifest>
<spine>${files.map((f) => `<itemref idref="${f.id}"/>`).join('')}</spine>
</package>`
  const nav = page('Contents', `<nav epub:type="toc"><h1>Contents</h1><ol>${files.map((f) => `<li><a href="${f.path}">${escapeHtml(f.name)}</a></li>`).join('')}</ol></nav>`)
  const container = '<?xml version="1.0"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
  const css = 'img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid;padding:.3em}pre{white-space:pre-wrap}'
  const text = (path: string, s: string) => ({ path, data: new Blob([s]) })
  const zip = await makeZip([
    { path: 'mimetype', data: new Blob(['application/epub+zip']), stored: true }, // must come first, uncompressed
    text('META-INF/container.xml', container), text('OEBPS/content.opf', opf), text('OEBPS/nav.xhtml', nav), text('OEBPS/style.css', css),
    ...files.map((f) => text(`OEBPS/${f.path}`, f.text)),
    ...pictures.map((p) => ({ path: `OEBPS/${p.path}`, data: p.data })),
  ])
  return new Blob([zip], { type: 'application/epub+zip' })
}
