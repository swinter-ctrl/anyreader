import { makeZip, result, uniqueNames } from '../../convert/files'
import type { Run } from '../../convert/types'

export const run: Run = async (job) => {
  const names = uniqueNames(job.files.map((f) => f.name))
  const items = job.files.map((data, i) => ({ path: names[i], data, modified: new Date(data.lastModified) }))
  const blob = job.to === 'zip'
    ? await makeZip(items, { password: String(job.values.password ?? ''), signal: job.signal, progress: job.progress })
    : await (await import('../../core/archive/write')).packArchive(items, job.to, job.signal, String(job.values.password ?? ''))
  return [result(blob, job.files.length > 1 ? 'files' : job.files[0].name, job.to)]
}
