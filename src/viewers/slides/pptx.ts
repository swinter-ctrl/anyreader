import type { ArchiveReader } from '../../core/archive/types'
import { extOf, mimeOf } from '../../core/names'
import { readText } from '../../core/text'
import { h } from '../../ui/dom'

// Positions are in EMU, 914400 to the inch. Slides are drawn at 96 px per inch.
const px = (emu: string | null | undefined) => (Number(emu) || 0) / 9525

interface Rel { type: string; target: string }
type Colours = Record<string, string>

const all = (n: Element | Document, tag: string) => [...n.getElementsByTagName(tag)]
const first = (n: Element | Document | null | undefined, tag: string): Element | undefined => n?.getElementsByTagName(tag)[0]
const child = (n: Element | null | undefined, tag: string) => n && [...n.children].find((c) => c.tagName === tag)

export function resolvePath(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1)
  const out = base.split('/').slice(0, -1)
  for (const p of target.split('/')) p === '..' ? out.pop() : out.push(p)
  return out.join('/')
}

export class Pptx {
  width = 960
  height = 540
  slides: string[] = []
  private zip: ArchiveReader
  private url: (b: Blob) => string
  private docs = new Map<string, Promise<Document | null>>()
  private images = new Map<string, Promise<string>>()
  private constructor(zip: ArchiveReader, url: (b: Blob) => string) { this.zip = zip; this.url = url }

  static async open(zip: ArchiveReader, url: (b: Blob) => string) {
    const p = new Pptx(zip, url)
    const doc = await p.xml('ppt/presentation.xml')
    if (!doc) throw new Error('presentation.xml is missing')
    const size = first(doc, 'p:sldSz')
    if (size) { p.width = px(size.getAttribute('cx')); p.height = px(size.getAttribute('cy')) }
    const rels = await p.rels('ppt/presentation.xml')
    p.slides = all(doc, 'p:sldId').map((s) => rels.get(s.getAttribute('r:id') ?? '')?.target).filter((t) => t !== undefined)
    return p
  }

  private xml(path: string) {
    let d = this.docs.get(path)
    if (!d) {
      d = (async () => {
        const e = this.zip.entries.find((x) => x.path === path)
        return e ? new DOMParser().parseFromString(await readText(await this.zip.read(e)), 'application/xml') : null
      })()
      this.docs.set(path, d)
    }
    return d
  }
  private async rels(path: string) {
    const cut = path.lastIndexOf('/')
    const doc = await this.xml(`${path.slice(0, cut)}/_rels/${path.slice(cut + 1)}.rels`)
    return new Map<string, Rel>((doc ? all(doc, 'Relationship') : []).map((r) => {
      const target = r.getAttribute('Target') ?? ''
      return [r.getAttribute('Id') ?? '', { type: (r.getAttribute('Type') ?? '').split('/').pop()!, target: r.getAttribute('TargetMode') === 'External' ? target : resolvePath(path, target) }]
    }))
  }
  private image(path: string) {
    let u = this.images.get(path)
    if (!u) {
      u = (async () => {
        const e = this.zip.entries.find((x) => x.path === path)
        return e ? this.url(new Blob([await this.zip.read(e)], { type: mimeOf(extOf(path)) })) : ''
      })()
      this.images.set(path, u)
    }
    return u
  }

