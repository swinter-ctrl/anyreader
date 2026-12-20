import 'foliate-js/view.js'
import type { FoliateView, TocItem } from 'foliate-js/view.js'
import { load, loadPosition, save, savePosition } from '../../core/store'
import { ReaderError, type Mount } from '../../core/types'
import { clamp, h } from '../../ui/dom'
import './ebook.css'

const PAPERS = { light: ['#ffffff', '#1c1c1c'], sepia: ['#f6edd9', '#3d3122'], dark: ['#1b2023', '#d5dbde'] } as const
type Paper = keyof typeof PAPERS

export const mount: Mount = async (ctx) => {
  const view = h<FoliateView>('foliate-view')
  const toc = h('nav.book-toc', { hidden: true, 'aria-label': 'Contents' })
  const slider = h<HTMLInputElement>('input', { type: 'range', min: 0, max: 1, step: 'any', 'aria-label': 'Place in book' })
  const main = h('div.book-main', null, view, h('div.book-foot', null, slider))
  ctx.root.append(h('div.book', null, toc, main))
  try {
    await view.open(ctx.file)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (/encrypt|drm/i.test(msg)) throw new ReaderError('This book is protected by DRM.', 'It only opens in the store app it came from.')
    throw e
  }
  ctx.onClose(() => view.close())

  let paper = load<Paper>('book:paper', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  let size = load('book:size', 100)
  let flow = load<'paginated' | 'scrolled'>('book:flow', 'paginated')
  function style() {
    const [bg, fg] = PAPERS[paper]
    main.style.background = bg
    main.style.color = fg
    view.renderer.setAttribute('flow', flow)
    view.renderer.setAttribute('max-inline-size', '720px')
    view.renderer.setAttribute('gap', '6%')
    view.renderer.setStyles?.(`
      html { color-scheme: ${paper === 'dark' ? 'dark' : 'light'}; background: ${bg}; color: ${fg}; font-size: ${size}%; }
      ${paper === 'light' ? '' : `body, body * { color: ${fg} !important; background-color: transparent !important; }`}
      p, li, blockquote, dd { line-height: 1.55; hanging-punctuation: allow-end last; }
      pre { white-space: pre-wrap !important; }
      a:any-link { color: inherit; }`)
    save('book:paper', paper)
    save('book:size', size)
    save('book:flow', flow)
  }

  const t = ctx.toolbar
  const place = t.text()
  if (view.book.toc?.length) {
    const items = (nodes: TocItem[]): HTMLElement => h('ul', null, nodes.map((n) => h('li', null,
      h('button', { type: 'button', 'data-href': n.href, onclick: () => void view.goTo(n.href) }, n.label?.trim()), n.subitems?.length ? items(n.subitems) : null)))
    toc.append(items(view.book.toc))
    const b = t.button('sidebar', 'Contents (T)', () => { toc.hidden = !toc.hidden; b.setActive(!toc.hidden) })
  }
  t.button('zoomOut', 'Smaller text (-)', () => resize(-10))
  t.button('zoomIn', 'Larger text (+)', () => resize(10))
  t.select<Paper>('Page colour', [['light', 'Light'], ['sepia', 'Sepia'], ['dark', 'Dark']], paper, (v) => { paper = v; style() })
  t.select('Layout', [['paginated', 'Pages'], ['scrolled', 'Scrolling']], flow, (v) => { flow = v; style() })
  function resize(d: number) { size = clamp(size + d, 60, 240); style() }

  view.addEventListener('relocate', ((e: CustomEvent<{ fraction?: number; cfi: string; tocItem?: TocItem }>) => {
    const { fraction = 0, cfi, tocItem } = e.detail
    place.textContent = `${Math.round(fraction * 100)}%`
    slider.value = String(fraction)
    for (const b of toc.querySelectorAll('button')) b.toggleAttribute('aria-current', b.dataset.href === tocItem?.href)
    savePosition('book', ctx.file, cfi)
  }) as EventListener)
  slider.onchange = () => void view.goToFraction(Number(slider.value))

  const key = (e: KeyboardEvent): boolean => {
    switch (e.key) {
      case 'ArrowLeft': case 'PageUp': void view.goLeft(); return true
      case 'ArrowRight': case 'PageDown': case ' ': void view.goRight(); return true
      case '+': case '=': resize(10); return true
      case '-': resize(-10); return true
      case 't': toc.hidden = !toc.hidden; return true
    }
    return false
  }
  ctx.onKey(key)
  // Keys pressed inside the book's own frame do not reach the app
  view.addEventListener('load', ((e: CustomEvent<{ doc: Document }>) => {
    e.detail.doc.addEventListener('keydown', (k) => {
      if (k.ctrlKey || k.metaKey || k.altKey) return
      if (k.key === 'Escape') history.back()
      else if (key(k)) k.preventDefault()
    })
  }) as EventListener)
  main.addEventListener('click', (e) => {
    if (flow !== 'paginated' || (e.target as HTMLElement) !== view) return
    const r = view.getBoundingClientRect(), x = (e.clientX - r.left) / r.width
    if (x < 0.2) void view.goLeft()
    else if (x > 0.8) void view.goRight()
  })

  style()
  await view.init({ lastLocation: loadPosition<string | null>('book', ctx.file, null), showTextStart: false })
}
