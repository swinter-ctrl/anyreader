import { BlobReader, BlobWriter, configure, ERR_UNSUPPORTED_COMPRESSION, ZipReader, type FileEntry } from '@zip.js/zip.js'
import { baseName } from '../names'
import { ReaderError } from '../types'
import { PasswordError, type ArchiveEntry, type ArchiveReader } from './types'

// The browser's own DecompressionStream already works off the main thread.
configure({ useWebWorkers: false })

/** Reads entries straight from disk, so multi-gigabyte ZIPs open at once. */
export async function openZip(file: File, password?: string): Promise<ArchiveReader> {
  const reader = new ZipReader(new BlobReader(file))
  const raw = (await reader.getEntries()).filter((e): e is FileEntry => !e.directory)
  const sources = new Map<ArchiveEntry, FileEntry>()
  for (const e of raw) {
    sources.set(
      { path: e.filename.replaceAll('\\', '/').replace(/^\/+/, ''), size: e.uncompressedSize, modified: e.lastModDate, encrypted: e.encrypted },
      e,
    )
  }
  // libarchive knows the rarer methods, such as LZMA and BZip2
  let spare: Promise<ArchiveReader> | undefined
  const readWithSpare = async (entry: ArchiveEntry) => {
    const other = await (spare ??= import('./libarchive').then((m) => m.openLibarchive(file, password, 'ZIP')))
    const match = other.entries.find((e) => e.path === entry.path)
    if (!match) throw new ReaderError(`${baseName(entry.path)} uses a ZIP compression method that is not supported.`)
    return other.read(match)
  }
  return {
    format: 'ZIP',
    entries: [...sources.keys()],
    async read(entry) {
      try {
        const blob = await sources.get(entry)!.getData(new BlobWriter(), { password, checkSignature: true })
        return new File([blob], baseName(entry.path), { lastModified: entry.modified?.getTime() || undefined })
      } catch (e) {
        if (e instanceof Error && e.message === ERR_UNSUPPORTED_COMPRESSION) return readWithSpare(entry)
        if (entry.encrypted) throw new PasswordError(!!password)
        throw e
      }
    },
    close() {
      void reader.close()
      spare?.then((r) => r.close(), () => {})
    },
  }
}
