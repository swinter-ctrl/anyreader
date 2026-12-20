type Child = Node | string | number | null | undefined | false
type Props = Record<string, unknown>

/** h('button.primary', { onclick }, 'Open'). Text is always escaped. */
export function h<T extends HTMLElement = HTMLElement>(tag: string, props?: Props | null, ...children: (Child | Child[])[]): T {
  const [name, ...classes] = tag.split('.')
  const el = document.createElement(name || 'div')
  if (classes.length) el.className = classes.join(' ')
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on') || k === 'value' || k === 'checked') (el as unknown as Props)[k] = v
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v)
    else el.setAttribute(k, v === true ? '' : String(v))
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false).map((c) => (c instanceof Node ? c : String(c))))
  return el as T
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  h('a', { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
}
