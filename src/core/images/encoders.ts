// Small writers for formats that browsers cannot save. Pure functions, so they are easy to test.
import type { Pixels } from './decoders'

/** 32-bit BMP when anything is see-through, 24-bit otherwise. */
export function encodeBmp({ width, height, data }: Pixels): Uint8Array<ArrayBuffer> {
  let alpha = false
  for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) { alpha = true; break }
  const head = alpha ? 14 + 108 : 14 + 40
  const step = alpha ? 4 : 3
  const row = alpha ? width * 4 : Math.ceil((width * 3) / 4) * 4
  const out = new Uint8Array(head + row * height)
  const v = new DataView(out.buffer)
  out.set([0x42, 0x4d])
  v.setUint32(2, out.length, true)
  v.setUint32(10, head, true)
  v.setUint32(14, head - 14, true)
  v.setInt32(18, width, true)
  v.setInt32(22, height, true)
  v.setUint16(26, 1, true)
  v.setUint16(28, step * 8, true)
  v.setUint32(34, row * height, true)
  v.setInt32(38, 2835, true)
  v.setInt32(42, 2835, true)
  if (alpha) {
    v.setUint32(30, 3, true)
    ;[0xff0000, 0xff00, 0xff, 0xff000000, 0x73524742].forEach((m, i) => v.setUint32(54 + i * 4, m, true))
  }
  for (let y = 0; y < height; y++) {
    let o = head + (height - 1 - y) * row
    for (let x = 0, i = y * width * 4; x < width; x++, i += 4, o += step) {
      out[o] = data[i + 2]
      out[o + 1] = data[i + 1]
      out[o + 2] = data[i]
      if (alpha) out[o + 3] = data[i + 3]
    }
  }
  return out
}

/** An ICO file holding PNG pictures, smallest first. Sides are at most 256. */
export function encodeIco(pngs: { size: number; data: Uint8Array }[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(6 + pngs.length * 16 + pngs.reduce((n, p) => n + p.data.length, 0))
  const v = new DataView(out.buffer)
  v.setUint16(2, 1, true)
  v.setUint16(4, pngs.length, true)
  let at = 6 + pngs.length * 16
  pngs.forEach(({ size, data }, i) => {
    const e = 6 + i * 16
    out[e] = out[e + 1] = size >= 256 ? 0 : size
    v.setUint16(e + 4, 1, true)
    v.setUint16(e + 6, 32, true)
    v.setUint32(e + 8, data.length, true)
    v.setUint32(e + 12, at, true)
    out.set(data, at)
    at += data.length
  })
  return out
}

/** EXIF orientation of a JPEG, 1 when there is none. */
export function jpegOrientation(b: Uint8Array): number {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let p = 2
  while (p + 10 < b.length && b[p] === 0xff) {
    const m = b[p + 1], len = v.getUint16(p + 2)
    if (m === 0xda) break
    if (m === 0xe1 && v.getUint32(p + 4) === 0x45786966) {
      const t = p + 10
      if (t + 8 > b.length) break
      const le = b[t] === 0x49
      const ifd = t + v.getUint32(t + 4, le)
      if (ifd + 2 > b.length) break
      const n = v.getUint16(ifd, le)
      for (let i = 0; i < n && ifd + 14 + i * 12 <= b.length; i++) {
        const e = ifd + 2 + i * 12
        if (v.getUint16(e, le) === 0x112) return v.getUint16(e + 8, le) || 1
      }
      return 1
    }
    p += 2 + len
  }
  return 1
}
