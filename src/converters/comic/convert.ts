import { openArchive } from '../../core/archive'
import { decodeImage } from '../../core/images'
import { extOf } from '../../core/names'
import { ReaderError } from '../../core/types'
import { makeZip, result, uniqueNames, type ZipItem } from '../../convert/files'
import { loadPicture, savePicture } from '../../convert/pictures'
import type { Job, Run } from '../../convert/types'
import { pickPages } from '../../viewers/comic/pages'

export const run: Run = async (job) => {
  const out: File[] = []
  for (const file of job.files) out.push(await one(job, file))
  return out
}

async function one(job: Job, file: File): Promise<File> {
  const reader = await openArchive(file, (wrong) => job.askPassword(file.name, wrong))
  try {
    const pages = pickPages(reader.entries)
    if (!pages.length) throw new ReaderError('There are no pictures in this comic.')
    const broken = (path: string, what: string) => job.warn(`${file.name}: ${path.split('/').pop()} is damaged and was ${what}.`)
    const first = async (data: Blob, ext: string) => (await decodeImage(data, ext)).pages[0]()
    if (job.to === 'pdf') {
      const [{ PDFDocument }, { addPicturePage, finishPdf }] = await Promise.all([import('@cantoo/pdf-lib'), import('../../convert/pdf-write')])
      const pdf = await PDFDocument.create()
      for (const [i, e] of pages.entries()) {
        job.signal.throwIfAborted()
        const ext = extOf(e.path)
        const data = await reader.read(e)
        try { await addPicturePage(pdf, await first(data, ext), ext, job.values) } catch (err) {
          console.warn(err)
          broken(e.path, 'left out')
        }
        job.progress((i + 1) / pages.length)
      }
      if (!pdf.getPageCount()) throw new ReaderError('None of the pictures in this comic could be read.')
      return result(await finishPdf(pdf), file.name, 'pdf')
    }
    const type = String(job.values.pictures ?? 'keep')
    const items: ZipItem[] = []
    for (const [i, e] of reader.entries.entries()) {
      job.signal.throwIfAborted()
      const data = await reader.read(e)
      if (type === 'keep' || !pages.includes(e)) items.push({ path: e.path, data, modified: e.modified })
      else {
        const p = await first(data, extOf(e.path)).then(loadPicture).catch(() => null)
        if (!p) {
          broken(e.path, 'kept as it is')
          items.push({ path: e.path, data, modified: e.modified })
          continue
        }
        try { items.push({ path: e.path.replace(/\.[^.]+$/, `.${type}`), data: (await savePicture(p, type, job.values, 0, job.signal)).blob, modified: e.modified }) } finally { p.close() }
      }
      job.progress((i + 1) / reader.entries.length)
    }
    const names = uniqueNames(items.map((i) => i.path))
    return result(await makeZip(items.map((x, i) => ({ ...x, path: names[i] })), { signal: job.signal }), file.name, job.to)
  } finally { reader.close() }
}
