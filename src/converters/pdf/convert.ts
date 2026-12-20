import { makeZip, result } from '../../convert/files'
import { num } from '../../convert/options'
import { encodeCanvas } from '../../convert/pictures'
import { openPdf } from '../../core/pdf'
import { ReaderError } from '../../core/types'
import type { Job, Run } from '../../convert/types'
import { pickedPages } from './pages'

export const run: Run = async (job) => {
  if (job.to === 'pdf') return (await import('./edit')).editPdf(job)
  const out: File[] = []
  for (const file of job.files) out.push(...(await one(job, file)))
  return out
}

async function one(job: Job, file: File): Promise<File[]> {
  const { to, values: v } = job
  const { doc, destroy } = await openPdf(file, (wrong) => job.askPassword(file.name, wrong))
  try {
    const pages = pickedPages(job, doc.numPages, file.name)
    if (['txt', 'md', 'html', 'docx'].includes(to)) {
      const { pageHtml } = await import('./text')
      let html = ''
      for (const [i, n] of pages.entries()) {
        job.signal.throwIfAborted()
        html += await pageHtml(await doc.getPage(n + 1))
        job.progress((i + 1) / pages.length)
      }
      if (!html) throw new ReaderError('There is no text in this PDF.', 'Its pages are probably scanned pictures. AnyReader cannot read text from pictures yet.')
      const { fromHtml } = await import('../../convert/documents')
      return [result(await fromHtml(html, to, file.name), file.name, to)]
    }
    const type = to === 'cbz' ? 'jpg' : to
    const files: File[] = []
    const digits = String(doc.numPages).length
    for (const [i, n] of pages.entries()) {
      job.signal.throwIfAborted()
      const page = await doc.getPage(n + 1)
      const rotation = (page.rotate + num(v, 'turn')) % 360
      let viewport = page.getViewport({ scale: num(v, 'dpi') / 72, rotation })
      const most = Math.max(viewport.width, viewport.height)
      if (most > 10_000) viewport = page.getViewport({ scale: ((num(v, 'dpi') / 72) * 10_000) / most, rotation })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      await page.render({ canvas, viewport }).promise
      files.push(result(await encodeCanvas(canvas, type, num(v, 'quality') || 85), file.name, type, `-${String(n + 1).padStart(digits, '0')}`))
      page.cleanup()
      job.progress((i + 1) / pages.length)
    }
    // Reading order follows the chosen order, so number by position
    return to === 'cbz' ? [result(await makeZip(files.map((f, i) => ({ path: `${String(i + 1).padStart(4, '0')}.jpg`, data: f }))), file.name, 'cbz')] : files
  } finally { destroy() }
}
