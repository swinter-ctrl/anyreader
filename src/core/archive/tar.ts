import type { ZipItem } from '../../convert/files'

const text = new TextEncoder()
const LARGEST = 0o77777777777

function header(path: string, size: number, modified: Date | undefined, type: string): Uint8Array<ArrayBuffer> {
  const b = new Uint8Array(512)
  const put = (s: string, at: number, max: number) => b.set(text.encode(s).subarray(0, max), at)
  const octal = (n: number, at: number, width: number) => put(n.toString(8).padStart(width - 1, '0'), at, width - 1)
  put(path, 0, 100)
  octal(0o644, 100, 8)
  octal(0, 108, 8)
  octal(0, 116, 8)
  octal(size > LARGEST ? 0 : size, 124, 12)
  octal(Math.max(0, Math.floor((modified?.getTime() || 0) / 1000)), 136, 12)
  put('        ', 148, 8) // the sum counts its own field as spaces
  put(type, 156, 1)
  put('ustar\u000000', 257, 8)
  octal(b.reduce((n, x) => n + x, 0), 148, 7)
  b[154] = 0
  return b
}

/** One "length key=value" record. The length counts its own digits. */
function record(key: string, value: string): string {
  const rest = text.encode(` ${key}=${value}\n`).length
  let n = rest + String(rest).length
  n = rest + String(n).length
  return `${n} ${key}=${value}\n`
}

const filler = (size: number) => new Uint8Array((512 - (size % 512)) % 512)

/** Writes a TAR. Long names and names outside ASCII go in PAX records, which every current tool reads. */
export function makeTar(items: ZipItem[]): Blob {
  const parts: BlobPart[] = []
  for (const { path, data, modified } of items) {
    const extra = (/^[\x20-\x7e]{1,100}$/.test(path) ? '' : record('path', path)) + (data.size > LARGEST ? record('size', String(data.size)) : '')
    if (extra) {
      const b = text.encode(extra)
      parts.push(header('PaxHeader', b.length, modified, 'x'), b, filler(b.length))
    }
    parts.push(header(path.replace(/[^\x20-\x7e]/g, '_'), data.size, modified, '0'), data, filler(data.size))
  }
  parts.push(new Uint8Array(1024))
  return new Blob(parts)
}
