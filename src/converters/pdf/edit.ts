import { decodePDFRawStream, degrees, EncryptedPDFError, PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, type PDFObject } from '@cantoo/pdf-lib'
import { result } from '../../convert/files'
import { num } from '../../convert/options'
import { PAPER_SIZE } from '../../convert/paper'
import { finishPdf } from '../../convert/pdf-write'
import { encodeCanvas, shrinkPicture } from '../../convert/pictures'
import type { Job } from '../../convert/types'
import { formatBytes } from '../../core/names'
import { ReaderError } from '../../core/types'
import { pickedPages } from './pages'
import { unfilter } from './unfilter'

/** Longest side in pixels, then JPEG quality. */
const LEVELS = { light: [2200, 80], medium: [1500, 65], strong: [1000, 45], least: [650, 30] } as const
type Level = keyof typeof LEVELS
const ORDER: Level[] = ['light', 'medium', 'strong', 'least']

/** Opens a PDF for editing, unlocked. */
async function load(job: Job, file: File): Promise<PDFDocument> {
  const bytes = await file.arrayBuffer()
  let password: string | undefined
  for (;;) {
    try {
      return await PDFDocument.load(bytes, { password, updateMetadata: false })
    } catch (e) {
      if (!(e instanceof EncryptedPDFError) && !/password|encrypt/i.test(String(e))) throw e
      const next = await job.askPassword(file.name, password !== undefined)
      if (next === null) throw new ReaderError('This PDF is locked.', 'Try again when you have the password.')
      password = next
    }
  }
}

export async function editPdf(job: Job): Promise<File[]> {
  const { values: v, files } = job
  const docs: PDFDocument[] = []
  for (const f of files) docs.push(await load(job, f))

  // An untouched page list keeps its bookmarks and form. Anything else is copied page by page.
  const whole = docs.length === 1 && !v.split && !String(v.pages ?? '').trim()
  const parts: PDFDocument[] = whole ? docs : []
  if (!whole) {
    const joined = await PDFDocument.create()
    if (!v.split) parts.push(joined)
    for (const [i, doc] of docs.entries()) {
      flatten(doc)
      for (const n of pickedPages(job, doc.getPageCount(), files[i].name)) {
        job.signal.throwIfAborted()
        const into = v.split ? await PDFDocument.create() : joined
        if (v.split) parts.push(into)
        into.addPage((await into.copyPages(doc, [n]))[0])
      }
    }
  }

  const out: File[] = []
  for (const [i, doc] of parts.entries()) {
    layout(doc, num(v, 'turn'), PAPER_SIZE[String(v.paper)])
    const plain = await finishPdf(doc)
    let bytes = plain
    const limit = num(v, 'limit') * 1024
    const chosen = v.squeeze === 'keep' ? undefined : (v.squeeze as Level)
    const levels = limit && (chosen || bytes.length > limit) ? ORDER.slice(chosen ? ORDER.indexOf(chosen) : 0) : chosen ? [chosen] : []
    for (const level of levels) {
      const next = await squeeze(plain, level, job, (p) => job.progress((i + p) / parts.length))
      if (next.length < bytes.length) bytes = next
      if (bytes.length <= limit) break
    }
    if (limit && bytes.length > limit) job.warn(`${files[0].name} could not be made smaller than ${formatBytes(limit)}. The smallest try was ${formatBytes(bytes.length)}. Text and drawings cannot shrink further.`)
    else if (chosen && whole && bytes.length > files[0].size * 0.97) job.warn(`${files[0].name} is already about as small as it gets. It has no large pictures to shrink.`)
    if (v.password) {
      const lock = await PDFDocument.load(bytes, { updateMetadata: false })
      lock.encrypt({ userPassword: String(v.password), ownerPassword: String(v.password) })
      bytes = await lock.save()
    }
    const name = files.length > 1 && !v.split ? `${files[0].name.replace(/\.pdf$/i, '')}-joined.pdf` : files[0].name
    out.push(result(bytes as Uint8Array<ArrayBuffer>, name, 'pdf', v.split ? `-${String(i + 1).padStart(String(parts.length).length, '0')}` : ''))
    job.progress((i + 1) / parts.length)
  }
  return out
}

function layout(doc: PDFDocument, turn: number, paper?: [number, number]) {
  for (const page of doc.getPages()) {
    if (turn) page.setRotation(degrees((page.getRotation().angle + turn) % 360))
    if (!paper) continue
    const { x, y, width, height } = page.getCropBox()
    const [pw, ph] = width > height ? [paper[1], paper[0]] : paper
    const s = Math.min(pw / width, ph / height)
    page.scaleContent(s, s)
    page.scaleAnnotations(s, s)
    const box = [x * s - (pw - width * s) / 2, y * s - (ph - height * s) / 2, pw, ph] as const
    page.setMediaBox(...box)
    page.setCropBox(...box)
    page.setBleedBox(...box)
    page.setTrimBox(...box)
    page.setArtBox(...box)
  }
}

