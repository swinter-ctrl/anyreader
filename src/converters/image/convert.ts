import { decodeImage } from '../../core/images'

import { result } from '../../convert/files'
import { makeEven, num, targetSize } from '../../convert/options'
import { drawPicture, encodeGif, loadPicture, overLimit, savePicture } from '../../convert/pictures'
import { ReaderError } from '../../core/types'
import type { Job, Run } from '../../convert/types'

const KEEP: Record<string, string> = { jpeg: 'jpg', jfif: 'jpg', jpe: 'jpg', tif: 'tiff', apng: 'png' }
const WRITABLE = ['jpg', 'png', 'webp', 'avif', 'jxl', 'gif', 'tiff', 'bmp', 'ico']

export const run: Run = async (job) => {
  if (job.to === 'pdf') return toPdf(job)
  const out: File[] = []
  for (const [i, file] of job.files.entries()) {
    const ext = job.exts[i]
    const type = KEEP[ext] ?? ext
    const to = job.to !== 'same' ? job.to : WRITABLE.includes(type) ? type : 'jpg'
    const moving = ['gif', 'apng', 'webp', 'png'].includes(ext) ? await openFrames(file, ext) : null
    if (to === 'mp4' || to === 'webm') {
      if (!moving) throw new ReaderError('This picture does not move.', 'Only animated GIF, PNG and WebP files can become a video. Some browsers cannot read their frames; Chrome and Edge can.')
      const { framesToVideo } = await import('../../convert/media')
      out.push(result(await framesToVideo(frames(moving, job, true), to, job.signal), file.name, to))
      continue
    }
    if (moving && to === 'gif') {
      out.push(result(await encodeGif(frames(moving, job), job.signal), file.name, 'gif'))
      continue
    }
    if (moving) { moving.decoder.close(); job.warn(`${file.name} is animated. ${to.toUpperCase()} holds its first frame. Choose GIF or MP4 to keep the movement.`) }
    const image = await decodeImage(file, ext)
    if (image.note) job.warn(`${file.name}: the preview stored by the camera was used.`)
    for (const [n, page] of image.pages.entries()) {
      job.signal.throwIfAborted()
      const p = await loadPicture(await page())
      try {
        const limit = num(job.values, 'limit') * 1024
        const saved = await savePicture(p, to, job.values, limit, job.signal)
        if (saved.over) job.warn(overLimit(file.name, saved, limit))
        out.push(result(saved.blob, file.name, to, image.pages.length > 1 ? `-${n + 1}` : ''))
      } finally { p.close() }
      job.progress((n + 1) / image.pages.length)
    }
  }
  return out
}

async function toPdf(job: Job): Promise<File[]> {
  const [{ PDFDocument }, { addPicturePage, finishPdf }] = await Promise.all([import('@cantoo/pdf-lib'), import('../../convert/pdf-write')])
  const pdf = await PDFDocument.create()
  for (const [i, file] of job.files.entries()) {
    for (const page of (await decodeImage(file, job.exts[i])).pages) {
      job.signal.throwIfAborted()
      await addPicturePage(pdf, await page(), job.exts[i], job.values)
    }
    job.progress((i + 1) / job.files.length)
  }
  return [result(await finishPdf(pdf), job.files[0].name, 'pdf')]
}

interface Moving { decoder: ImageDecoder; count: number }

/** Frames of an animated picture, or null when it stands still or the browser cannot tell. */
async function openFrames(file: File, ext: string): Promise<Moving | null> {
  if (!('ImageDecoder' in globalThis)) return null
  try {
    const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type: ext === 'apng' ? 'image/png' : `image/${ext}` })
    await decoder.completed
    await decoder.tracks.ready
    const count = decoder.tracks.selectedTrack?.frameCount ?? 1
    if (count > 1) return { decoder, count }
    decoder.close()
  } catch { /* shown as a still picture */ }
  return null
}

async function* frames({ decoder, count }: Moving, job: Job, video = false) {
  try {
    for (let i = 0; i < count; i++) {
      job.signal.throwIfAborted()
      const { image } = await decoder.decode({ frameIndex: i })
      const p = { source: image, width: image.displayWidth, height: image.displayHeight, vector: false, close() {} }
      const box = targetSize(p.width, p.height, job.values)
      const canvas = drawPicture(p, video ? { ...box, width: makeEven(box.width), height: makeEven(box.height) } : box, video)
      const delay = (image.duration ?? 100_000) / 1000
      image.close()
      yield { canvas, delay: delay || 100 }
      job.progress((i + 1) / count)
    }
  } finally { decoder.close() }
}
