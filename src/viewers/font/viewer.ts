import type { Mount } from '../../core/types'
import { h } from '../../ui/dom'
import './font.css'

let seq = 0

export const mount: Mount = async (ctx) => {
  const family = `preview-${++seq}`
  const face = new FontFace(family, await ctx.file.arrayBuffer())
  await face.load()
  document.fonts.add(face)
  ctx.onClose(() => document.fonts.delete(face))

  const samples = [72, 48, 32, 24, 18, 14].map((px) => h('p', { style: { fontSize: `${px}px` } }))
  const input = ctx.toolbar.input('Type a sample')
  const fill = () => { for (const p of samples) p.textContent = input.value || 'The five boxing wizards jump quickly 0123456789' }
  input.oninput = fill
  fill()

  // Draw each character in this font over two different fallbacks. Same result means the font has it.
  const g = h<HTMLCanvasElement>('canvas').getContext('2d')!
  const width = (c: string, fallback: string) => { g.font = `40px "${family}", ${fallback}`; return g.measureText(c).width }
  const has = (c: string) => width(c, 'monospace') === width(c, 'serif') && width(c, 'serif') === width(c, 'sans-serif')
  const chars: string[] = []
  for (const [a, b] of [[0x21, 0x7e], [0xa1, 0x17f], [0x370, 0x3ff], [0x400, 0x45f], [0x5d0, 0x5ea], [0x621, 0x64a], [0x904, 0x939], [0x2010, 0x2044], [0x20a0, 0x20bf], [0x2190, 0x21ff], [0x3041, 0x3096]]) {
    for (let c = a; c <= b; c++) { const s = String.fromCodePoint(c); if (has(s)) chars.push(s) }
  }
  ctx.root.append(h('div.font', { style: { fontFamily: `"${family}"` } },
    h('div.font-lines', null, samples),
    h('div.font-chars', null, chars.map((c) => h('span', { title: `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}` }, c)))))
}
