import { readText } from '../../core/text'
import { ReaderError } from '../../core/types'
import { result } from '../../convert/files'
import { num } from '../../convert/options'
import type { Run } from '../../convert/types'
import { readCues, writeCues } from './cues'

export const run: Run = (job) => Promise.all(job.files.map(async (file) => {
  const cues = readCues(await readText(file))
  if (!cues.length) throw new ReaderError('No subtitles were found in this file.')
  return result(writeCues(cues, job.to, num(job.values, 'shift')), file.name, job.to)
}))
