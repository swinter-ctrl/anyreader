import { BlobReader, BlobWriter, ZipWriter } from '@zip.js/zip.js'
import { baseName, extOf, mimeOf } from '../core/names'

/** File name without its extension. */
export function stem(name: string): string {
  const base = baseName(name), ext = extOf(base)
  return base.toLowerCase().endsWith(`.${ext}`) && base.length > ext.length + 1 ? base.slice(0, -ext.length - 1) : base
}

/** Names the result after its source. A result of the same type gets "-new", so saving it does not replace the original. */
export function result(blob: Blob | Uint8Array | ArrayBuffer | string, source: string, ext: string, extra = ''): File {
  const name = `${stem(source)}${extra}.${ext}`
  return new File([blob as BlobPart], name.toLowerCase() === baseName(source).toLowerCase() ? `${stem(source)}${extra}-new.${ext}` : name, { type: mimeOf(ext) })
}

/** Makes repeated names different: photo.jpg, photo (2).jpg. */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>()
  return names.map((name) => {
    let out = name
    for (let n = 2; used.has(out.toLowerCase()); n++) {
      const slash = name.lastIndexOf('/'), dot = name.lastIndexOf('.')
      out = dot > slash + 1 ? `${name.slice(0, dot)} (${n})${name.slice(dot)}` : `${name} (${n})`
    }
    used.add(out.toLowerCase())
    return out
  })
}

// Packing these again takes time and saves nothing
const PACKED = /\.(jpe?g|png|webp|avif|heic|jxl|gif|mp[34]|m4[av]|webm|mkv|mov|ogg|opus|flac|zip|7z|rar|gz|xz|bz2|zst|cb[zr7]|docx|xlsx|pptx|epub|woff2?)$/i

export interface ZipItem { path: string; data: Blob; stored?: boolean; modified?: Date }

export async function makeZip(items: ZipItem[], opts: { password?: string; signal?: AbortSignal; progress?: (n: number) => void } = {}): Promise<Blob> {
  // Plain headers: e-book and Office readers are strict about the first entries.
  const zip = new ZipWriter(new BlobWriter('application/zip'), { extendedTimestamp: false, useWebWorkers: false })
  let done = 0
  for (const { path, data, stored, modified } of items) {
    opts.signal?.throwIfAborted()
    await zip.add(path, new BlobReader(data), {
      level: stored || PACKED.test(path) ? 0 : 6, lastModDate: modified, signal: opts.signal,
      ...(opts.password ? { password: opts.password, encryptionStrength: 3 as const } : {}),
    })
    opts.progress?.(++done / items.length)
  }
  return zip.close()
}

export const dataUrl = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader()
  r.onload = () => ok(r.result as string)
  r.onerror = () => no(r.error)
  r.readAsDataURL(b)
})
