import { decodeImage } from '../../core/images'
import type { Mount } from '../../core/types'
import { clamp, h } from '../../ui/dom'
import './image.css'

export const mount: Mount = async (ctx) => {
  const image = await decodeImage(ctx.file, ctx.ext)
  const img = h<HTMLImageElement>('img', { alt: ctx.file.name, draggable: 'false' })
  const stage = h('div.img-stage', null, img)
  ctx.root.append(stage)

  let page = 0, scale = 1, x = 0, y = 0, turn = 0, flip = 1
  let fitted = true
  const label = ctx.toolbar.text()
  if (image.pages.length > 1) {
    ctx.toolbar.button('prev', 'Previous page (Page Up)', () => move(-1))
    ctx.toolbar.button('next', 'Next page (Page Down)', () => move(1))
  }
  ctx.toolbar.button('zoomOut', 'Zoom out (-)', () => zoomAt(1 / 1.25))
  ctx.toolbar.button('zoomIn', 'Zoom in (+)', () => zoomAt(1.25))
  ctx.toolbar.button('fullscreen', 'Fit to window (0)', fit)
  ctx.toolbar.button('actual', 'Actual size (1)', actual)
  ctx.toolbar.button('rotate', 'Rotate (R)', rotate)
  ctx.toolbar.button('flip', 'Flip (H)', mirror)

  function move(d: number) {
    const p = clamp(page + d, 0, image.pages.length - 1)
    if (p !== page) { page = p; void show() }
  }
  function rotate() { turn = (turn + 90) % 360; if (fitted) fit(); else draw() }
  function mirror() { flip *= -1; draw() }
  function actual() { fitted = false; scale = 1 / devicePixelRatio; x = y = 0; draw() }
  function fit() {
    const side = turn % 180 !== 0
    const w = side ? img.offsetHeight : img.offsetWidth, ht = side ? img.offsetWidth : img.offsetHeight
    // Photos are not blown up past their size. Icons and drawings are.
    const max = ctx.ext.startsWith('svg') ? Infinity : Math.max(1, 256 / Math.max(w, ht))
    scale = Math.min((stage.clientWidth - 32) / w, (stage.clientHeight - 32) / ht, max)
    x = y = 0
    fitted = true
    draw()
  }
  function draw() {
    img.style.transform = `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale * flip}, ${scale})`
    img.style.imageRendering = scale * devicePixelRatio >= 3 ? 'pixelated' : 'auto'
    label.textContent = [
      image.note, image.pages.length > 1 && `Page ${page + 1} of ${image.pages.length}`,
      `${img.offsetWidth} × ${img.offsetHeight}`, `${Math.round(scale * devicePixelRatio * 100)}%`,
    ].filter(Boolean).join(', ')
  }
  function zoomAt(f: number, cx = stage.clientWidth / 2, cy = stage.clientHeight / 2) {
    const next = clamp(scale * f, 0.01, 64)
    const dx = cx - stage.clientWidth / 2, dy = cy - stage.clientHeight / 2
    x = dx - ((dx - x) * next) / scale
    y = dy - ((dy - y) * next) / scale
    scale = next
    fitted = false
    draw()
  }
  async function show() {
    const mine = page
    const url = ctx.url(await image.pages[page]())
    if (mine !== page || ctx.signal.aborted) return
    img.src = url
    try { await img.decode() } catch { throw new Error('the browser could not decode it') }
    fit()
  }

  stage.addEventListener('wheel', (e) => {
    e.preventDefault()
    const r = stage.getBoundingClientRect()
    zoomAt(Math.exp(-e.deltaY / (e.ctrlKey ? 120 : 500)), e.clientX - r.left, e.clientY - r.top)
  }, { passive: false })
  stage.addEventListener('dblclick', () => (fitted ? actual() : fit()))

  // One pointer pans, two pinch
  const points = new Map<number, PointerEvent>()
  stage.addEventListener('pointerdown', (e) => { stage.setPointerCapture(e.pointerId); points.set(e.pointerId, e) })
  stage.addEventListener('pointermove', (e) => {
    const was = points.get(e.pointerId)
    if (!was) return
    const other = [...points.values()].find((p) => p.pointerId !== e.pointerId)
    if (other) {
      const r = stage.getBoundingClientRect()
      const dist = (a: PointerEvent) => Math.hypot(a.clientX - other.clientX, a.clientY - other.clientY) || 1
      zoomAt(dist(e) / dist(was), (e.clientX + other.clientX) / 2 - r.left, (e.clientY + other.clientY) / 2 - r.top)
    } else {
      x += e.clientX - was.clientX
      y += e.clientY - was.clientY
      fitted = false
      draw()
    }
    points.set(e.pointerId, e)
  })
  for (const type of ['pointerup', 'pointercancel'] as const) stage.addEventListener(type, (e) => void points.delete(e.pointerId))

  const pan = (dx: number, dy: number) => { x += dx; y += dy; fitted = false; draw() }
  const keys: Record<string, () => void> = {
    '+': () => zoomAt(1.25), '=': () => zoomAt(1.25), '-': () => zoomAt(1 / 1.25), 0: fit, 1: actual, r: rotate, h: mirror,
    PageDown: () => move(1), PageUp: () => move(-1),
    ArrowLeft: () => pan(60, 0), ArrowRight: () => pan(-60, 0), ArrowUp: () => pan(0, 60), ArrowDown: () => pan(0, -60),
  }
  ctx.onKey((e) => { keys[e.key]?.(); return e.key in keys })

  await show()
  const ro = new ResizeObserver(() => { if (fitted) fit() })
  ro.observe(stage)
  ctx.onClose(() => ro.disconnect())
}
