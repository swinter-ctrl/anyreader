/**
 * Writes an uncompressed RAR 3 archive, for samples and tests only.
 * The published format description allows this: no RAR compression is involved.
 */
export function storedRar(files, crc32) {
  const block = (type, flags, body, data = Buffer.alloc(0)) => {
    const head = Buffer.alloc(7 + body.length)
    head[2] = type
    head.writeUInt16LE(flags, 3)
    head.writeUInt16LE(head.length, 5)
    body.copy(head, 7)
    head.writeUInt16LE(crc32(head.subarray(2)) & 0xffff, 0)
    return Buffer.concat([head, data])
  }
  const entry = ([name, data]) => {
    const n = Buffer.from(name), b = Buffer.alloc(25 + n.length)
    b.writeUInt32LE(data.length, 0)
    b.writeUInt32LE(data.length, 4)
    b[8] = 3 // made on Unix
    b.writeUInt32LE(crc32(data) >>> 0, 9)
    b.writeUInt32LE(((2026 - 1980) << 25) | (1 << 21) | (1 << 16), 13)
    b[17] = 20 // needs RAR 2.0
    b[18] = 0x30 // stored
    b.writeUInt16LE(n.length, 19)
    b.writeUInt32LE(0o100644, 21)
    n.copy(b, 25)
    return block(0x74, 0x8000, b, data)
  }
  return Buffer.concat([Buffer.from('526172211a0700', 'hex'), block(0x73, 0, Buffer.alloc(6)), ...files.map(entry), block(0x7b, 0x4000, Buffer.alloc(0))])
}
