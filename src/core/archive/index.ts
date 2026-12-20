import { sniff } from '../detect'
import { extOf } from '../names'
import { ReaderError } from '../types'
import { PasswordError, type ArchiveEntry, type ArchiveReader } from './types'
export * from './types'

type Opener = (file: File, password?: string) => Promise<ArchiveReader>

const zip: Opener = async (f, p) => (await import('./zip')).openZip(f, p)
const rar: Opener = async (f, p) => (await import('./rar')).openRar(f, p)
const lib = (label: string): Opener => async (f, p) => (await import('./libarchive')).openLibarchive(f, p, label)

/** One compressed file becomes a one-entry archive. A compressed TAR goes on to libarchive. */
const single = (kind: string): Opener => async (file, password) => {
  const inner = await (await import('./single')).decompress(file, kind)
  if (inner.isTar) return lib(`TAR.${kind.toUpperCase()}`)(inner.file, password)
  return virtualArchive(kind.toUpperCase(), [{ path: inner.file.name, file: inner.file }])
}

/** Presents loose files, such as a dropped folder, as an archive. */
export function virtualArchive(format: string, files: { path: string; file: File }[]): ArchiveReader {
  const map = new Map<ArchiveEntry, File>(files.map(({ path, file }) => [{ path, size: file.size, modified: new Date(file.lastModified) }, file]))
  return { format, entries: [...map.keys()], read: async (e) => map.get(e)!, close() {} }
}

/** Openers to try in order. The content decides, not the file name. */
function openersFor(kind: string | null, ext: string): Opener[] {
  switch (kind) {
    case 'zip': return [zip, lib('ZIP')]
    case 'rar': return [rar, lib('RAR')]
    case '7z': return [lib('7-Zip')]
    case 'gz': case 'bz2': case 'xz': case 'zst': return [single(kind)]
    default: return [lib((kind ?? ext).toUpperCase())]
  }
}

export type AskPassword = (wrong: boolean) => Promise<string | null>

export async function openArchive(file: File, ask: AskPassword): Promise<ArchiveReader> {
  if (!file.size) throw new ReaderError('This file is empty.', 'It may be an unfinished download.')
  const kind = sniff(new Uint8Array(await file.slice(0, 4096).arrayBuffer()))
  let first: unknown
  for (const open of openersFor(kind, extOf(file.name))) {
    try {
      const reader = await withPassword(open, file, ask)
      if (reader.entries.length || kind) return reader
      reader.close()
      first ??= new Error('no files found')
    } catch (e) {
      if (e instanceof ReaderError) throw e
      first ??= e
      console.warn('[archive]', e)
    }
  }
  throw new ReaderError('This archive could not be opened.', `It may be damaged or incomplete. Details: ${first instanceof Error ? first.message : first}`)
}

async function withPassword(open: Opener, file: File, ask: AskPassword) {
  let password: string | undefined
  for (;;) {
    let reader: ArchiveReader | undefined
    try {
      reader = await open(file, password)
      // Test the password on the smallest locked file, so a wrong one is caught now and not on page 40.
      const locked = reader.entries.filter((e) => e.encrypted && e.size > 0).sort((a, b) => a.size - b.size)[0]
      if (locked) {
        if (!password) throw new PasswordError(false)
        await reader.read(locked)
      }
      return reader
    } catch (e) {
      reader?.close()
      if (!(e instanceof PasswordError)) throw e
      const next = await ask(!!password)
      if (next === null) throw new ReaderError('This archive is locked.', 'Open it again when you have the password.')
      password = next
    }
  }
}
