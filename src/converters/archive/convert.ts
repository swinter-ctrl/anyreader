import { openArchive } from '../../core/archive'
import { packArchive } from '../../core/archive/write'
import { makeZip, result, uniqueNames, type ZipItem } from '../../convert/files'
import type { Run } from '../../convert/types'

export const run: Run = async (job) => {
  const out: File[] = []
  for (const file of job.files) {
    const reader = await openArchive(file, (wrong) => job.askPassword(file.name, wrong))
    try {
      const items: ZipItem[] = []
      // Names that climb out of the folder are a known trick, so they are cut back
      const names = uniqueNames(reader.entries.map((e) => e.path.split('/').filter((p) => p && p !== '.' && p !== '..').join('/') || 'file'))
      for (const [i, e] of reader.entries.entries()) {
        job.signal.throwIfAborted()
        items.push({ path: names[i], data: await reader.read(e), modified: e.modified })
        job.progress((i + 1) / reader.entries.length / 2)
      }
      const blob = job.to === 'zip'
        ? await makeZip(items, { password: String(job.values.password ?? ''), signal: job.signal, progress: (n) => job.progress(0.5 + n / 2) })
        : await packArchive(items, job.to, job.signal, String(job.values.password ?? ''))
      out.push(result(blob, file.name, job.to))
    } finally { reader.close() }
  }
  return out
}
