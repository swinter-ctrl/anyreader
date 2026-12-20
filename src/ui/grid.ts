import { clamp, h } from './dom'
import './grid.css'

export interface GridSource {
  columns: string[]
  rowCount: number
  /** Display value. Return '' for empty cells. */
  cell(row: number, col: number): string
  /** Right-align and sort as numbers. */
  numeric?(col: number): boolean
}

const ROW = 28
// Browsers clamp very tall elements, so past this height the scrollbar is scaled.
const MAX_HEIGHT = 12_000_000

/** Table that only renders what is on screen, so a million rows scroll smoothly. Click a header to sort. */
export function createGrid(src: GridSource, opts: { startIndex?: number } = {}): HTMLElement {
  const n = src.rowCount
  let order: Uint32Array | null = null
  let sort: { col: number; dir: 1 | -1 } | null = null
  const isNum = src.columns.map((_, c) => src.numeric?.(c) ?? guessNumeric(src, c))
  const widths = src.columns.map((name, c) => {
    let len = name.length + 2
    for (let r = 0; r < Math.min(n, 60); r++) len = Math.max(len, src.cell(r, c).length)
    return clamp(len * 7.6 + 22, 64, 340)
  })
  const gutter = String(n + (opts.startIndex ?? 1)).length * 8 + 20
  const lefts: number[] = []
  let total = gutter
  for (const w of widths) { lefts.push(total); total += w }

  const height = Math.min(n * ROW, MAX_HEIGHT)
  const head = h('div.grid-head', { role: 'row', style: { width: `${total}px` } })
  const body = h('div.grid-body', { role: 'rowgroup', style: { width: `${total}px`, height: `${height}px` } })
  const el = h('div.grid', { role: 'grid', tabindex: 0, 'aria-rowcount': n, 'aria-colcount': src.columns.length }, head, body)

  const row = (i: number) => (order ? order[i] : i)

  function sortBy(col: number) {
    const dir = sort?.col === col ? (sort.dir === 1 ? -1 : 0) : 1
    sort = dir ? { col, dir } : null
    if (!sort) order = null
    else {
      const d = sort.dir
      const keys = Array.from({ length: n }, (_, r) => src.cell(r, col))
      const nums = isNum[col] ? keys.map((k) => (k === '' ? NaN : toNumber(k))) : null
      const coll = new Intl.Collator(undefined, { numeric: true })
      order = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => {
        // Empty cells stay at the bottom in both directions.
        if (keys[a] === '' || keys[b] === '') return (keys[a] === '' ? 1 : 0) - (keys[b] === '' ? 1 : 0) || a - b
        return (nums ? nums[a] - nums[b] : coll.compare(keys[a], keys[b])) * d || a - b
      })
    }
    render()
  }

  function render() {
    const { scrollTop, scrollLeft, clientHeight, clientWidth } = el
    const room = clientHeight - ROW
    const scale = n * ROW > MAX_HEIGHT ? (n * ROW - room) / (height - room) : 1
    const top = scrollTop * scale
    const r0 = Math.max(0, Math.floor(top / ROW) - 4)
    const r1 = Math.min(n, Math.ceil((top + room) / ROW) + 4)
    let c0 = lefts.findIndex((l, c) => l + widths[c] > scrollLeft)
    if (c0 < 0) c0 = 0
    let c1 = c0
    while (c1 < lefts.length && lefts[c1] < scrollLeft + clientWidth) c1++

    head.replaceChildren(h('div.grid-gutter', { style: { width: `${gutter}px` } }))
    for (let c = c0; c < c1; c++) {
      const dir = sort?.col === c ? sort.dir : 0
      head.append(h('button.grid-th', {
        type: 'button', title: src.columns[c], role: 'columnheader', 'aria-sort': dir === 1 ? 'ascending' : dir === -1 ? 'descending' : 'none',
        style: { left: `${lefts[c]}px`, width: `${widths[c]}px`, textAlign: isNum[c] ? 'right' : 'left' }, onclick: () => sortBy(c),
      }, src.columns[c] + (dir === 1 ? ' ↑' : dir === -1 ? ' ↓' : '')))
    }
    const frag = document.createDocumentFragment()
    for (let i = r0; i < r1; i++) {
      const r = row(i)
      const line = h('div.grid-row', { role: 'row', 'aria-rowindex': i + 1, style: { transform: `translateY(${i * ROW - top + scrollTop}px)` } },
        h('div.grid-gutter', { style: { width: `${gutter}px` } }, r + (opts.startIndex ?? 1)))
      for (let c = c0; c < c1; c++) {
        const v = src.cell(r, c)
        line.append(h('div.grid-td', { role: 'gridcell', title: v.length > 24 ? v : undefined, style: { left: `${lefts[c]}px`, width: `${widths[c]}px`, textAlign: isNum[c] ? 'right' : 'left' } }, v))
      }
      frag.append(line)
    }
    body.replaceChildren(frag)
  }

  let queued = false
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; render() }) } }
  el.addEventListener('scroll', queue, { passive: true })
  new ResizeObserver(queue).observe(el)
  return el
}

const toNumber = (s: string) => Number(s.replace(/[,\s%$€£₹]/g, ''))

function guessNumeric(src: GridSource, col: number): boolean {
  let seen = 0
  for (let r = 0; r < Math.min(src.rowCount, 60); r++) {
    const v = src.cell(r, col)
    if (v === '') continue
    if (Number.isNaN(toNumber(v))) return false
    seen++
  }
  return seen > 0
}
