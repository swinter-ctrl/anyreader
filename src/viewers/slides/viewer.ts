import { openZip } from '../../core/archive/zip'
import { loadPosition, savePosition } from '../../core/store'
import { ReaderError, type Mount } from '../../core/types'
import { clamp, h } from '../../ui/dom'
import { Pptx } from './pptx'
import './slides.css'

export const mount: Mount = async (ctx) => {
  const zip = await openZip(ctx.file)
  ctx.onClose(() => zip.close())
  const deck = await Pptx.open(zip, ctx.url)
  if (!deck.slides.length) throw new ReaderError('This presentation has no slides.')

  const stage = h('div.slides-stage')
  const strip = h('nav.slides-strip', { 'aria-label': 'Slides' })
  ctx.root.append(h('div.slides', null, strip, stage))
  const label = ctx.toolbar.text()
  ctx.toolbar.button('prev', 'Previous slide', () => go(at - 1))
  ctx.toolbar.button('next', 'Next slide', () => go(at + 1))
  ctx.toolbar.button('fullscreen', 'Present (F)', present)
  function present() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void stage.requestFullscreen?.().catch(() => {})
  }

  let at = clamp(loadPosition('slides', ctx.file, 0), 0, deck.slides.length - 1)
  async function go(i: number) {
    at = clamp(i, 0, deck.slides.length - 1)
    const mine = at
    label.textContent = `${at + 1} of ${deck.slides.length}`
    for (const [k, b] of [...strip.children].entries()) b.toggleAttribute('aria-current', k === at)
    strip.children[at].scrollIntoView({ block: 'nearest' })
    savePosition('slides', ctx.file, at)
    const el = await deck.render(at)
    if (mine !== at) return
    stage.replaceChildren(el)
    fit()
  }
  function fit() {
    const el = stage.firstElementChild as HTMLElement | null
    if (!el) return
    const pad = document.fullscreenElement === stage ? 0 : 32
    el.style.transform = `translate(-50%, -50%) scale(${Math.min((stage.clientWidth - pad) / deck.width, (stage.clientHeight - pad) / deck.height)})`
  }

  const seen = new IntersectionObserver((items) => {
    for (const s of items) {
      if (!s.isIntersecting) continue
      seen.unobserve(s.target)
      const i = [...strip.children].indexOf(s.target)
      void deck.render(i).then((el) => {
        el.style.transform = `scale(${148 / deck.width})`
        s.target.querySelector('.slides-mini')!.append(el)
      })
    }
  }, { root: strip, rootMargin: '300px' })
  strip.append(...deck.slides.map((_, i) => h('button', { type: 'button', 'aria-label': `Slide ${i + 1}`, onclick: () => void go(i) },
    h('div.slides-mini', { inert: true, style: { height: `${(148 * deck.height) / deck.width}px` } }), h('span', null, i + 1))))
  for (const b of strip.children) seen.observe(b)

  const ro = new ResizeObserver(fit)
  ro.observe(stage)
  ctx.onClose(() => { ro.disconnect(); seen.disconnect() })
  ctx.onKey((e) => {
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { void go(at + 1); return true }
    if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { void go(at - 1); return true }
    if (e.key === 'Home') { void go(0); return true }
    if (e.key === 'End') { void go(deck.slides.length - 1); return true }
    if (e.key === 'f') { present(); return true }
  })
  await go(at)
}
