// WOFF 1.0: the tables of a TTF or OTF, each compressed by itself. https://www.w3.org/TR/WOFF/
const pipe = async (b: Uint8Array<ArrayBuffer>, t: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer())
const pad = (n: number) => (n + 3) & ~3

export async function sfntToWoff(font: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const v = new DataView(font.buffer, font.byteOffset, font.byteLength)
  const count = v.getUint16(4)
  const tables = await Promise.all(Array.from({ length: count }, async (_, i) => {
    const e = 12 + i * 16, at = v.getUint32(e + 8), size = v.getUint32(e + 12)
    const raw = font.slice(at, at + size), small = await pipe(raw, new CompressionStream('deflate'))
    return { tag: v.getUint32(e), sum: v.getUint32(e + 4), size, data: small.length < size ? small : raw }
  }))
  const head = 44 + count * 20
  const out = new Uint8Array(head + tables.reduce((n, t) => n + pad(t.data.length), 0))
  const o = new DataView(out.buffer)
  o.setUint32(0, 0x774f4646)
  o.setUint32(4, v.getUint32(0))
  o.setUint32(8, out.length)
  o.setUint16(12, count)
  o.setUint32(16, 12 + count * 16 + tables.reduce((n, t) => n + pad(t.size), 0))
  o.setUint16(20, 1)
  let at = head
  tables.forEach((t, i) => {
    ;[t.tag, at, t.data.length, t.size, t.sum].forEach((x, k) => o.setUint32(44 + i * 20 + k * 4, x))
    out.set(t.data, at)
    at += pad(t.data.length)
  })
  return out
}

export async function woffToSfnt(font: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const v = new DataView(font.buffer, font.byteOffset, font.byteLength)
  const count = v.getUint16(12)
  const tables = await Promise.all(Array.from({ length: count }, async (_, i) => {
    const e = 44 + i * 20, at = v.getUint32(e + 4), packed = v.getUint32(e + 8), size = v.getUint32(e + 12)
    const raw = font.slice(at, at + packed)
    return { tag: v.getUint32(e), sum: v.getUint32(e + 16), data: packed < size ? await pipe(raw, new DecompressionStream('deflate')) : raw }
  }))
  const head = 12 + count * 16
  const out = new Uint8Array(head + tables.reduce((n, t) => n + pad(t.data.length), 0))
  const o = new DataView(out.buffer)
  const power = Math.floor(Math.log2(count))
  o.setUint32(0, v.getUint32(4))
  ;[count, 2 ** power * 16, power, count * 16 - 2 ** power * 16].forEach((x, k) => o.setUint16(4 + k * 2, x))
  let at = head
  tables.forEach((t, i) => {
    ;[t.tag, t.sum, at, t.data.length].forEach((x, k) => o.setUint32(12 + i * 16 + k * 4, x))
    out.set(t.data, at)
    at += pad(t.data.length)
  })
  return out
}
