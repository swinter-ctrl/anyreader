import * as XLSX from 'xlsx'
import { readText } from '../../core/text'
import { ReaderError } from '../../core/types'
import { htmlPage } from '../../convert/documents'
import { result, stem } from '../../convert/files'
import type { Run } from '../../convert/types'
import { escapeHtml } from '../../viewers/richtext/escape'
import { cellOf, fromJson, textOf, toJson, toMarkdown, toSeparated, type Cell, type Table } from './tables'

export const run: Run = async (job) => {
  const { to, values: v } = job
  const out: File[] = []
  for (const [i, file] of job.files.entries()) {
    job.signal.throwIfAborted()
    const tables = await read(file, job.exts[i])
    if (!tables.length) throw new ReaderError('There is no table in this file.')
    const header = v.header !== false
    if (to === 'xlsx' || to === 'ods') out.push(result(workbook(tables, to), file.name, to))
    else if (to === 'csv' || to === 'tsv') {
      for (const t of tables) {
        const text = toSeparated(t.rows, to === 'tsv' ? '\t' : String(v.separator || ','))
        out.push(result((v.bom && to === 'csv' ? '\ufeff' : '') + text, file.name, to, tables.length > 1 ? `-${t.name.replace(/[\\/:*?"<>|]/g, '_')}` : ''))
      }
    } else if (to === 'json') {
      const data = tables.length > 1 ? Object.fromEntries(tables.map((t) => [t.name, toJson(t.rows, header)])) : toJson(tables[0].rows, header)
      out.push(result(JSON.stringify(data, null, 2) + '\n', file.name, 'json'))
    } else if (to === 'md') {
      out.push(result(tables.map((t) => (tables.length > 1 ? `## ${t.name}\n\n` : '') + toMarkdown(t.rows, header)).join('\n'), file.name, 'md'))
    } else {
      const body = tables.map((t) => `${tables.length > 1 ? `<h2>${escapeHtml(t.name)}</h2>` : ''}<table>${t.rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(textOf(c))}</td>`).join('')}</tr>`).join('\n')}</table>`).join('\n')
      out.push(result(htmlPage(body, stem(file.name)), file.name, 'html'))
    }
    job.progress((i + 1) / job.files.length)
  }
  return out
}

async function read(file: File, ext: string): Promise<Table[]> {
  const one = (rows: Cell[][]): Table[] => [{ name: stem(file.name), rows }]
  switch (ext) {
    case 'csv': case 'tsv': case 'psv': {
      const { default: Papa } = await import('papaparse')
      const { data } = Papa.parse<string[]>((await readText(file)).replace(/^\ufeff/, ''), { skipEmptyLines: 'greedy', delimiter: ext === 'tsv' ? '\t' : ext === 'psv' ? '|' : '' })
      return one(data.map((r) => r.map(cellOf)))
    }
    case 'json': return one(fromJson(parseJson(await readText(file))))
    case 'ndjson': case 'jsonl': return one(fromJson((await readText(file)).split(/\r?\n/).filter((l) => l.trim()).map(parseJson)))
    case 'parquet': {
      const [{ parquetReadObjects }, { compressors }] = await Promise.all([import('hyparquet'), import('hyparquet-compressors')])
      const source = { byteLength: file.size, slice: (a: number, b?: number) => file.slice(a, b).arrayBuffer() }
      return one(fromJson(((await parquetReadObjects({ file: source, compressors })) as Record<string, unknown>[]).map((r) => Object.fromEntries(Object.entries(r).map(([k, x]) => [k, simple(x)])))))
    }
    case 'sqlite': case 'sqlite3': case 'db': case 'db3': case 's3db': {
      const [{ default: init }, { default: wasm }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')])
      const db = new (await init({ locateFile: () => wasm })).Database(new Uint8Array(await file.arrayBuffer()))
      try {
        const names = (db.exec("select name from sqlite_master where type in ('table','view') and name not like 'sqlite_%' order by name")[0]?.values ?? []).map((r) => String(r[0]))
        return names.map((name) => {
          const q = db.prepare(`select * from "${name.replaceAll('"', '""')}"`)
          const rows: Cell[][] = []
          while (q.step()) rows.push(q.get().map((x) => (x instanceof Uint8Array ? `${x.length} bytes` : x)))
          rows.unshift(q.getColumnNames())
          q.free()
          return { name, rows }
        })
      } finally { db.close() }
    }
  }
  let book: XLSX.WorkBook
  try { book = XLSX.read(await file.arrayBuffer(), { cellDates: true, UTC: true }) } catch (e) {
    if (/password/i.test(String(e))) throw new ReaderError('This workbook is locked with a password.', 'Remove the password in Excel first.')
    throw e
  }
  return book.SheetNames.map((name) => ({ name, rows: XLSX.utils.sheet_to_json<Cell[]>(book.Sheets[name], { header: 1, raw: true, defval: null, UTC: true }) })).filter((t) => t.rows.length)
}

const simple = (x: unknown) => (typeof x === 'bigint' ? (Number.isSafeInteger(Number(x)) ? Number(x) : String(x)) : x instanceof Date ? textOf(x) : x instanceof Uint8Array ? `${x.length} bytes` : typeof x === 'object' && x ? JSON.stringify(x, (_, y) => (typeof y === 'bigint' ? String(y) : y)) : x)

function parseJson(text: string): unknown {
  try { return JSON.parse(text.replace(/^\ufeff/, '')) } catch (e) { throw new ReaderError('This JSON has a mistake in it.', e instanceof Error ? e.message : undefined) }
}

function workbook(tables: Table[], to: 'xlsx' | 'ods'): ArrayBuffer {
  const book = XLSX.utils.book_new()
  const used = new Set<string>()
  for (const t of tables) {
    // Excel allows 31 characters, none of these, and no repeats
    const base = t.name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet'
    let name = base
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 27)} ${n}`
    used.add(name.toLowerCase())
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(t.rows.map((r) => r.map((c) => (typeof c === 'string' ? c.slice(0, 32_767) : c))), { cellDates: true, UTC: true }), name)
  }
  return XLSX.write(book, { type: 'array', bookType: to, compression: true })
}
