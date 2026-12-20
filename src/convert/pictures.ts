import { formatBytes, mimeOf } from '../core/names'
import { encodeBmp, encodeIco } from '../core/images/encoders'
import { targetSize, type Box, type Values } from './options'

/** Formats where lower quality means a smaller file. */
export const LOSSY = ['jpg', 'webp', 'avif', 'jxl']

export interface Picture { source: CanvasImageSource; width: number; height: number; vector: boolean; close(): void }

/** Loads a blob the browser can draw. Honours the rotation stored by cameras. */
export async function loadPicture(blob: Blob): Promise<Picture> {
  const vector = blob.type === mimeOf('svg')
  const url = URL.createObjectURL(blob)
  const img = new Image()
  img.src = url
  try { await img.decode() } catch {
    URL.revokeObjectURL(url)
    throw new Error('the browser could not decode this picture')
  }
  let width = img.naturalWidth, height = img.naturalHeight
  if (!width || !height) { width = height = 1024 } // an SVG may have no size of its own
  return { source: img, width, height, vector, close: () => URL.revokeObjectURL(url) }
}

function makeCanvas(width: number, height: number, white: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext('2d', { willReadFrequently: false })
  if (!g) throw new Error(`a picture of ${width} × ${height} is too large for this browser`)
  g.imageSmoothingQuality = 'high'
  if (white) { g.fillStyle = '#fff'; g.fillRect(0, 0, width, height) }
  return { canvas, g }
}

/** Draws at the new size. Large reductions go in halves, which keeps fine detail clean in every browser. */
export function drawPicture(p: Picture, box: Box, white: boolean): HTMLCanvasElement {
  let { source } = p
  let crop = box.crop ?? { x: 0, y: 0, width: p.width, height: p.height }
  while (!p.vector && crop.width > box.width * 2 && crop.height > box.height * 2) {
    const w = Math.ceil(crop.width / 2), h = Math.ceil(crop.height / 2)
    const half = makeCanvas(w, h, false)
    half.g.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, w, h)
    source = half.canvas
    crop = { x: 0, y: 0, width: w, height: h }
  }
  const { canvas, g } = makeCanvas(box.width, box.height, white)
  if (p.vector && !box.crop) g.drawImage(source, 0, 0, box.width, box.height)
  else g.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, box.width, box.height)
  return canvas
}

