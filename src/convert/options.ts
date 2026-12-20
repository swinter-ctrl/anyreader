import type { Option } from './types'

export type Values = Record<string, string | number | boolean>

export const num = (v: Values, id: string) => Number(v[id]) || 0

/** Width and height controls shared by pictures, PDF pages drawn as pictures, and comics. */
export const sizeOptions = (when: (to: string) => boolean = () => true, modes = ['keep', 'fit', 'percent', 'exact', 'stretch']): Option[] => {
  const labels: Record<string, string> = {
    keep: 'Keep the size', fit: 'Fit inside a width and height', percent: 'By percent', exact: 'Exact size, cut the edges to fit', stretch: 'Exact size, stretch to fit',
  }
  const boxed = (m: unknown) => m === 'fit' || m === 'exact' || m === 'stretch'
  return [
    { id: 'resize', label: 'Size', kind: 'select', default: 'keep', choices: modes.map((value) => ({ value, label: labels[value] })), when: (_, to) => when(to) },
    { id: 'width', label: 'Width', kind: 'number', default: '', min: 1, max: 16384, unit: 'px', placeholder: 'Any', when: (v, to) => when(to) && boxed(v.resize) },
    { id: 'height', label: 'Height', kind: 'number', default: '', min: 1, max: 16384, unit: 'px', placeholder: 'Any', when: (v, to) => when(to) && boxed(v.resize) },
    { id: 'percent', label: 'Scale', kind: 'number', default: 50, min: 1, max: 400, unit: '%', when: (v, to) => when(to) && v.resize === 'percent' },
  ]
}

export const quality = (when: (to: string) => boolean, value = 82): Option =>
  ({ id: 'quality', label: 'Quality', kind: 'range', default: value, min: 10, max: 100, when: (_, to) => when(to) })

export const maxSize = (when: (to: string) => boolean, unit: 'KB' | 'MB' = 'KB'): Option =>
  ({ id: 'limit', label: 'Largest file size', kind: 'number', default: '', min: 1, unit, placeholder: 'No limit', when: (_, to) => when(to) })

export interface Box { width: number; height: number; /** Part of the source to draw. */ crop?: { x: number; y: number; width: number; height: number } }

/** Works out the new size in pixels. "Fit" never enlarges. */
export function targetSize(w: number, h: number, v: Values): Box {
  const round = (n: number) => Math.max(1, Math.round(n))
  const bw = num(v, 'width'), bh = num(v, 'height')
  if (v.resize === 'percent') { const s = (num(v, 'percent') || 100) / 100; return { width: round(w * s), height: round(h * s) } }
  if (!bw && !bh) return { width: w, height: h }
  if (v.resize === 'fit') {
    const s = Math.min(1, bw ? bw / w : Infinity, bh ? bh / h : Infinity)
    return { width: round(w * s), height: round(h * s) }
  }
  if (v.resize !== 'exact' && v.resize !== 'stretch') return { width: w, height: h }
  const width = round(bw || (bh * w) / h), height = round(bh || (bw * h) / w)
  if (v.resize === 'stretch') return { width, height }
  const s = Math.max(width / w, height / h)
  const cw = width / s, ch = height / s
  return { width, height, crop: { x: (w - cw) / 2, y: (h - ch) / 2, width: cw, height: ch } }
}

/** "1-3, 5, 8-" becomes zero-based page indexes. Order and repeats are kept. Null when it cannot be read. */
export function parsePages(text: string, count: number): number[] | null {
  if (!text.trim()) return Array.from({ length: count }, (_, i) => i)
  const out: number[] = []
  for (const part of text.split(/[,;]/).map((s) => s.trim()).filter(Boolean)) {
    const m = /^(\d*)\s*(-|–)?\s*(\d*)$/.exec(part)
    if (!m || (!m[1] && !m[3])) return null
    const a = m[1] ? Number(m[1]) : 1
    const b = m[2] ? (m[3] ? Number(m[3]) : count) : a
    if (a < 1 || b < 1 || a > count) return null
    const end = Math.min(b, count)
    for (let i = a; a <= end ? i <= end : i >= end; i += a <= end ? 1 : -1) out.push(i - 1)
  }
  return out.length ? out : null
}

/** Video encoders want even sides. */
export const makeEven = (n: number) => Math.max(2, Math.round(n / 2) * 2)
