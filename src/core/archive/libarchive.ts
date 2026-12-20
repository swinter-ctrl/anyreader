import { Archive } from 'libarchive.js'
import { baseName, formatBytes } from '../names'
import { ReaderError } from '../types'
import { PasswordError, type ArchiveReader } from './types'

// libarchive can list encrypted 7z files but not decrypt them
const lockedSevenZip = () => new ReaderError('Locked 7z files are not supported yet.', 'Unpack it with 7-Zip first. Locked ZIP and RAR files do work here.')
const LIMIT = 1024 ** 3
const clean = (path: string) => path.replace(/^(\.?\/)+/, '')

/** 7z, TAR (any compression), ISO, CAB, LHA and more, through libarchive in a worker. */
export async function openLibarchive(file: File, password?: string, format = 'Archive'): Promise<ArchiveReader> {
  const worker = new Worker(new URL('vendor/libarchive/worker-bundle.js', document.baseURI), { type: 'module' })
  const crashed = new Promise<never>((_, reject) => worker.addEventListener('error', (e) => reject(new Error(e.message || 'The archive worker stopped.'))))
  crashed.catch(() => {})
  const guard = async <T>(p: Promise<T>) => {
    try { return await Promise.race([p, crashed]) } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      if (!/passphrase|password|encrypt/i.test(msg)) throw e
      throw format === '7-Zip' ? lockedSevenZip() : new PasswordError(!!password)
    }
  }

  try {
    Archive.init({ getWorker: () => worker })
    const archive = await guard(Archive.open(file))
    if (password) await archive.usePassword(password)
    const files = (await guard(archive.getFilesArray())) as { file: { name: string; size: number; lastModified: number }; path: string }[]
    const encrypted = !!(await archive.hasEncryptedData())
    if (encrypted && format === '7-Zip') throw lockedSevenZip()
    const total = files.reduce((n, f) => n + (f.file.size || 0), 0)

    // These formats are streams: reading one file means reading everything before it.
    // So unpack once and keep the result.
    let all: Promise<Map<string, File>> | null = null
    const readAll = () => (all ??= guard(archive.extractFiles()).then((tree) => {
      const out = new Map<string, File>()
      const walk = (node: object, prefix: string) => {
        for (const [k, v] of Object.entries(node)) {
          if (v instanceof File) out.set(clean(prefix + k), v)
          else if (v) walk(v, `${prefix}${k}/`)
        }
      }
      walk(tree, '')
      return out
    }))

    return {
      format,
      entries: files.map((f) => ({
        path: clean(f.path + f.file.name), size: f.file.size, encrypted,
        modified: f.file.lastModified ? new Date(f.file.lastModified / 1e6) : undefined,
      })),
      async read(entry) {
        if (total > LIMIT) throw new ReaderError('This archive is too big to unpack in the browser.', `It holds ${formatBytes(total)}. The limit for this format is ${formatBytes(LIMIT)}.`)
        const f = (await readAll()).get(entry.path)
        if (!f) throw new Error(`${baseName(entry.path)} could not be extracted.`)
        return new File([f], baseName(entry.path), { lastModified: entry.modified?.getTime() || undefined })
      },
      close: () => worker.terminate(),
    }
  } catch (e) {
    worker.terminate()
    throw e
  }
}
