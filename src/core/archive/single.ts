import { sniff } from '../detect'
import { baseName } from '../names'

/** Unpacks .gz, .bz2, .xz and .zst files that hold a single compressed file. */
export async function decompress(file: File, kind: string): Promise<{ file: File; isTar: boolean }> {
  const blob = await unpack(file, kind)
  const head = new Uint8Array(await blob.slice(0, 512).arrayBuffer())
  const name = baseName(file.name).replace(/\.(gz|bz2|xz|zst)$/i, '') || 'content'
  return { file: new File([blob], name, { lastModified: file.lastModified }), isTar: sniff(head) === 'tar' }
}

async function unpack(file: File, kind: string): Promise<Blob> {
  const bytes = async () => new Uint8Array(await file.arrayBuffer())
  switch (kind) {
    case 'gz': return new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).blob()
    case 'xz': {
      const { XzReadableStream } = await import('xz-decompress')
      return new Response(new XzReadableStream(file.stream())).blob()
    }
    case 'zst': return new Blob([(await import('fzstd')).decompress(await bytes()) as Uint8Array<ArrayBuffer>])
    case 'bz2': {
      // This library sets window.bz2 instead of exporting
      await import('bz2')
      return new Blob([(window as unknown as { bz2: Bz2 }).bz2.decompress(await bytes())])
    }
  }
  throw new Error(`${kind} is not a single-file format`)
}

interface Bz2 { decompress(data: Uint8Array): Uint8Array<ArrayBuffer> }
