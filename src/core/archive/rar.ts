import { baseName } from '../names'
import { ReaderError } from '../types'
import type { RarFailure, RarListing } from './rar-core'
import { PasswordError, type ArchiveReader } from './types'

export async function openRar(file: File, password?: string): Promise<ArchiveReader> {
  const worker = new Worker(new URL('./rar.worker.ts', import.meta.url), { type: 'module' })
  let seq = 0
  const waiting = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>()
  const failAll = (e: Error) => { for (const w of waiting.values()) w.reject(e); waiting.clear() }

  worker.onmessage = ({ data }: MessageEvent<{ id: number; result?: never; error?: RarFailure }>) => {
    const w = waiting.get(data.id)
    waiting.delete(data.id)
    if (!w) return
    if (data.error) w.reject(data.error.password ? new PasswordError(data.error.password === 'wrong') : new Error(data.error.message))
    else w.resolve(data.result as never)
  }
  worker.onerror = (e) => failAll(new Error(e.message || 'The RAR worker stopped.'))

  const call = <T>(msg: object, transfer: Transferable[] = []) =>
    new Promise<T>((resolve, reject) => {
      const id = ++seq
      waiting.set(id, { resolve, reject })
      worker.postMessage({ ...msg, id }, transfer)
    })

  try {
    const data = await file.arrayBuffer()
    const list = await call<RarListing>({ op: 'open', data, password }, [data])
    const sources = new Map(list.entries.map((e) => [e.path.replaceAll('\\', '/'), e.path]))

    type Out = { path: string; data: ArrayBuffer }[]
    let all: Promise<Map<string, ArrayBuffer>> | null = null
    const readAll = () => (all ??= call<Out>({ op: 'extract' }).then((fs) => new Map(fs.map((f) => [f.path, f.data]))))

    return {
      format: 'RAR',
      entries: list.entries.map((e) => ({ path: e.path.replaceAll('\\', '/'), size: e.size, encrypted: e.encrypted, modified: new Date(e.time) })),
      async read(entry) {
        const source = sources.get(entry.path)!
        let bytes: ArrayBuffer | undefined
        try {
          bytes = list.solid
            ? (await readAll()).get(source)
            : (await call<Out>({ op: 'extract', names: [source] }))[0]?.data
        } catch (e) {
          if (list.volume && !(e instanceof PasswordError)) {
            throw new ReaderError('This is one part of a multi-part RAR.', 'The file you picked continues in another part. Join the parts first, then open the result.')
          }
          throw e
        }
        if (!bytes) throw new Error(`${baseName(entry.path)} could not be extracted.`)
        return new File([bytes], baseName(entry.path), { lastModified: entry.modified?.getTime() || undefined })
      },
      close: () => { worker.terminate(); failAll(new Error('Archive closed')) },
    }
  } catch (e) {
    worker.terminate()
    throw e
  }
}
