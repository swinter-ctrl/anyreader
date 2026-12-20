import initSqlJs, { type Database, type SqlValue } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'
import type { Mount } from '../../core/types'
import { h } from '../../ui/dom'
import { createGrid } from '../../ui/grid'
import './sqlite.css'

const LIMIT = 50_000
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`

export const mount: Mount = async (ctx) => {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl })
  const db: Database = new SQL.Database(new Uint8Array(await ctx.file.arrayBuffer()))
  ctx.onClose(() => db.close())
  const tables = (db.exec("select name from sqlite_master where type in ('table','view') and name not like 'sqlite_%' order by name")[0]?.values ?? []).map((r) => String(r[0]))

  const label = ctx.toolbar.text()
  const sql = h<HTMLTextAreaElement>('textarea', { rows: 2, spellcheck: 'false', 'aria-label': 'SQL query' })
  const out = h('div.db-out')
  const list = h('nav.db-tables', { 'aria-label': 'Tables' }, tables.map((t) => h('button', { type: 'button', onclick: () => open(t) }, t)))
  ctx.root.append(h('div.db', null, list, h('div.db-main', null,
    h('form.db-query', { onsubmit: (e: Event) => { e.preventDefault(); run() } }, sql, h('button.primary', { title: 'Ctrl+Enter' }, 'Run')), out)))
  sql.onkeydown = (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run() } }

  function open(table: string) {
    for (const b of list.children) b.toggleAttribute('aria-current', b.textContent === table)
    sql.value = `select * from ${quote(table)}`
    run()
  }
  function run() {
    try {
      const stmt = db.prepare(sql.value)
      const rows: SqlValue[][] = []
      try { while (rows.length < LIMIT && stmt.step()) rows.push(stmt.get()) } finally {
        const columns = stmt.getColumnNames()
        stmt.free()
        label.textContent = `${rows.length === LIMIT ? 'First ' : ''}${rows.length.toLocaleString()} rows`
        out.replaceChildren(columns.length
          ? createGrid({ columns, rowCount: rows.length, cell: (r, c) => show(rows[r][c]) })
          : h('p.db-note', null, 'Done. This changed the copy in memory, not your file.'))
      }
    } catch (e) {
      label.textContent = ''
      out.replaceChildren(h('p.db-note.bad', { role: 'alert' }, e instanceof Error ? e.message : String(e)))
    }
  }
  if (tables.length) open(tables[0])
  else out.append(h('p.db-note', null, 'This database has no tables.'))
}

const show = (v: SqlValue) => (v === null ? '' : v instanceof Uint8Array ? `${v.length} bytes` : String(v))
