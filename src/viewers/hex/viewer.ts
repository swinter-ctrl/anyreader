import type { Mount } from '../../core/types'
import { sniff } from '../../core/detect'
import { formatBytes } from '../../core/names'
import { h } from '../../ui/dom'
import './hex.css'

const ROW = 22, WIDTH = 16, MAX_HEIGHT = 12_000_000

/** Reads only the visible slice, so size does not matter. */
export const mount: Mount = async (ctx) => {
  const { size } = ctx.file
  const rows = Math.ceil(size / WIDTH)
  const height = Math.min(rows * ROW, MAX_HEIGHT)
  const pre = h('pre.hex-text')
  const scroll = h('div.hex', { tabindex: 0 }, h('div.hex-body', { style: { height: `${height}px` } }, pre))
  ctx.root.append(scroll)
  const type = sniff(new Uint8Array(await ctx.file.slice(0, 4096).arrayBuffer()))
  ctx.toolbar.text([formatBytes(size), type === 'ole' ? 'old Office or Windows file' : type && `${type.toUpperCase()} content`].filter(Boolean).join(', '))
  const jump = ctx.toolbar.input('Go to offset, e.g. 0x1f0')
  jump.onchange = () => {
    const at = Number(jump.value)
    if (at >= 0 && at < size) scroll.scrollTop = (Math.floor(at / WIDTH) / rows) * height
  }

  let ticket = 0
  async function render() {
    const mine = ++ticket
    const visible = Math.ceil(scroll.clientHeight / ROW) + 1
    const travel = height - scroll.clientHeight
    const first = rows * ROW > MAX_HEIGHT ? Math.floor((scroll.scrollTop / travel) * (rows - visible + 1)) : Math.floor(scroll.scrollTop / ROW)
    const start = Math.max(0, first) * WIDTH
    const b = new Uint8Array(await ctx.file.slice(start, start + visible * WIDTH).arrayBuffer())
    if (mine !== ticket) return
    let out = ''
    for (let i = 0; i < b.length; i += WIDTH) {
      const line = b.subarray(i, i + WIDTH)
      const hex = Array.from(line, (x, k) => x.toString(16).padStart(2, '0') + (k === 7 ? ' ' : '')).join(' ').padEnd(WIDTH * 3)
      out += `${(start + i).toString(16).padStart(8, '0')}  ${hex}  ${Array.from(line, (x) => (x > 31 && x < 127 ? String.fromCharCode(x) : '·')).join('')}\n`
    }
    pre.textContent = out
    pre.style.transform = `translateY(${scroll.scrollTop - (rows * ROW > MAX_HEIGHT ? 0 : scroll.scrollTop % ROW)}px)`
  }
  scroll.addEventListener('scroll', () => void render(), { passive: true })
  const ro = new ResizeObserver(() => void render())
  ro.observe(scroll)
  ctx.onClose(() => ro.disconnect())
  scroll.focus({ preventScroll: true })
}
