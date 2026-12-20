import { highlight } from '../../core/highlight'
import { formatBytes } from '../../core/names'
import { load, save } from '../../core/store'
import { decodeText } from '../../core/text'
import type { Mount } from '../../core/types'
import { h } from '../../ui/dom'
import './text.css'

const FIRST_READ = 2 * 1024 * 1024
const HIGHLIGHT_LIMIT = 500_000

export const mount: Mount = async (ctx) => {
  let wrap = load('text:wrap', false)
  let pretty = false
  let { text, encoding } = decodeText(new Uint8Array(await ctx.file.slice(0, FIRST_READ).arrayBuffer()), ctx.file.size > FIRST_READ)

  const label = ctx.toolbar.text()
  const gutter = h('pre.code-lines', { 'aria-hidden': 'true' })
  const code = h('code')
  const box = h('div.code', null, gutter, h('pre.code-text', { tabindex: 0 }, code))
  ctx.root.append(box)

  if (['json', 'geojson', 'webmanifest', 'har', 'gltf', 'ipynb'].includes(ctx.ext) && ctx.file.size <= FIRST_READ) {
    const b = ctx.toolbar.button('code', 'Format JSON', () => { pretty = !pretty; b.setActive(pretty); render() })
    // A long file on one line is unreadable as it is
    pretty = !text.trim().includes('\n')
    b.setActive(pretty)
  }
  const w = ctx.toolbar.button('wrap', 'Wrap long lines (W)', toggleWrap)
  ctx.onKey((e) => { if (e.key === 'w') { toggleWrap(); return true } })
  function toggleWrap() { wrap = !wrap; save('text:wrap', wrap); applyWrap() }
  function applyWrap() { box.classList.toggle('wrap', wrap); w.setActive(wrap) }

  if (ctx.file.size > FIRST_READ) {
    const more = h('div.code-more', null, `Showing the first ${formatBytes(FIRST_READ)} of ${formatBytes(ctx.file.size)}.`,
      h('button', { type: 'button', onclick: async () => {
        more.replaceChildren('Loading…')
        ;({ text, encoding } = decodeText(new Uint8Array(await ctx.file.arrayBuffer())))
        render()
        more.remove()
      } }, 'Load all'))
    ctx.root.prepend(more)
  }

  function render() {
    let shown = text
    if (pretty) try { shown = JSON.stringify(JSON.parse(text), null, 2) } catch { /* not valid JSON: show it as it is */ }
    const html = shown.length <= HIGHLIGHT_LIMIT ? highlight(shown, ctx.ext) : null
    if (html === null) code.textContent = shown
    else code.innerHTML = html
    let lines = 1
    for (let i = shown.indexOf('\n'); i >= 0; i = shown.indexOf('\n', i + 1)) lines++
    if (shown.endsWith('\n')) lines--
    gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n')
    label.textContent = `${lines.toLocaleString()} lines, ${encoding}`
  }
  applyWrap()
  render()
}
