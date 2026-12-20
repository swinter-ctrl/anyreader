import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import 'pdfjs-dist/web/pdf_viewer.css'
import { loadPosition, savePosition } from '../../core/store'
import { ReaderError, type Mount } from '../../core/types'
import { h } from '../../ui/dom'
import './pdf.css'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
// pdf_viewer.mjs expects the library here
Object.assign(globalThis, { pdfjsLib: pdfjs })

interface OutlineNode { title: string; dest: string | unknown[] | null; items: OutlineNode[] }

export const mount: Mount = async (ctx) => {
  const { EventBus, PDFFindController, PDFLinkService, PDFViewer } = await import('pdfjs-dist/web/pdf_viewer.mjs')
  const assets = new URL('vendor/pdfjs/', document.baseURI).href
  const task = pdfjs.getDocument({
    data: await ctx.file.arrayBuffer(),
    cMapUrl: `${assets}cmaps/`, cMapPacked: true, standardFontDataUrl: `${assets}standard_fonts/`, wasmUrl: `${assets}wasm/`, iccUrl: `${assets}iccs/`,
  })
  ctx.onClose(() => void task.destroy())
  let cancelled = false
  task.onPassword = async (give: (p: string | Error) => void, reason: number) => {
    const p = await ctx.askPassword(reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD)
    cancelled = p === null
    give(p ?? new Error('cancelled'))
  }
  const doc = await task.promise.catch((e) => {
    if (cancelled) throw new ReaderError('This PDF is locked.', 'Open it again when you have the password.')
    throw e
  })

  const pages = h('div.pdfViewer')
  const container = h<HTMLDivElement>('div.pdf-scroll', { tabindex: 0 }, pages)
  const outline = h('nav.pdf-outline', { hidden: true, 'aria-label': 'Outline' })
  ctx.root.append(h('div.pdf', null, outline, h('div.pdf-main', null, container)))

  const eventBus = new EventBus()
  const linkService = new PDFLinkService({ eventBus, externalLinkTarget: 2 })
  const findController = new PDFFindController({ eventBus, linkService })
  const viewer = new PDFViewer({ container, viewer: pages as HTMLDivElement, eventBus, linkService, findController })
  linkService.setViewer(viewer)

  const t = ctx.toolbar
  const tree = (await doc.getOutline()) as OutlineNode[] | null
  if (tree?.length) {
    const list = (nodes: OutlineNode[]): HTMLElement => h('ul', null, nodes.map((n) => h('li', null,
      h('button', { type: 'button', onclick: () => n.dest && void linkService.goToDestination(n.dest as string) }, n.title), n.items?.length ? list(n.items) : null)))
    outline.append(list(tree))
    const b = t.button('sidebar', 'Outline', () => { outline.hidden = !outline.hidden; b.setActive(!outline.hidden) })
  }
  const go = t.input('Page', { type: 'number', min: 1, max: doc.numPages, style: 'width:64px' })
  go.onchange = () => { const n = Number(go.value); if (n >= 1 && n <= doc.numPages) viewer.currentPageNumber = n }
  t.text(`of ${doc.numPages}`)
  t.button('zoomOut', 'Zoom out (-)', () => viewer.decreaseScale())
  t.button('zoomIn', 'Zoom in (+)', () => viewer.increaseScale())
  const fit = t.select('Zoom', [['auto', 'Automatic'], ['page-width', 'Fit width'], ['page-fit', 'Fit page'], ['page-actual', 'Actual size']], 'auto', (v) => { viewer.currentScaleValue = v })
  t.button('rotate', 'Rotate (R)', () => { viewer.pagesRotation += 90 })
  t.gap()
  const query = t.input('Find in text', { type: 'search' })
  const hits = t.text()
  const find = (again: boolean, back = false) =>
    eventBus.dispatch('find', { source: null, type: again ? 'again' : '', query: query.value, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious: back })
  query.oninput = () => { if (!query.value) hits.textContent = ''; find(false) }
  query.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); find(true, e.shiftKey) } }
  const showHits = ({ matchesCount: m }: { matchesCount: { current: number; total: number } }) => {
    hits.textContent = query.value ? (m.total ? `${m.current} of ${m.total}` : 'No matches') : ''
  }
  eventBus.on('updatefindmatchescount', showHits)
  eventBus.on('updatefindcontrolstate', showHits)

  eventBus.on('pagesinit', () => {
    viewer.currentScaleValue = 'auto'
    viewer.currentPageNumber = Math.min(loadPosition('pdf', ctx.file, 1), doc.numPages)
  })
  eventBus.on('pagechanging', ({ pageNumber }: { pageNumber: number }) => { go.value = String(pageNumber); savePosition('pdf', ctx.file, pageNumber) })
  eventBus.on('scalechanging', ({ presetValue }: { presetValue?: string }) => { fit.value = presetValue ?? '' })
  go.value = '1'
  viewer.setDocument(doc)
  linkService.setDocument(doc, null)

  // Automatic and fit modes follow the window
  const ro = new ResizeObserver(() => { const v = viewer.currentScaleValue; if (v && Number.isNaN(Number(v))) viewer.currentScaleValue = v })
  ro.observe(container)
  ctx.onClose(() => ro.disconnect())

  ctx.onKey((e) => {
    switch (e.key) {
      case '+': case '=': viewer.increaseScale(); return true
      case '-': viewer.decreaseScale(); return true
      case '0': viewer.currentScaleValue = 'auto'; return true
      case 'r': viewer.pagesRotation += 90; return true
      case '/': query.focus(); return true
      case 'ArrowRight': viewer.nextPage(); return true
      case 'ArrowLeft': viewer.previousPage(); return true
    }
  })
  container.focus({ preventScroll: true })
}
