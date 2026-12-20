import { openZip } from '../../core/archive/zip'
import { extOf, formatBytes } from '../../core/names'
import { makeZip, result, type ZipItem } from '../../convert/files'
import { num } from '../../convert/options'
import { shrinkPicture } from '../../convert/pictures'
import type { Job, Run } from '../../convert/types'

const LEVELS: [name: string, side: number, quality: number][] = [['light', 2200, 80], ['medium', 1500, 65], ['strong', 1000, 45], ['least', 650, 30]]
const KIND: Record<string, 'jpg' | 'png' | 'webp'> = { jpg: 'jpg', jpeg: 'jpg', png: 'png', webp: 'webp' }

export const run: Run = async (job) => {
  const out: File[] = []
  for (const file of job.files) out.push(await one(job, file))
  return out
}

async function one(job: Job, file: File): Promise<File> {
  const limit = num(job.values, 'limit') * 1024
  const zip = await openZip(file)
  try {
    const items: ZipItem[] = []
    for (const e of zip.entries) items.push({ path: e.path, data: await zip.read(e), modified: e.modified, stored: e.path === 'mimetype' })
    const from = Math.max(0, LEVELS.findIndex(([name]) => name === job.values.squeeze))
    let best: Blob = file
    for (const [, side, q] of limit ? LEVELS.slice(from) : [LEVELS[from]]) {
      const next: ZipItem[] = []
      for (const [i, item] of items.entries()) {
        job.signal.throwIfAborted()
        const kind = KIND[extOf(item.path)]
        const small = kind && item.data.size > 12_000 ? await shrinkPicture(item.data, kind, side, q) : null
        next.push(small ? { ...item, data: small.blob } : item)
        job.progress((i + 1) / items.length)
      }
      const blob = await makeZip(next, { signal: job.signal })
      if (blob.size < best.size) best = blob
      if (!limit || best.size <= limit) break
    }
    if (limit && best.size > limit) job.warn(`${file.name} could not be made smaller than ${formatBytes(limit)}. The smallest try was ${formatBytes(best.size)}.`)
    else if (best.size > file.size * 0.97) job.warn(`${file.name} is already about as small as it gets. It has no large pictures to shrink.`)
    return result(best, file.name, job.to)
  } finally { zip.close() }
}
