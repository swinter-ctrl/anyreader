import { parquetMetadataAsync, parquetReadObjects, parquetSchema } from 'hyparquet'
import { compressors } from 'hyparquet-compressors'
import type { Mount } from '../../core/types'
import { createGrid } from '../../ui/grid'

const LIMIT = 100_000

export const mount: Mount = async (ctx) => {
  const file = { byteLength: ctx.file.size, slice: (a: number, b?: number) => ctx.file.slice(a, b).arrayBuffer() }
  const metadata = await parquetMetadataAsync(file)
  const names = parquetSchema(metadata).children.map((c) => c.element.name)
  const total = Number(metadata.num_rows)
  const rows = (await parquetReadObjects({ file, metadata, compressors, rowEnd: Math.min(total, LIMIT) })) as Record<string, unknown>[]
  ctx.toolbar.text(`${total.toLocaleString()} rows, ${names.length} columns${total > LIMIT ? `, showing the first ${LIMIT.toLocaleString()}` : ''}`)
  ctx.root.append(createGrid({ columns: names, rowCount: rows.length, cell: (r, c) => show(rows[r][names[c]]) }))
}

function show(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return v.toISOString().replace('T', ' ').replace(/(\.000)?Z$/, '')
  if (v instanceof Uint8Array) return `${v.length} bytes`
  if (typeof v === 'object') return JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? String(x) : x))
  return String(v)
}
