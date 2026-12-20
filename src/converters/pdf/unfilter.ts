/** Undoes PNG row filters, which PDF uses for pictures stored without JPEG. */
export function unfilter(b: Uint8Array, row: number, rows: number, step: number): Uint8Array {
  const out = new Uint8Array(row * rows)
  for (let y = 0; y < rows; y++) {
    const kind = b[y * (row + 1)], from = y * (row + 1) + 1, to = y * row
    for (let x = 0; x < row; x++) {
      const left = x >= step ? out[to + x - step] : 0
      const up = y ? out[to + x - row] : 0
      const corner = y && x >= step ? out[to + x - row - step] : 0
      let add = 0
      if (kind === 1) add = left
      else if (kind === 2) add = up
      else if (kind === 3) add = (left + up) >> 1
      else if (kind === 4) {
        const p = left + up - corner, a = Math.abs(p - left), c = Math.abs(p - up), d = Math.abs(p - corner)
        add = a <= c && a <= d ? left : c <= d ? up : corner
      }
      out[to + x] = b[from + x] + add
    }
  }
  return out
}
