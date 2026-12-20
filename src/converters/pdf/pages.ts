import { parsePages } from '../../convert/options'
import type { Job } from '../../convert/types'
import { ReaderError } from '../../core/types'

export function pickedPages(job: Job, count: number, name: string): number[] {
  const list = parsePages(String(job.values.pages ?? ''), count)
  if (!list) throw new ReaderError('These pages were not understood.', `Write numbers and ranges, such as 1-3, 5, 8-. ${name} has ${count} ${count === 1 ? 'page' : 'pages'}.`)
  return list
}
