import { renderAsync } from 'docx-preview'
import type { Mount } from '../../core/types'
import { h } from '../../ui/dom'
import './docx.css'

export const mount: Mount = async (ctx) => {
  const styles = h('div')
  const pages = h('div.docx-pages')
  ctx.root.append(styles, pages)
  await renderAsync(ctx.file, pages, styles, {
    useBase64URL: true, experimental: true, renderComments: false, renderChanges: false, ignoreLastRenderedPageBreak: false,
  })
  // Link targets come from the file, so only let web and mail links through
  for (const a of pages.querySelectorAll('a')) {
    const href = a.getAttribute('href') ?? ''
    if (href.startsWith('#')) {
      a.onclick = (e) => { e.preventDefault(); pages.querySelector(`[id="${CSS.escape(href.slice(1))}"]`)?.scrollIntoView() }
    } else if (/^(https?:|mailto:)/i.test(href)) { a.target = '_blank'; a.rel = 'noopener noreferrer' }
    else a.removeAttribute('href')
  }
  let zoom = 1
  const label = ctx.toolbar.text('100%')
  const set = (z: number) => { zoom = Math.min(3, Math.max(0.3, z)); pages.style.zoom = String(zoom); label.textContent = `${Math.round(zoom * 100)}%` }
  ctx.toolbar.button('zoomOut', 'Zoom out (-)', () => set(zoom / 1.15))
  ctx.toolbar.button('zoomIn', 'Zoom in (+)', () => set(zoom * 1.15))
  ctx.onKey((e) => {
    if (e.key === '+' || e.key === '=') { set(zoom * 1.15); return true }
    if (e.key === '-') { set(zoom / 1.15); return true }
    if (e.key === '0') { set(1); return true }
  })
  // Fit the page on narrow screens
  const page = pages.querySelector<HTMLElement>('section')
  if (page && page.offsetWidth + 24 > ctx.root.clientWidth) set((ctx.root.clientWidth - 24) / page.offsetWidth)
}