/** Form fields do not survive copying, so draw them into the page first. */
function flatten(doc: PDFDocument) {
  try {
    const form = doc.getForm()
    if (form.getFields().length) form.flatten()
  } catch (e) { console.warn('[pdf] form not flattened', e) }
}

const find = (d: PDFDict, key: string): PDFObject | undefined => d.lookup(PDFName.of(key))

/** Saves the pictures inside a PDF again, smaller. Text and drawings stay as they are. */
async function squeeze(bytes: Uint8Array, level: Level, job: Job, progress: (n: number) => void): Promise<Uint8Array> {
  const [side, q] = LEVELS[level]
  const doc = await PDFDocument.load(bytes, { updateMetadata: false })
  const { context } = doc
  const all = context.enumerateIndirectObjects()
  // Transparency masks must stay grey, so leave them alone
  const masks = new Set<string>()
  for (const [, o] of all) {
    if (!(o instanceof PDFRawStream)) continue
    for (const k of ['SMask', 'Mask']) { const m = o.dict.get(PDFName.of(k)); if (m instanceof PDFRef) masks.add(m.tag) }
  }

  for (const [i, [ref, o]] of all.entries()) {
    job.signal.throwIfAborted()
    progress(i / all.length)
    if (!(o instanceof PDFRawStream) || masks.has(ref.tag) || String(find(o.dict, 'Subtype')) !== '/Image') continue
    if (o.contents.length < 12_000 || find(o.dict, 'ImageMask') || find(o.dict, 'Mask') instanceof PDFArray || find(o.dict, 'Decode')) continue
    const parts = colours(find(o.dict, 'ColorSpace'))
    if (!parts) continue
    const filter = find(o.dict, 'Filter')
    const name = filter instanceof PDFArray ? (filter.size() === 1 ? String(filter.lookup(0)) : '') : String(filter)
    let source: Blob | null = null
    if (name === '/DCTDecode') source = new Blob([o.contents as Uint8Array<ArrayBuffer>])
    else if (name === '/FlateDecode') source = await unpack(o, parts).catch(() => null)
    if (!source) continue
    const small = await shrinkPicture(source, 'jpg', side, q)
    if (!small || small.blob.size > o.contents.length * 0.95) continue
    const dict = o.dict.clone(context)
    for (const k of ['DecodeParms', 'Length']) dict.delete(PDFName.of(k))
    dict.set(PDFName.of('Filter'), PDFName.of('DCTDecode'))
    dict.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'))
    dict.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8))
    dict.set(PDFName.of('Width'), PDFNumber.of(small.width))
    dict.set(PDFName.of('Height'), PDFNumber.of(small.height))
    context.assign(ref, PDFRawStream.of(dict, new Uint8Array(await small.blob.arrayBuffer())))
  }
  return doc.save()
}

/** 3 for RGB, 1 for grey. 0 for kinds a browser would draw in the wrong colours. */
function colours(space: PDFObject | undefined): 0 | 1 | 3 {
  if (space instanceof PDFArray) {
    const kind = String(space.lookup(0))
    if (kind === '/CalRGB') return 3
    if (kind === '/CalGray') return 1
    if (kind !== '/ICCBased') return 0
    const n = Number(String((space.lookup(1) as PDFRawStream | undefined)?.dict?.lookup(PDFName.of('N'))))
    return n === 3 || n === 1 ? n : 0
  }
  return String(space) === '/DeviceRGB' ? 3 : String(space) === '/DeviceGray' ? 1 : 0
}

/** Draws a picture stored without JPEG compression, so it can be saved as JPEG. */
async function unpack(o: PDFRawStream, parts: 1 | 3): Promise<Blob | null> {
  const n = (k: string) => { const x = find(o.dict, k); return x instanceof PDFNumber ? x.asNumber() : 0 }
  const w = n('Width'), h = n('Height')
  if (n('BitsPerComponent') !== 8 || w * h > 100_000_000) return null
  let parms = find(o.dict, 'DecodeParms')
  if (parms instanceof PDFArray) parms = parms.lookup(0)
  const predictor = parms instanceof PDFDict ? Number(String(find(parms, 'Predictor') ?? 1)) : 1
  if (predictor !== 1 && predictor < 10) return null
  const dict = o.dict.clone(o.dict.context)
  dict.delete(PDFName.of('DecodeParms'))
  let raw = decodePDFRawStream(PDFRawStream.of(dict, o.contents)).decode()
  if (predictor >= 10) raw = unfilter(raw, w * parts, h, parts)
  if (raw.length < w * h * parts) return null
  const image = new ImageData(w, h)
  for (let i = 0, p = 0; i < image.data.length; i += 4, p += parts) {
    image.data[i] = raw[p]
    image.data[i + 1] = raw[parts === 3 ? p + 1 : p]
    image.data[i + 2] = raw[parts === 3 ? p + 2 : p]
    image.data[i + 3] = 255
  }
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.putImageData(image, 0, 0)
  return encodeCanvas(c, 'jpg', 95)
}