  async render(index: number): Promise<HTMLElement> {
    const path = this.slides[index]
    const slide = await this.xml(path)
    const el = h('div.slide', { style: { width: `${this.width}px`, height: `${this.height}px` } })
    if (!slide) return el
    // A slide inherits from its layout, which inherits from a master, which picks the theme.
    const chain: { path: string; doc: Document }[] = [{ path, doc: slide }]
    for (const type of ['slideLayout', 'slideMaster', 'theme']) {
      const next = [...(await this.rels(chain.at(-1)!.path)).values()].find((r) => r.type === type)
      const doc = next && (await this.xml(next.target))
      if (doc) chain.push({ path: next.target, doc })
    }
    const theme = chain.find((c) => c.path.includes('/theme/'))?.doc
    const colours: Colours = {}
    for (const c of first(theme, 'a:clrScheme')?.children ?? []) {
      const v = c.firstElementChild
      colours[c.tagName.slice(2)] = `#${v?.getAttribute('val')?.length === 6 ? v.getAttribute('val') : v?.getAttribute('lastClr') ?? '000000'}`
    }
    Object.assign(colours, { tx1: colours.dk1, tx2: colours.dk2, bg1: colours.lt1, bg2: colours.lt2 })
    const font = first(first(theme, 'a:minorFont'), 'a:latin')?.getAttribute('typeface')
    if (font) el.style.fontFamily = `"${font.replaceAll('"', '')}", Calibri, Carlito, sans-serif`
    el.style.color = colours.tx1 ?? '#000'

    const layers = chain.filter((c) => !c.path.includes('/theme/'))
    for (const { path: p, doc } of layers) {
      const bg = first(doc, 'p:bg')
      if (!bg) continue
      const blip = first(bg, 'a:blip')?.getAttribute('r:embed')
      const pic = blip && (await this.rels(p)).get(blip)
      if (pic) Object.assign(el.style, { backgroundImage: `url(${await this.image(pic.target)})`, backgroundSize: 'cover' })
      else el.style.backgroundColor = colourOf(bg, colours) ?? ''
      break
    }
    // Master and layout artwork first, the slide on top. Their placeholders are only prompts, so skip them.
    for (const layer of [...layers].reverse()) {
      const tree = first(layer.doc, 'p:spTree')
      if (tree) await this.shapes(tree, el, layer, layers, colours)
    }
    return el
  }

