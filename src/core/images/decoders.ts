// Small decoders for formats browsers cannot draw. Pure functions, so they are easy to test.
export interface Pixels { width: number; height: number; data: Uint8ClampedArray }

function allocate(width: number, height: number): Pixels {
  if (!(width > 0 && height > 0) || width * height > 268_435_456) throw new Error(`unsupported image size ${width} × ${height}`)
  return { width, height, data: new Uint8ClampedArray(width * height * 4) }
}

/** https://qoiformat.org/qoi-specification.pdf */
export function decodeQoi(b: Uint8Array): Pixels {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const out = allocate(v.getUint32(4), v.getUint32(8))
  const index = new Uint8Array(256)
  let [r, g, bl, a] = [0, 0, 0, 255]
  let p = 14
  let run = 0
  for (let i = 0; i < out.data.length; i += 4) {
    if (run > 0) run--
    else if (p < b.length - 8) {
      const x = b[p++]
      if (x === 0xfe) { r = b[p++]; g = b[p++]; bl = b[p++] }
      else if (x === 0xff) { r = b[p++]; g = b[p++]; bl = b[p++]; a = b[p++] }
      else if (x >> 6 === 0) { r = index[x * 4]; g = index[x * 4 + 1]; bl = index[x * 4 + 2]; a = index[x * 4 + 3] }
      else if (x >> 6 === 1) { r = (r + ((x >> 4) & 3) - 2) & 255; g = (g + ((x >> 2) & 3) - 2) & 255; bl = (bl + (x & 3) - 2) & 255 }
      else if (x >> 6 === 2) {
        const y = b[p++], dg = (x & 63) - 32
        r = (r + dg - 8 + (y >> 4)) & 255; g = (g + dg) & 255; bl = (bl + dg - 8 + (y & 15)) & 255
      } else run = x & 63
      index.set([r, g, bl, a], ((r * 3 + g * 5 + bl * 7 + a * 11) % 64) * 4)
    }
    out.data[i] = r; out.data[i + 1] = g; out.data[i + 2] = bl; out.data[i + 3] = a
  }
  return out
}

/** Truecolour, greyscale and palette TGA, raw or run-length encoded. */
export function decodeTga(b: Uint8Array): Pixels {
  const type = b[2] & 7, rle = (b[2] & 8) !== 0
  const u16 = (at: number) => b[at] | (b[at + 1] << 8)
  const size = Math.ceil(b[16] / 8)
  if (type < 1 || type > 3) throw new Error(`unknown TGA type ${b[2]}`)
  const out = allocate(u16(12), u16(14))
  const { width, height } = out
  const topDown = (b[17] & 32) !== 0, mirrored = (b[17] & 16) !== 0
  const mapSize = Math.ceil(b[7] / 8), mapAt = 18 + b[0]
  let p = mapAt + (b[1] ? u16(5) * mapSize : 0)

  const colour = (at: number, bytes: number): number[] => {
    if (bytes === 1) return [b[at], b[at], b[at], 255]
    if (bytes === 2) { const c = u16(at); return [((c >> 10) & 31) * 255 / 31, ((c >> 5) & 31) * 255 / 31, (c & 31) * 255 / 31, 255] }
    return [b[at + 2], b[at + 1], b[at], bytes === 4 ? b[at + 3] : 255]
  }
  const read = (at: number) => (type === 1 ? colour(mapAt + ((size === 2 ? u16(at) : b[at]) - u16(3)) * mapSize, mapSize) : colour(at, size))
  const put = (i: number, c: number[]) => {
    const x = i % width, y = Math.floor(i / width)
    out.data.set(c, ((topDown ? y : height - 1 - y) * width + (mirrored ? width - 1 - x : x)) * 4)
  }
  const n = width * height
  for (let i = 0; i < n && p < b.length;) {
    if (!rle) { put(i++, read(p)); p += size; continue }
    const head = b[p++]
    let left = (head & 127) + 1
    if (head & 128) { const c = read(p); p += size; while (left-- && i < n) put(i++, c) }
    else while (left-- && i < n) { put(i++, read(p)); p += size }
  }
  return out
}

/** Netpbm P1 to P6: PBM, PGM and PPM, text and binary. */
export function decodePnm(b: Uint8Array): Pixels {
  let p = 2
  const kind = b[1] - 48
  if (b[0] !== 80 || !(kind >= 1 && kind <= 6)) throw new Error('not a PBM, PGM or PPM file')
  const space = (c: number) => c === 32 || (c >= 9 && c <= 13)
  const skip = () => {
    while (p < b.length && (space(b[p]) || b[p] === 35)) {
      if (b[p] === 35) while (p < b.length && b[p] !== 10) p++
      else p++
    }
  }
  const int = () => { skip(); let n = 0; while (b[p] >= 48 && b[p] <= 57) n = n * 10 + b[p++] - 48; return n }
  const out = allocate(int(), int())
  const colour = kind === 3 || kind === 6
  const max = kind === 1 || kind === 4 ? 1 : int()
  if (kind > 3) p++
  const level = () => ((kind < 4 ? int() : max > 255 ? (b[p++] << 8) | b[p++] : b[p++]) * 255) / max
  for (let y = 0; y < out.height; y++) {
    const rowStart = p
    for (let x = 0; x < out.width; x++) {
      let c: number[]
      if (kind === 4) c = Array(3).fill((b[rowStart + (x >> 3)] >> (7 - (x & 7))) & 1 ? 0 : 255)
      else if (kind === 1) { skip(); c = Array(3).fill(b[p++] === 49 ? 0 : 255) }
      else if (colour) c = [level(), level(), level()]
      else c = Array(3).fill(level())
      out.data.set([...c, 255], (y * out.width + x) * 4)
    }
    if (kind === 4) p = rowStart + Math.ceil(out.width / 8)
  }
  return out
}

/** Finds the biggest ordinary JPEG inside a camera RAW file. Lossless JPEG sensor data is skipped. */
export function largestJpeg(b: Uint8Array): Uint8Array | null {
  let best: Uint8Array | null = null
  let area = 0
  for (let i = b.indexOf(0xff); i >= 0 && i < b.length - 4; i = b.indexOf(0xff, i + 1)) {
    if (b[i + 1] !== 0xd8 || b[i + 2] !== 0xff) continue
    const found = measureJpeg(b, i)
    if (!found) continue
    if (found.area > area) { area = found.area; best = b.subarray(i, found.end) }
    i = found.end - 1
  }
  return best
}

function measureJpeg(b: Uint8Array, start: number): { area: number; end: number } | null {
  let p = start + 2
  let area = 0
  while (p < b.length - 9) {
    if (b[p] !== 0xff) return null
    const m = b[p + 1]
    if (m === 0xff) { p++; continue }
    const len = (b[p + 2] << 8) | b[p + 3]
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      if (m > 0xc2) return null
      area = ((b[p + 5] << 8) | b[p + 6]) * ((b[p + 7] << 8) | b[p + 8])
    }
    p += 2 + len
    if (m !== 0xda) continue
    // Compressed data runs until a marker that is neither stuffing nor a restart.
    while (p < b.length - 1 && !(b[p] === 0xff && b[p + 1] !== 0 && !(b[p + 1] >= 0xd0 && b[p + 1] <= 0xd7))) p++
    if (b[p + 1] === 0xd9) return area ? { area, end: p + 2 } : null
  }
  return null
}
