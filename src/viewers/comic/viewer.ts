import { openArchive } from '../../core/archive'
import { decodeImage } from '../../core/images'
import { baseName, extOf } from '../../core/names'
import { load, loadPosition, save, savePosition } from '../../core/store'
import { readText } from '../../core/text'
import { ReaderError, type Mount } from '../../core/types'
import { clamp, h } from '../../ui/dom'
import { buildSpreads, parseComicInfo, pickPages, type ComicInfo } from './pages'
import './comic.css'

type Mode = 'single' | 'double' | 'strip'
type Fit = 'page' | 'width' | 'actual'
interface Page { url: string; w: number; h: number; thumb: string }

/** Decoded pages kept in memory. */
const KEEP = 16

export const mount: Mount = async (ctx) => {
  const archive = await openArchive(ctx.file, ctx.askPassword)
  ctx.onClose(() => archive.close())
  const entries = pickPages(archive.entries)
  if (!entries.length) throw new ReaderError('There are no pages in this comic.', 'The archive opened, but it holds no images. Open it as an archive to see what is inside.')

  let info: ComicInfo | null = null
  const meta = archive.entries.find((e) => /^comicinfo\.xml$/i.test(baseName(e.path)))
  if (meta) try { info = parseComicInfo(await readText(await archive.read(meta))) } catch (e) { console.warn(e) }

  // ---- State
  const saved = loadPosition('comic', ctx.file, { page: 0, rtl: info?.rightToLeft ?? false })
  let page = clamp(saved.page, 0, entries.length - 1)
  let rtl = saved.rtl
  let mode = load<Mode>('comic:mode', 'single')
  let fit = load<Fit>('comic:fit', 'page')
  let zoom = 1
  const wide = new Set<number>()
  const sizes: ({ w: number; h: number } | undefined)[] = []
  let spreads = buildSpreads(entries.length, wide, mode === 'double')
  const spreadOf = (p: number) => spreads.findIndex((s) => s.includes(p))

  // ---- Page loading, with a small cache of decoded pages
  const cache = new Map<number, Promise<Page>>()
  const release = (p: Promise<Page>) => void p.then((x) => URL.revokeObjectURL(x.url), () => {})
  ctx.onClose(() => cache.forEach(release))

  function getPage(i: number): Promise<Page> {
    const hit = cache.get(i)
    if (hit) { cache.delete(i); cache.set(i, hit); return hit }
    const p = (async () => {
      const file = await archive.read(entries[i])
      const { pages } = await decodeImage(file, extOf(file.name))
      const url = URL.createObjectURL(await pages[0]())
      const img = new Image()
      img.src = url
      try { await img.decode() } catch { URL.revokeObjectURL(url); throw new Error('The image is damaged.') }
      const size = (sizes[i] = { w: img.naturalWidth || 800, h: img.naturalHeight || 1200 })
      if (size.w > size.h) wide.add(i)
      return { url, ...size, thumb: makeThumb(img) }
    })()
    cache.set(i, p)
    p.catch(() => cache.delete(i))
    for (const k of [...cache.keys()]) {
      if (cache.size <= KEEP) break
      // Never drop what is on screen or about to be
      if (Math.abs(k - page) <= 4 || k === i) continue
      release(cache.get(k)!)
      cache.delete(k)
    }
    return p
  }

  function makeThumb(img: HTMLImageElement) {
    const c = h<HTMLCanvasElement>('canvas')
    c.width = 160
    c.height = Math.round((160 * img.naturalHeight) / (img.naturalWidth || 1)) || 240
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/webp', 0.7)
  }

  // ---- Layout
  const stage = h('div.comic-stage', { tabindex: 0, 'aria-label': 'Page' })
  const thumbs = h('div.comic-thumbs', { hidden: true, 'aria-label': 'Pages' })
  const slider = h<HTMLInputElement>('input', { type: 'range', min: 1, max: entries.length, step: 1, 'aria-label': 'Page' })
  const infoPanel = h('aside.comic-info', { hidden: true })
  ctx.root.append(h('div.comic', null, thumbs, h('div.comic-main', null, stage, h('div.comic-foot', null, slider), infoPanel)))

  // ---- Toolbar
  const t = ctx.toolbar
  const count = t.text()
  const thumbsButton = t.button('sidebar', 'Pages (T)', toggleThumbs)
  t.gap()
  const modeButtons = {
    single: t.button('single', 'One page (1)', () => setMode('single')),
    double: t.button('spread', 'Two pages (2)', () => setMode('double')),
    strip: t.button('scroll', 'Long strip (3)', () => setMode('strip')),
  }
  const rtlButton = t.button('rtl', 'Right to left, for manga (M)', toggleRtl)
  t.gap()
  t.select<Fit>('Fit', [['page', 'Fit page'], ['width', 'Fit width'], ['actual', 'Actual size']], fit, (f) => {
    fit = f
    save('comic:fit', f)
    zoom = 1
    layout()
    stage.focus({ preventScroll: true })
  })
  t.button('zoomOut', 'Zoom out (-)', () => setZoom(zoom / 1.25))
  t.button('zoomIn', 'Zoom in (+)', () => setZoom(zoom * 1.25))
  if (info) t.button('info', 'About this comic (I)', toggleInfo)
  t.button('fullscreen', 'Full screen (F)', toggleFull)

  function toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void ctx.root.requestFullscreen?.().catch(() => {})
  }
  function toggleInfo() {
    if (!info) return
    infoPanel.hidden = !infoPanel.hidden
    infoPanel.replaceChildren(h('h2', null, info.title || ctx.file.name), h('p', null, info.summary),
      h('dl', null, info.facts.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)])))
  }
  function toggleRtl() { rtl = !rtl; sync(); render() }
  function setMode(m: Mode) {
    mode = m
    save('comic:mode', m)
    zoom = 1
    spreads = buildSpreads(entries.length, wide, m === 'double')
    sync()
    render()
  }
  function setZoom(z: number) {
    // Keep the middle of the view where it is
    const cx = (stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth
    const cy = (stage.scrollTop + stage.clientHeight / 2) / stage.scrollHeight
    zoom = clamp(z, 0.25, 6)
    layout()
    stage.scrollTo({ left: cx * stage.scrollWidth - stage.clientWidth / 2, top: cy * stage.scrollHeight - stage.clientHeight / 2, behavior: 'instant' })
  }

  function sync() {
    const shown = mode === 'strip' ? [page] : spreads[spreadOf(page)]
    count.textContent = `${shown.map((p) => p + 1).join('–')} of ${entries.length}`
    slider.value = String(page + 1)
    slider.dir = rtl ? 'rtl' : 'ltr'
    for (const [k, b] of Object.entries(modeButtons)) b.setActive(k === mode)
    rtlButton.setActive(rtl)
    rtlButton.disabled = mode === 'strip'
    thumbsButton.setActive(!thumbs.hidden)
    if (!thumbs.hidden) {
      for (const b of thumbs.children) b.toggleAttribute('aria-current', shown.includes(Number((b as HTMLElement).dataset.page)))
      thumbs.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    }
    savePosition('comic', ctx.file, { page, rtl })
  }

  // ---- One and two page modes
  let shownPages: { page: Page; el: HTMLElement }[] = []
  let ticket = 0

  async function renderSpread(toEnd = false): Promise<void> {
    const mine = ++ticket
    const group = spreads[spreadOf(page)]
    const results = await Promise.allSettled(group.map(getPage))
    if (mine !== ticket || ctx.signal.aborted) return
    // Page sizes are only known once loaded. If one turned out to be a double spread, regroup.
    if (group.length > 1 && group.some((p) => wide.has(p))) {
      spreads = buildSpreads(entries.length, wide, true)
      sync()
      return renderSpread(toEnd)
    }
    shownPages = []
    const els = results.map((r, i) => {
      if (r.status === 'rejected') {
        return h('p.comic-bad', { role: 'alert' }, `Page ${group[i] + 1} could not be read. ${r.reason instanceof Error ? r.reason.message : ''}`)
      }
      const el = h('img.comic-page', { src: r.value.url, alt: `Page ${group[i] + 1}`, draggable: 'false' })
      shownPages.push({ page: r.value, el })
      return el
    })
    stage.className = 'comic-stage paged'
    stage.replaceChildren(h('div.comic-spread', { dir: rtl ? 'rtl' : 'ltr' }, els))
    layoutSpread()
    stage.scrollTo({ top: toEnd ? stage.scrollHeight : 0, left: rtl ? stage.scrollWidth : 0, behavior: 'instant' })
    // Read ahead two, and one back
    const at = spreadOf(page)
    for (const s of [spreads[at + 1], spreads[at + 2], spreads[at - 1]]) for (const p of s ?? []) getPage(p).catch(() => {})
  }

  function layoutSpread() {
    if (!shownPages.length) return
    // Pages side by side share one height, even when their scans differ
    const tall = Math.max(...shownPages.map((s) => s.page.h))
    const across = shownPages.reduce((n, s) => n + (s.page.w * tall) / s.page.h, 0)
    const { clientWidth: w, clientHeight: ht } = stage
    const base = fit === 'page' ? Math.min(w / across, ht / tall) : fit === 'width' ? w / across : 1 / devicePixelRatio
    const height = tall * base * zoom
    for (const { page: p, el } of shownPages) {
      el.style.height = `${height}px`
      el.style.width = `${(p.w / p.h) * height}px`
    }
  }

  // ---- Long strip
  let stripObserver: IntersectionObserver | null = null
  function renderStrip() {
    ticket++
    stripObserver?.disconnect()
    stage.className = 'comic-stage strip'
    const slots = entries.map((_, i) => h('div.comic-slot', { 'data-page': i }))
    stage.replaceChildren(h('div.comic-strip', null, slots))
    layoutStrip()
    stripObserver = new IntersectionObserver((seen) => {
      for (const s of seen) {
        const el = s.target as HTMLElement, i = Number(el.dataset.page)
        el.toggleAttribute('data-near', s.isIntersecting)
        if (!s.isIntersecting) { el.replaceChildren(); continue }
        getPage(i).then((p) => {
          if (!el.hasAttribute('data-near')) return
          el.style.aspectRatio = `${p.w} / ${p.h}`
          el.replaceChildren(h('img', { src: p.url, alt: `Page ${i + 1}`, draggable: 'false' }))
        }, () => el.replaceChildren(h('p.comic-bad', null, `Page ${i + 1} could not be read.`)))
      }
    }, { root: stage, rootMargin: '100% 0px' })
    // Jump first, so pages above are not loaded for nothing
    slots[page].scrollIntoView({ block: 'start', behavior: 'instant' })
    for (const s of slots) stripObserver.observe(s)
  }
  function layoutStrip() {
    const strip = stage.firstElementChild as HTMLElement | null
    if (!strip) return
    const base = fit === 'page' ? Math.min(stage.clientWidth, 760) : fit === 'width' ? stage.clientWidth : (sizes[page]?.w ?? 800) / devicePixelRatio
    strip.style.width = `${base * zoom}px`
    for (const [i, s] of ([...strip.children] as HTMLElement[]).entries()) s.style.aspectRatio = sizes[i] ? `${sizes[i].w} / ${sizes[i].h}` : '2 / 3'
  }
  stage.addEventListener('scroll', () => {
    if (mode !== 'strip') return
    const mid = stage.getBoundingClientRect().top + stage.clientHeight / 2
    const hit = [...stage.querySelectorAll<HTMLElement>('.comic-slot')].find((s) => s.getBoundingClientRect().bottom > mid)
    const p = Number(hit?.dataset.page ?? page)
    if (p !== page) { page = p; sync() }
  }, { passive: true })

  const layout = () => (mode === 'strip' ? layoutStrip() : layoutSpread())
  function render() {
    if (mode === 'strip') return renderStrip()
    stripObserver?.disconnect()
    void renderSpread()
  }

  // ---- Moving around
  function goTo(p: number, toEnd = false) {
    page = clamp(p, 0, entries.length - 1)
    sync()
    if (mode === 'strip') stage.querySelector(`[data-page="${page}"]`)?.scrollIntoView({ block: 'start', behavior: 'instant' })
    else void renderSpread(toEnd)
  }
  function step(dir: 1 | -1, toEnd = false) {
    if (mode === 'strip') return goTo(page + dir)
    const s = spreads[spreadOf(page) + dir]
    if (s) goTo(s[0], toEnd)
  }
  /** Scrolls within a tall page first, then turns it. */
  function advance(dir: 1 | -1) {
    const left = dir > 0 ? stage.scrollHeight - stage.clientHeight - stage.scrollTop : stage.scrollTop
    if (mode === 'strip' || left > 4) stage.scrollBy({ top: dir * stage.clientHeight * 0.85, behavior: 'smooth' })
    else step(dir, dir < 0)
  }

  slider.oninput = () => goTo(Number(slider.value) - 1)
  const keys: Record<string, (e: KeyboardEvent) => void> = {
    ArrowRight: () => step(rtl && mode !== 'strip' ? -1 : 1),
    ArrowLeft: () => step(rtl && mode !== 'strip' ? 1 : -1),
    ArrowDown: () => stage.scrollBy({ top: 90 }),
    ArrowUp: () => stage.scrollBy({ top: -90 }),
    ' ': (e) => advance(e.shiftKey ? -1 : 1),
    PageDown: () => advance(1),
    PageUp: () => advance(-1),
    Home: () => goTo(0),
    End: () => goTo(entries.length - 1),
    1: () => setMode('single'),
    2: () => setMode('double'),
    3: () => setMode('strip'),
    '+': () => setZoom(zoom * 1.25),
    '=': () => setZoom(zoom * 1.25),
    '-': () => setZoom(zoom / 1.25),
    0: () => setZoom(1),
    m: toggleRtl,
    t: toggleThumbs,
    f: toggleFull,
    i: toggleInfo,
  }
  ctx.onKey((e) => {
    // Space and Enter belong to a focused button
    if (e.key === ' ' && (e.target as HTMLElement).closest('button')) return
    const fn = keys[e.key]
    fn?.(e)
    return !!fn
  })

  // Drag to pan, tap the sides to turn, swipe on touch
  let down: { x: number; y: number; left: number; top: number; moved: boolean } | null = null
  const { signal } = ctx
  stage.addEventListener('pointerdown', (e) => {
    if (e.button || !e.isPrimary) return void (down = null)
    down = { x: e.clientX, y: e.clientY, left: stage.scrollLeft, top: stage.scrollTop, moved: false }
  })
  addEventListener('pointermove', (e) => {
    if (!down) return
    const dx = e.clientX - down.x, dy = e.clientY - down.y
    if (Math.hypot(dx, dy) > 6) down.moved = true
    if (down.moved && e.pointerType === 'mouse') stage.scrollTo({ left: down.left - dx, top: down.top - dy, behavior: 'instant' })
  }, { signal })
  addEventListener('pointerup', (e) => {
    const d = down
    down = null
    if (!d || mode === 'strip') return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (d.moved) {
      const pannable = stage.scrollWidth > stage.clientWidth + 4
      if (e.pointerType !== 'mouse' && !pannable && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 !== rtl ? 1 : -1)
      return
    }
    const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width
    if (x < 1 / 3) step(rtl ? 1 : -1)
    else if (x > 2 / 3) step(rtl ? -1 : 1)
  }, { signal })
  addEventListener('pointercancel', () => (down = null), { signal })
  stage.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return
    e.preventDefault()
    setZoom(zoom * Math.exp(-e.deltaY / 300))
  }, { passive: false })

  // ---- Thumbnails, made one at a time as they scroll into view
  let thumbObserver: IntersectionObserver | null = null
  function toggleThumbs() {
    thumbs.hidden = !thumbs.hidden
    if (!thumbObserver) buildThumbs()
    sync()
  }
  function buildThumbs() {
    let chain = Promise.resolve()
    const visible = new Set<Element>()
    thumbs.append(...entries.map((_, i) =>
      h('button.comic-thumb', { type: 'button', 'data-page': i, 'aria-label': `Page ${i + 1}`, onclick: () => goTo(i) }, h('span', null, i + 1))))
    thumbObserver = new IntersectionObserver((seen) => {
      for (const s of seen) {
        const el = s.target as HTMLElement
        if (!s.isIntersecting) { visible.delete(el); continue }
        visible.add(el)
        chain = chain.then(async () => {
          if (signal.aborted || !visible.has(el) || el.querySelector('img')) return
          try { el.prepend(h('img', { src: (await getPage(Number(el.dataset.page))).thumb, alt: '' })) } catch { el.classList.add('bad') }
        })
      }
    }, { root: thumbs, rootMargin: '200px' })
    for (const b of thumbs.children) thumbObserver.observe(b)
  }

  const resize = new ResizeObserver(layout)
  resize.observe(stage)
  ctx.onClose(() => { resize.disconnect(); stripObserver?.disconnect(); thumbObserver?.disconnect() })
  sync()
  render()
  stage.focus({ preventScroll: true })
}