  private async shapes(tree: Element, into: HTMLElement, layer: { path: string; doc: Document }, layers: { doc: Document }[], colours: Colours) {
    const own = layer.doc === layers[0].doc
    for (const s of tree.children) {
      if (s.tagName === 'p:grpSp') {
        const x = first(child(s, 'p:grpSpPr'), 'a:xfrm')
        const g = h('div.slide-group')
        if (x) {
          const b = box(x), off = child(x, 'a:chOff'), ext = child(x, 'a:chExt')
          const sx = b.w / (px(ext?.getAttribute('cx')) || b.w || 1), sy = b.h / (px(ext?.getAttribute('cy')) || b.h || 1)
          g.style.transform = `translate(${b.x}px, ${b.y}px) scale(${sx}, ${sy}) translate(${-px(off?.getAttribute('x'))}px, ${-px(off?.getAttribute('y'))}px)`
        }
        into.append(g)
        await this.shapes(s, g, layer, layers, colours)
        continue
      }
      if (!['p:sp', 'p:pic', 'p:graphicFrame', 'p:cxnSp'].includes(s.tagName)) continue
      const ph = first(s, 'p:ph')
      if (ph && !own) continue
      const inherited = ph ? layers.slice(1).map((l) => findPlaceholder(l.doc, ph)).filter((x) => !!x) : []
      const xfrm = child(child(s, 'p:spPr'), 'a:xfrm') ?? child(s, 'p:xfrm') ?? inherited.map((i) => child(child(i, 'p:spPr'), 'a:xfrm')).find((x) => !!x)
      if (!xfrm) continue
      const b = box(xfrm)
      const el = h('div.slide-shape', { style: { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px`, transform: b.turn } })

      const look = child(s, 'p:spPr')
      const geometry = first(look, 'a:prstGeom')?.getAttribute('prst')
      if (geometry === 'ellipse') el.style.borderRadius = '50%'
      if (geometry === 'roundRect') el.style.borderRadius = `${Math.min(b.w, b.h) * 0.16}px`
      const solid = child(look, 'a:solidFill') ?? child(child(look, 'a:gradFill'), 'a:gsLst')
      if (solid) el.style.background = colourOf(solid, colours) ?? ''
      else if (!child(look, 'a:noFill')) { const ref = child(child(s, 'p:style'), 'a:fillRef'); if (ref && ref.getAttribute('idx') !== '0') el.style.background = colourOf(ref, colours) ?? '' }
      const line = child(look, 'a:ln'), lineFill = child(line, 'a:solidFill')
      if (lineFill || s.tagName === 'p:cxnSp') {
        const w = Math.max(1, px(line?.getAttribute('w') ?? '9525')), c = (lineFill && colourOf(lineFill, colours)) ?? colours.tx1
        if (s.tagName === 'p:cxnSp' || geometry === 'line') el.style[b.h < b.w ? 'borderTop' : 'borderLeft'] = `${w}px solid ${c}`
        else Object.assign(el.style, { outline: `${w}px solid ${c}`, outlineOffset: `${-w / 2}px` })
      }

      const embed = first(s, 'a:blip')?.getAttribute('r:embed')
      const rel = embed && (await this.rels(layer.path)).get(embed)
      if (rel) {
        const crop = first(s, 'a:srcRect'), side = (k: string) => (Number(crop?.getAttribute(k)) || 0) / 100000
        const [l, t, r, d] = ['l', 't', 'r', 'b'].map(side)
        const w = 100 / (1 - l - r || 1), ht = 100 / (1 - t - d || 1)
        el.append(h('img', { src: await this.image(rel.target), alt: first(s, 'p:cNvPr')?.getAttribute('descr') ?? '', style: { width: `${w}%`, height: `${ht}%`, left: `${-l * w}%`, top: `${-t * ht}%` } }))
        el.style.overflow = 'hidden'
      }
      const table = first(s, 'a:tbl')
      if (table) el.append(renderTable(table, colours))
      else if (s.tagName === 'p:graphicFrame') el.append(h('p.slide-missing', null, 'Chart or diagram not shown'))
      const body = child(s, 'p:txBody')
      if (body) el.append(renderText(body, inherited, ph, layers.at(-1)!.doc, colours))
      into.append(el)
    }
  }
}

function box(x: Element) {
  const off = child(x, 'a:off'), ext = child(x, 'a:ext')
  const turn = [Number(x.getAttribute('rot')) && `rotate(${Number(x.getAttribute('rot')) / 60000}deg)`, x.getAttribute('flipH') === '1' && !x.parentElement?.parentElement?.querySelector('txBody') && 'scaleX(-1)'].filter(Boolean).join(' ')
  return { x: px(off?.getAttribute('x')), y: px(off?.getAttribute('y')), w: px(ext?.getAttribute('cx')), h: px(ext?.getAttribute('cy')), turn }
}

function findPlaceholder(doc: Document, ph: Element) {
  const idx = ph.getAttribute('idx'), type = ph.getAttribute('type') ?? 'body'
  const same = (t: string) => t === type || (t === 'title' && type === 'ctrTitle') || (t === 'body' && type === 'subTitle')
  const found = all(doc, 'p:ph')
  return (found.find((p) => idx && p.getAttribute('idx') === idx) ?? found.find((p) => same(p.getAttribute('type') ?? 'body')))?.closest('sp') ?? undefined
}

/** First colour found inside a fill, with the common brightness changes applied. */
export function colourOf(n: Element, colours: Colours): string | undefined {
  const c = first(n, 'a:srgbClr') ?? first(n, 'a:schemeClr') ?? first(n, 'a:sysClr')
  if (!c) return
  const v = c.getAttribute('val') ?? ''
  const base = c.tagName === 'a:srgbClr' ? `#${v}` : c.tagName === 'a:sysClr' ? `#${c.getAttribute('lastClr') ?? '000000'}` : colours[v]
  if (!base) return
  const mod = (k: string) => { const x = child(c, k)?.getAttribute('val'); return x ? Number(x) / 100000 : undefined }
  const lum = mod('a:lumMod') ?? mod('a:shade') ?? 1, off = mod('a:lumOff') ?? 0, alpha = mod('a:alpha') ?? 1
  const rgb = [1, 3, 5].map((i) => Math.round(Math.min(255, parseInt(base.slice(i, i + 2), 16) * lum + 255 * off)))
  return `rgb(${rgb.join(' ')} / ${alpha})`
}

function renderTable(t: Element, colours: Colours) {
  const cols = all(t, 'a:gridCol').map((c) => px(c.getAttribute('w')))
  return h('table.slide-table', null,
    h('colgroup', null, cols.map((w) => h('col', { style: { width: `${w}px` } }))),
    all(t, 'a:tr').map((r) => h('tr', { style: { height: `${px(r.getAttribute('h'))}px` } }, all(r, 'a:tc').filter((c) => c.getAttribute('hMerge') !== '1' && c.getAttribute('vMerge') !== '1').map((c) => {
      const fill = child(child(c, 'a:tcPr'), 'a:solidFill'), body = child(c, 'a:txBody')
      return h('td', { colspan: c.getAttribute('gridSpan'), rowspan: c.getAttribute('rowSpan'), style: { background: (fill && colourOf(fill, colours)) ?? '' } }, body ? renderText(body, [], undefined, null, colours) : null)
    }))))
}

function renderText(body: Element, inherited: Element[], ph: Element | undefined, master: Document | null, colours: Colours) {
  const type = ph?.getAttribute('type') ?? (ph ? 'body' : '')
  const title = /title/i.test(type)
  const masterStyle = ph && master ? first(master, title ? 'p:titleStyle' : 'p:bodyStyle') : undefined
  const bodies = [body, ...inherited.map((i) => child(i, 'p:txBody'))]
  const bodyAttr = (k: string) => bodies.map((b) => child(b, 'a:bodyPr')?.getAttribute(k)).find((v) => !!v)
  const anchor = bodyAttr('anchor')
  const shrink = Number(first(child(body, 'a:bodyPr'), 'a:normAutofit')?.getAttribute('fontScale') ?? 100000) / 100000
  const inset = (k: string, d: number) => `${bodyAttr(k) ? px(bodyAttr(k)) : d}px`

  const paragraphs = all(body, 'a:p').map((p) => {
    const own = child(p, 'a:pPr'), level = Number(own?.getAttribute('lvl')) || 0
    // Nearest setting wins: paragraph, shape, layout, master
    const props = [own, ...bodies.map((b) => child(child(b, 'a:lstStyle'), `a:lvl${level + 1}pPr`)), child(masterStyle, `a:lvl${level + 1}pPr`)].filter((x) => !!x)
    const attr = (k: string) => props.map((x) => x.getAttribute(k)).find((v) => v !== null)
    const defaults = props.map((x) => child(x, 'a:defRPr')).filter((x) => !!x)
    const el = h('p', { style: { textAlign: { ctr: 'center', r: 'right', just: 'justify' }[attr('algn') ?? ''] ?? 'left', marginLeft: `${px(attr('marL'))}px`, textIndent: `${px(attr('indent'))}px` } })
    const mark = props.map((x) => child(x, 'a:buChar') ?? child(x, 'a:buNone') ?? child(x, 'a:buAutoNum')).find((x) => !!x)
    const runs = [...p.children].filter((r) => ['a:r', 'a:br', 'a:fld'].includes(r.tagName))
    let size = 18
    for (const r of runs) {
      if (r.tagName === 'a:br') { el.append(h('br')); continue }
      const chain = [child(r, 'a:rPr'), ...defaults].filter((x) => !!x)
      const get = (k: string) => chain.map((x) => x.getAttribute(k)).find((v) => v !== null)
      const fill = chain.map((x) => child(x, 'a:solidFill')).find((x) => !!x)
      size = (Number(get('sz') ?? 1800) / 100) * shrink
      const face = chain.map((x) => child(x, 'a:latin')?.getAttribute('typeface')).find((f) => f && !f.startsWith('+'))
      el.append(h('span', { style: {
        fontSize: `${size}pt`, color: (fill && colourOf(fill, colours)) ?? '', fontWeight: get('b') === '1' ? '700' : '', fontStyle: get('i') === '1' ? 'italic' : '',
        textDecoration: get('u') && get('u') !== 'none' ? 'underline' : '', fontFamily: face ? `"${face.replaceAll('"', '')}", sans-serif` : '',
      } }, first(r, 'a:t')?.textContent ?? ''))
    }
    if (!runs.length) el.append(h('br'))
    else if (mark?.tagName === 'a:buChar') el.prepend(h('span', { style: { fontSize: `${size}pt` } }, '•\u2002'))
    return el
  })
  return h('div.slide-text', { style: {
    justifyContent: { ctr: 'center', b: 'flex-end' }[anchor ?? ''] ?? 'flex-start',
    padding: `${inset('tIns', 4.8)} ${inset('rIns', 9.6)} ${inset('bIns', 4.8)} ${inset('lIns', 9.6)}`,
  } }, paragraphs)
}
