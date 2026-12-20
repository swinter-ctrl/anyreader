import * as XLSX from 'xlsx'
import { ReaderError, type Mount } from '../../core/types'
import { h } from '../../ui/dom'
import { createGrid } from '../../ui/grid'
import './sheet.css'

export const mount: Mount = async (ctx) => {
  let book: XLSX.WorkBook
  try {
    book = XLSX.read(await ctx.file.arrayBuffer(), { dense: true, cellDates: true, cellNF: true })
  } catch (e) {
    if (/password/i.test(String(e))) throw new ReaderError('This workbook is locked with a password.', 'AnyReader cannot unlock Office files yet. Remove the password in Excel first.')
    throw e
  }
  const names = book.SheetNames.filter((_, i) => !book.Workbook?.Sheets?.[i]?.Hidden)
  const pane = h('div.sheet-pane')
  const tabs = h('div.sheet-tabs', { role: 'tablist', 'aria-label': 'Sheets' })
  const label = ctx.toolbar.text()
  ctx.root.append(h('div.sheet', null, pane, tabs))

  function show(name: string) {
    for (const t of tabs.children) t.setAttribute('aria-selected', String(t.textContent === name))
    const sheet = book.Sheets[name]
    const rows = (sheet['!data'] ?? []) as (XLSX.CellObject | undefined)[][]
    if (!sheet['!ref'] || !rows.length) {
      label.textContent = ''
      return pane.replaceChildren(h('p.dim', { style: 'padding:24px' }, 'This sheet is empty.'))
    }
    const range = XLSX.utils.decode_range(sheet['!ref'])
    const columns = Array.from({ length: range.e.c + 1 }, (_, c) => XLSX.utils.encode_col(c))
    label.textContent = `${rows.length.toLocaleString()} rows, ${columns.length} columns`
    pane.replaceChildren(createGrid({
      columns, rowCount: rows.length,
      cell(r, c) {
        const x = rows[r]?.[c]
        return !x || x.t === 'z' ? '' : (x.w ?? XLSX.utils.format_cell(x)).trim()
      },
    }))
  }
  tabs.append(...names.map((n) => h('button', { type: 'button', role: 'tab', onclick: () => show(n) }, n)))
  show(names[0])
}
