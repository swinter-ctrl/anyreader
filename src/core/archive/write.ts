import type { ZipItem } from '../../convert/files'
import { makeTar } from './tar'

/** Packs files as 7z, TAR or TAR.GZ. ZIP is made in src/convert/files.ts. */
export async function packArchive(files: ZipItem[], kind: string, signal: AbortSignal, password = ''): Promise<Blob> {
  if (kind === 'tar') return makeTar(files)
  if (kind === 'tar.gz') return new Response(makeTar(files).stream().pipeThrough(new CompressionStream('gzip'), { signal })).blob()
  const worker = new Worker(new URL('./sevenzip.worker.ts', import.meta.url), { type: 'module' })
  try {
    return await new Promise<Blob>((ok, no) => {
      signal.addEventListener('abort', () => no(signal.reason), { once: true })
      worker.onerror = (e) => no(new Error(e.message || 'The archive worker stopped.'))
      worker.onmessage = ({ data }: MessageEvent<{ result?: Uint8Array<ArrayBuffer>; error?: string }>) => (data.result ? ok(new Blob([data.result])) : no(new Error(data.error)))
      worker.postMessage({ files: files.map((f) => ({ path: f.path, data: f.data, time: f.modified?.getTime() ?? 0 })), password })
    })
  } finally { worker.terminate() }
}
