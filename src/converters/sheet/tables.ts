export type Cell = string | number | boolean | Date | null
export interface Table { name: string; rows: Cell[][] }

/** A number only when writing it back gives the same text. So 007, 1e5 and long IDs stay as they are. */
export const cellOf = (s: string): Cell => (s !== '' && s.length < 16 && /^-?\d/.test(s) && String(Number(s)) === s ? Number(s) : s)

export const textOf = (c: Cell | undefined): string => {
  if (c === null || c === undefined) return ''
  if (c instanceof Date) return Number.isNaN(c.getTime()) ? '' : c.toISOString().replace(/T00:00:00\.000Z$/, '').replace('T', ' ').replace(/\.000Z$/, '')
  return String(c)
}

/** Lists of records become rows. Values that are lists or records themselves are kept as JSON text. */
export function fromJson(data: unknown): Cell[][] {
  const plain = (v: unknown): Cell => (v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : (v as string | number | boolean))
  const list = Array.isArray(data) ? data : data && typeof data === 'object' ? (Object.values(data).find((v) => Array.isArray(v) && typeof v[0] === 'object') as unknown[] | undefined) ?? [data] : [data]
  if (list.every((r) => Array.isArray(r))) return (list as unknown[][]).map((r) => r.map(plain))
  if (!list.some((r) => r && typeof r === 'object')) return [['value'], ...list.map((v) => [plain(v)])]
  const names = [...new Set(list.flatMap((r) => (r && typeof r === 'object' ? Object.keys(r) : [])))]
  return [names, ...list.map((r) => names.map((n) => plain((r as Record<string, unknown> | null)?.[n])))]
}

export function toJson(rows: Cell[][], header: boolean): unknown[] {
  const value = (c: Cell | undefined) => (c instanceof Date ? textOf(c) : c ?? null)
  if (!header) return rows.map((r) => r.map(value))
  const used = new Map<string, number>()
  const names = (rows[0] ?? []).map((c, i) => {
    const name = textOf(c) || `column${i + 1}`, n = (used.get(name) ?? 0) + 1
    used.set(name, n)
    return n > 1 ? `${name}_${n}` : name
  })
  // fromEntries, because a column may be called __proto__
  return rows.slice(1).map((r) => Object.fromEntries(names.map((n, i) => [n, value(r[i])])))
}

export function toSeparated(rows: Cell[][], sep: string): string {
  const quote = (s: string) => (s.includes(sep) || /["\r\n]/.test(s) || s !== s.trim() ? `"${s.replaceAll('"', '""')}"` : s)
  const width = Math.max(0, ...rows.map((r) => r.length))
  return rows.map((r) => Array.from({ length: width }, (_, i) => quote(textOf(r[i]))).join(sep)).join('\r\n') + '\r\n'
}

export function toMarkdown(rows: Cell[][], header: boolean): string {
  const width = Math.max(1, ...rows.map((r) => r.length))
  const line = (r: Cell[]) => `| ${Array.from({ length: width }, (_, i) => textOf(r[i]).replaceAll('\\', '\\\\').replaceAll('|', '\\|').replace(/\r?\n/g, '<br>')).join(' | ')} |`
  const [head, body] = header ? [rows[0] ?? [], rows.slice(1)] : [[], rows]
  return [line(head), `|${' --- |'.repeat(width)}`, ...body.map(line)].join('\n') + '\n'
}