const pixels = (c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
const native = (c: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((ok, no) =>
  c.toBlob((b) => (b ? ok(b) : no(new Error(`a picture of ${c.width} × ${c.height} is too large for this browser`))), type, q))
const once = <T>(make: () => Promise<T>) => { let p: Promise<T> | undefined; return () => (p ??= make()) }

// These load the single-threaded encoders by name. The package entry points would also bundle threaded ones, which a page without special headers cannot run.
const avif = once(async () => (await import('@jsquash/avif/codec/enc/avif_enc.js')).default({ noInitialRun: true }))
const jxl = once(async () => (await import('@jsquash/jxl/codec/enc/jxl_enc.js')).default({ noInitialRun: true }))
const webp = once(async () => (await import('@jsquash/webp/codec/enc/webp_enc_simd.js')).default({ noInitialRun: true }))

/** Saves a canvas. Quality is 1 to 100 and only matters for the formats in LOSSY. */
export async function encodeCanvas(c: HTMLCanvasElement, to: string, quality = 82): Promise<Blob> {
  const done = (b: Uint8Array<ArrayBuffer> | null) => { if (!b?.length) throw new Error('the picture could not be encoded'); return new Blob([b], { type: mimeOf(to) }) }
  switch (to) {
    case 'png': return native(c, 'image/png')
    case 'jpg': return native(c, 'image/jpeg', quality / 100)
    case 'webp': {
      const b = await native(c, 'image/webp', quality / 100)
      if (b.type === 'image/webp') return b
      const { defaultOptions } = await import('@jsquash/webp/meta') // Safari hands back a PNG instead
      return done((await webp()).encode(pixels(c).data, c.width, c.height, { ...defaultOptions, quality }))
    }
    case 'avif': {
      const { defaultOptions } = await import('@jsquash/avif/meta')
      return done((await avif()).encode(new Uint8Array(pixels(c).data.buffer), c.width, c.height, { ...defaultOptions, quality, speed: 8 }))
    }
    case 'jxl': {
      const { defaultOptions } = await import('@jsquash/jxl/meta')
      return done((await jxl()).encode(pixels(c).data, c.width, c.height, { ...defaultOptions, quality, effort: 5 }))
    }
    case 'bmp': return done(encodeBmp(pixels(c)))
    case 'tiff': {
      const { default: UTIF } = await import('utif2')
      return new Blob([UTIF.encodeImage(new Uint8Array(pixels(c).data.buffer), c.width, c.height)], { type: 'image/tiff' })
    }
    case 'gif': return encodeGif((async function* () { yield { canvas: c, delay: 0 } })())
    case 'ico': return iconFrom(c)
  }
  throw new Error(`no encoder for .${to}`)
}

async function iconFrom(c: HTMLCanvasElement): Promise<Blob> {
  const side = Math.max(c.width, c.height)
  const sizes = [16, 32, 48, 256].filter((s) => s <= side)
  if (!sizes.length || (side < 256 && !sizes.includes(side))) sizes.push(side)
  const pngs = []
  for (const size of sizes.sort((a, b) => a - b)) {
    const s = size / side, w = Math.max(1, Math.round(c.width * s)), h = Math.max(1, Math.round(c.height * s))
    const small = drawPicture({ source: c, width: c.width, height: c.height, vector: false, close() {} }, { width: w, height: h }, false)
    const { canvas, g } = makeCanvas(size, size, false)
    g.drawImage(small, (size - w) >> 1, (size - h) >> 1)
    pngs.push({ size, data: new Uint8Array(await (await native(canvas, 'image/png')).arrayBuffer()) })
  }
  return new Blob([encodeIco(pngs)], { type: mimeOf('ico') })
}

/** Delay is in milliseconds. */
export async function encodeGif(frames: AsyncIterable<{ canvas: HTMLCanvasElement | OffscreenCanvas; delay: number }>, signal?: AbortSignal): Promise<Blob> {
  const { GIFEncoder, applyPalette, quantize } = await import('gifenc')
  const gif = GIFEncoder()
  for await (const { canvas, delay } of frames) {
    signal?.throwIfAborted()
    const g = canvas.getContext('2d') as CanvasRenderingContext2D
    const { data, width, height } = g.getImageData(0, 0, canvas.width, canvas.height)
    let clear = false
    for (let i = 3; i < data.length; i += 4) if (data[i] < 128) { clear = true; break }
    const format = clear ? 'rgba4444' : 'rgb565'
    const palette = quantize(data, 256, { format, oneBitAlpha: clear })
    const index = applyPalette(data, palette, format)
    const transparentIndex = clear ? palette.findIndex((p) => p[3] === 0) : -1
    gif.writeFrame(index, width, height, { palette, delay, dispose: clear ? 2 : -1, ...(transparentIndex >= 0 ? { transparent: true, transparentIndex } : {}) })
    await new Promise((r) => setTimeout(r)) // let the page breathe between frames
  }
  gif.finish()
  return new Blob([gif.bytes()], { type: 'image/gif' })
}

export interface Encoded { blob: Blob; width: number; height: number; /** Set when even the smallest try is over the limit. */ over?: boolean }

/** Resizes and saves. With a limit, lowers the quality first and then the size until the file fits. */
export async function savePicture(p: Picture, to: string, v: Values, limit = 0, signal?: AbortSignal): Promise<Encoded> {
  const box = targetSize(p.width, p.height, v)
  const white = to === 'jpg'
  const top = Number(v.quality) || 82
  const lossy = LOSSY.includes(to)
  let best: Encoded | undefined
  for (let scale = 1, round = 0; round < 12; round++) {
    signal?.throwIfAborted()
    const width = Math.max(1, Math.round(box.width * scale)), height = Math.max(1, Math.round(box.height * scale))
    const c = drawPicture(p, { width, height, crop: box.crop }, white)
    const full = { blob: await encodeCanvas(c, to, top), width, height }
    if (!limit || full.blob.size <= limit) return full
    best = !best || full.blob.size < best.blob.size ? full : best
    if (lossy) {
      const low = { blob: await encodeCanvas(c, to, Math.min(top, 35)), width, height }
      if (low.blob.size < best.blob.size) best = low
      if (low.blob.size <= limit) {
        let lo = Math.min(top, 35), hi = top, fit = low
        while (hi - lo > 4) {
          signal?.throwIfAborted()
          const mid = Math.round((lo + hi) / 2), blob = await encodeCanvas(c, to, mid)
          if (blob.size <= limit) { lo = mid; fit = { blob, width, height } } else hi = mid
        }
        return fit
      }
    }
    if (width <= 16 || height <= 16) break
    scale *= Math.min(0.85, Math.max(0.4, Math.sqrt(limit / best.blob.size) * 0.97))
  }
  return { ...best!, over: true }
}

export const overLimit = (name: string, e: Encoded, limit: number) => `${name} could not be made smaller than ${formatBytes(limit)}. The smallest try was ${formatBytes(e.blob.size)}.`

/** Makes a picture inside a document smaller without changing its type. Returns null when that would not help. */
export async function shrinkPicture(blob: Blob, kind: 'jpg' | 'png' | 'webp', maxSide: number, q: number): Promise<{ blob: Blob; width: number; height: number } | null> {
  const p = await loadPicture(new Blob([blob], { type: mimeOf(kind) })).catch(() => null)
  if (!p) return null
  try {
    const big = Math.max(p.width, p.height) > maxSide
    if (kind === 'png' && !big) return null
    const out = await savePicture(p, kind, { resize: 'fit', width: maxSide, height: maxSide, quality: q })
    return out.blob.size < blob.size * 0.95 ? out : null
  } finally { p.close() }
}
