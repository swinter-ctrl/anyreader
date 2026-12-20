import { result } from '../../convert/files'
import type { Run } from '../../convert/types'
import { sfntToWoff, woffToSfnt } from './woff'

export const run: Run = async (job) => {
  const woff2 = job.to === 'woff2' || job.exts.includes('woff2') ? await import('woff2-encoder') : null
  return Promise.all(job.files.map(async (file, i) => {
    const bytes = new Uint8Array(await file.arrayBuffer()), ext = job.exts[i]
    const plain = ext === 'woff' ? await woffToSfnt(bytes) : ext === 'woff2' ? new Uint8Array(await woff2!.decompress(bytes)) : bytes
    if (job.to === 'woff2') return result(await woff2!.compress(plain), file.name, 'woff2')
    if (job.to === 'woff') return result(await sfntToWoff(plain), file.name, 'woff')
    return result(plain, file.name, String.fromCharCode(...plain.subarray(0, 4)) === 'OTTO' ? 'otf' : 'ttf')
  }))
}
