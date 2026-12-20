import type { PDFPageProxy } from 'pdfjs-dist'
import { escapeHtml } from '../../viewers/richtext/escape'

export interface Piece { str: string; x: number; y: number; width: number; size: number }

/** Joins the loose pieces of text on a page into lines and paragraphs. */
export function toParagraphs(pieces: Piece[]): { text: string; size: number }[] {
  const lines: { text: string; y: number; end: number; size: number }[] = []
  for (const p of pieces) {
    const line = lines.at(-1)
    if (line && Math.abs(line.y - p.y) < Math.max(2, p.size * 0.4) && p.x >= line.end - p.size * 2) {
      if (p.str && p.x - line.end > p.size * 0.18 && !/\s$/.test(line.text) && !/^\s/.test(p.str)) line.text += ' '
      line.text += p.str
      line.end = Math.max(line.end, p.x + p.width)
      if (p.str.trim()) line.size = Math.max(line.size, p.size)
    } else if (p.str.trim()) lines.push({ text: p.str, y: p.y, end: p.x + p.width, size: p.size })
  }
  const out: { text: string; size: number; y: number }[] = []
  for (const l of lines) {
    const text = l.text.replace(/\s+/g, ' ').trim()
    const last = out.at(-1)
    const gap = last ? last.y - l.y : 0
    const starts = /^([•▪◦*–-]|\d+[.)])\s/.test(text)
    if (last && !starts && Math.abs(last.size - l.size) < 1 && gap > 0 && gap < l.size * 1.7) {
      last.text = /[a-z]-$/.test(last.text) && /^[a-z]/.test(text) ? last.text.slice(0, -1) + text : `${last.text} ${text}`
      last.y = l.y
    } else out.push({ text, size: l.size, y: l.y })
  }
  return out
}

export async function pageHtml(page: PDFPageProxy): Promise<string> {
  const { items } = await page.getTextContent()
  const pieces = items.flatMap((i): Piece[] => ('str' in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width, size: Math.hypot(i.transform[2], i.transform[3]) || i.height || 10 }] : []))
  const paragraphs = toParagraphs(pieces)
  const weight = new Map<number, number>()
  for (const p of paragraphs) weight.set(Math.round(p.size), (weight.get(Math.round(p.size)) ?? 0) + p.text.length)
  const body = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10
  return paragraphs.map((p) => {
    const tag = p.text.length > 160 ? 'p' : p.size > body * 1.6 ? 'h1' : p.size > body * 1.25 ? 'h2' : 'p'
    return `<${tag}>${escapeHtml(p.text)}</${tag}>`
  }).join('\n')
}
