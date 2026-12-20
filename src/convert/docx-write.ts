import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, HeadingLevel, ImageRun, LevelFormat, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType,
  type IParagraphOptions, type IRunOptions, type ParagraphChild,
} from 'docx'
import { drawPicture, encodeCanvas, loadPicture } from './pictures'

type Style = Pick<IRunOptions, 'bold' | 'italics' | 'strike' | 'superScript' | 'subScript' | 'font' | 'color' | 'underline'>
const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6]
const MONO = 'Consolas'
const INLINE: Record<string, Style> = {
  B: { bold: true }, STRONG: { bold: true }, DT: { bold: true }, I: { italics: true }, EM: { italics: true }, CITE: { italics: true }, U: { underline: {} }, INS: { underline: {} },
  S: { strike: true }, DEL: { strike: true }, STRIKE: { strike: true }, SUP: { superScript: true }, SUB: { subScript: true }, CODE: { font: MONO }, KBD: { font: MONO }, SAMP: { font: MONO },
}
const BLOCKS = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,table,blockquote,pre,section,article,header,footer,figure,figcaption,hr,dl,dt,dd,main,aside,nav'

/** Where a list item is. `fresh` turns false once its mark is drawn. */
interface Item { reference: string; level: number; instance: number; fresh: boolean }

