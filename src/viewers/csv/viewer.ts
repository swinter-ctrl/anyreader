import Papa from 'papaparse'
import { readText } from '../../core/text'
import { ReaderError, type Mount } from '../../core/types'
import { createGrid } from '../../ui/grid'

export const mount: Mount = async (ctx) => {
  const text = await readText(ctx.file)
  const delimiter = { tsv: '\t', psv: '|' }[ctx.ext] ?? ''
  const { data, meta } = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: 'greedy' })
  if (!data.length) throw new ReaderError('This table is empty.')
  const width = data.reduce((n, r) => Math.max(n, r.length), 0)
  let header = true
  const names: Record<string, string> = { ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' }
  const label = ctx.toolbar.text()
  const button = ctx.toolbar.button('table', 'First row is a heading', () => { header = !header; render() })

  function render() {
    button.setActive(header)
    const first = header ? 1 : 0
    const columns = Array.from({ length: width }, (_, i) => (header ? data[0][i] : '') || `Column ${i + 1}`)
    label.textContent = `${(data.length - first).toLocaleString()} rows, ${width} columns, ${names[meta.delimiter] ?? meta.delimiter} separated`
    ctx.root.replaceChildren(createGrid({ columns, rowCount: data.length - first, cell: (r, c) => data[r + first][c] ?? '' }))
  }
  render()
}
