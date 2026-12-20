import { openZip } from '../../core/archive/zip'
import { ReaderError } from '../../core/types'
import { toText } from '../../convert/documents'
import { dataUrl, result, stem } from '../../convert/files'
import { num } from '../../convert/options'
import { encodeCanvas } from '../../convert/pictures'
import { printHtml } from '../../convert/print'
import type { Job, Run } from '../../convert/types'
import { Pptx } from '../../viewers/slides/pptx'
import slidesCss from '../../viewers/slides/slides.css?inline'

export const run: Run = async (job) => {
  const out: File[] = []
  for (const file of job.files) out.push(...(await one(job, file)))
  return out
}

async function one(job: Job, file: File): Promise<File[]> {
  const zip = await openZip(file)
  const urls = new Map<string, Blob>()
  try {
    const deck = await Pptx.open(zip, (b) => { const u = URL.createObjectURL(b); urls.set(u, b); return u })
    if (!deck.slides.length) throw new ReaderError('This presentation has no slides.')
    const inline = new Map<string, string>()
    const slides: HTMLElement[] = []
    for (let i = 0; i < deck.slides.length; i++) {
      job.signal.throwIfAborted()
      const el = await deck.render(i)
      if (job.to === 'txt') {
        // Title and body boxes are separate blocks
        slides.push(el)
        continue
      }
      for (const [u, b] of urls) if (!inline.has(u)) inline.set(u, await dataUrl(b))
      for (const img of el.querySelectorAll('img')) img.src = inline.get(img.src) ?? img.src
      const bg = /url\("?(blob:[^")]+)"?\)/.exec(el.style.backgroundImage)?.[1]
      if (bg && inline.has(bg)) el.style.backgroundImage = `url("${inline.get(bg)}")`
      slides.push(el)
      job.progress((i + 1) / deck.slides.length / 2)
    }
    if (job.to === 'txt') return [result(slides.map((s, i) => `Slide ${i + 1}\n\n${toText(s)}`).join('\n'), file.name, 'txt')]
    if (job.to === 'pdf') {
      await printHtml(slides.map((s) => s.outerHTML).join(''), stem(file.name), `${slidesCss}
        @page{size:${deck.width}px ${deck.height}px;margin:0}body{margin:0;print-color-adjust:exact;-webkit-print-color-adjust:exact}.slide{break-after:page}.slide:last-child{break-after:auto}p{margin:0}`)
      return []
    }
    const width = num(job.values, 'slideWidth') || 1920, height = Math.round((width * deck.height) / deck.width)
    const digits = String(slides.length).length
    const files: File[] = []
    for (const [i, s] of slides.entries()) {
      job.signal.throwIfAborted()
      files.push(result(await snapshot(s, deck.width, deck.height, width, height, job.to), file.name, job.to, `-${String(i + 1).padStart(digits, '0')}`))
      job.progress(0.5 + (i + 1) / slides.length / 2)
    }
    return files
  } finally {
    for (const u of urls.keys()) URL.revokeObjectURL(u)
    zip.close()
  }
}

/** Lets the browser draw HTML through an SVG picture. Everything it needs is inside, so the canvas stays readable. */
async function snapshot(el: HTMLElement, w: number, ht: number, width: number, height: number, to: string): Promise<Blob> {
  const body = new XMLSerializer().serializeToString(el)
  const css = `${slidesCss} p{margin:0} *{box-sizing:border-box}`.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${w} ${ht}"><foreignObject width="${w}" height="${ht}"><div xmlns="http://www.w3.org/1999/xhtml"><style>${css}</style>${body}</div></foreignObject></svg>`
  // A blob address would lock the canvas in Chrome, a data address does not
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, width, height)
  g.drawImage(img, 0, 0, width, height)
  try { return await encodeCanvas(canvas, to, 90) } catch {
    throw new ReaderError('This browser does not let pages save slides as pictures.', 'Choose PDF instead, or use Chrome, Edge or Firefox.')
  }
}