/** Writes headings, text styles, links, lists, tables, quotes, code and pictures as a Word file. */
export async function toDocx(root: HTMLElement, title: string): Promise<Blob> {
  let lists = 0

  async function inline(nodes: Iterable<Node>, style: Style, pre = false): Promise<ParagraphChild[]> {
    const out: ParagraphChild[] = []
    for (const n of nodes) {
      if (n.nodeType === Node.TEXT_NODE) {
        // Word refuses files with control characters
        const text = (n.textContent ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
        const lines = pre ? text.split('\n') : [text.replace(/\s+/g, ' ')]
        lines.forEach((t, i) => { if (t || i) out.push(new TextRun({ ...style, text: t, break: i ? 1 : undefined })) })
      } else if (n instanceof HTMLImageElement) {
        const p = await picture(n)
        if (p) out.push(p)
      } else if (n instanceof HTMLElement) {
        const href = n.tagName === 'A' && n.getAttribute('href')
        if (n.tagName === 'BR') out.push(new TextRun({ break: 1 }))
        else if (href) out.push(new ExternalHyperlink({ link: href, children: await inline(n.childNodes, { ...style, color: '0563C1', underline: {} }, pre) }))
        else out.push(...(await inline(n.childNodes, { ...style, ...INLINE[n.tagName] }, pre)))
      }
    }
    return out
  }

  async function blocks(parent: Node, base: IParagraphOptions, style: Style, item?: Item): Promise<(Paragraph | Table)[]> {
    const out: (Paragraph | Table)[] = []
    let loose: Node[] = []
    const flush = async () => {
      const nodes = loose
      loose = []
      if (!nodes.some((n) => n.textContent?.trim() || n instanceof HTMLImageElement || (n instanceof Element && n.querySelector('img')))) return
      const place: IParagraphOptions = !item ? {} : item.fresh
        ? { numbering: { reference: item.reference, level: Math.min(item.level, 8), instance: item.instance } }
        : { indent: { left: 720 * (item.level + 1) } }
      if (item) item.fresh = false
      out.push(new Paragraph({ ...base, ...place, children: await inline(nodes, style) }))
    }
    for (const n of parent.childNodes) {
      if (!(n instanceof HTMLElement) || !(n.matches(BLOCKS) || n.querySelector(BLOCKS))) { loose.push(n); continue }
      await flush()
      const tag = n.tagName
      const align = { center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED }[n.style.textAlign || n.getAttribute('align') || '']
      const own: IParagraphOptions = align ? { ...base, alignment: align } : base
      const heading = /^H([1-6])$/.exec(tag)
      if (heading) out.push(new Paragraph({ ...own, heading: HEADINGS[Number(heading[1]) - 1], children: await inline(n.childNodes, style) }))
      else if (tag === 'UL' || tag === 'OL') {
        const level = item ? item.level + 1 : 0
        const instance = ++lists
        for (const li of n.children) out.push(...(await blocks(li, base, style, { reference: tag === 'OL' ? 'numbers' : 'bullets', level, instance, fresh: true })))
      } else if (tag === 'TABLE') {
        const t = await table(n as HTMLTableElement, style)
        if (t) out.push(t, new Paragraph({}))
      } else if (tag === 'PRE') out.push(new Paragraph({ ...own, shading: { fill: 'F2F2F2' }, children: await inline(n.childNodes, { ...style, font: MONO }, true) }))
      else if (tag === 'BLOCKQUOTE') {
        out.push(...(await blocks(n, { ...own, indent: { left: 480 }, border: { left: { style: BorderStyle.SINGLE, size: 12, space: 8, color: 'BBBBBB' } } }, style)))
      } else if (tag === 'HR') out.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 1, color: 'BBBBBB' } } }))
      else out.push(...(await blocks(n, own, { ...style, ...INLINE[tag] }, item)))
    }
    await flush()
    return out
  }

  async function table(t: HTMLTableElement, style: Style): Promise<Table | null> {
    const rows: TableRow[] = []
    for (const r of t.rows) {
      const cells: TableCell[] = []
      for (const c of r.cells) {
        const children = await blocks(c, {}, c.tagName === 'TH' ? { ...style, bold: true } : style)
        if (!(children.at(-1) instanceof Paragraph)) children.push(new Paragraph({})) // Word insists on one
        cells.push(new TableCell({
          columnSpan: c.colSpan > 1 ? c.colSpan : undefined, rowSpan: c.rowSpan > 1 ? c.rowSpan : undefined,
          margins: { top: 60, bottom: 60, left: 100, right: 100 }, children,
        }))
      }
      if (cells.length) rows.push(new TableRow({ children: cells, tableHeader: r.parentElement?.tagName === 'THEAD' || undefined }))
    }
    return rows.length ? new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }) : null
  }

  async function picture(img: HTMLImageElement): Promise<ImageRun | null> {
    try {
      const blob = await (await fetch(img.src)).blob()
      const p = await loadPicture(blob)
      try {
        const s = Math.min(Number(img.getAttribute('width')) || p.width, 600) / p.width
        const type = blob.type === 'image/jpeg' ? 'jpg' : 'png'
        const data = await (/^image\/(jpeg|png)$/.test(blob.type) ? blob : await encodeCanvas(drawPicture(p, { width: p.width, height: p.height }, false), 'png')).arrayBuffer()
        return new ImageRun({
          type, data, transformation: { width: Math.round(p.width * s), height: Math.round(p.height * s) },
          altText: img.alt ? { name: 'Picture', title: img.alt, description: img.alt } : undefined,
        })
      } finally { p.close() }
    } catch { return null }
  }

  const children = await blocks(root, {}, {})
  const levels = (bullet: boolean) => Array.from({ length: 9 }, (_, i) => ({
    level: i, format: bullet ? LevelFormat.BULLET : LevelFormat.DECIMAL, text: bullet ? ['•', '◦', '▪'][i % 3] : `%${i + 1}.`, alignment: AlignmentType.LEFT,
    style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } },
  }))
  return Packer.toBlob(new Document({
    title, creator: 'AnyReader',
    styles: { default: { document: { run: { font: 'Calibri', size: 22 }, paragraph: { spacing: { after: 140, line: 276 } } } } },
    numbering: { config: [{ reference: 'bullets', levels: levels(true) }, { reference: 'numbers', levels: levels(false) }] },
    sections: [{ children: children.length ? children : [new Paragraph({})] }],
  }))
}
