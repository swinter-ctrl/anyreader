import type { ArchiveEntry, ArchiveReader } from '../../core/archive/types'
import { baseName, comparePaths, extOf, formatBytes } from '../../core/names'
import { viewersFor } from '../../core/registry'
import { ReaderError, type ViewerContext } from '../../core/types'
import { download, h } from '../../ui/dom'
import { icon } from '../../ui/icons'
import './archive.css'

const MAX_ROWS = 2000

/** Folder-by-folder listing. Also used for dropped folders. */
export function mountBrowser(ctx: ViewerContext, archive: ArchiveReader) {
  ctx.onClose(() => archive.close())
  let folder = ''
  const total = archive.entries.reduce((n, e) => n + e.size, 0)
  ctx.toolbar.text(`${archive.format}, ${archive.entries.length.toLocaleString()} ${archive.entries.length === 1 ? 'file' : 'files'}, ${formatBytes(total)}`)
  const filter = ctx.toolbar.input('Find a file', { type: 'search' })
  const path = h('nav.arc-path', { 'aria-label': 'Folder' })
  const list = h('div.arc-list')
  const status = h('p.arc-status', { role: 'status' })
  ctx.root.append(h('div.arc', null, path, status, list))

  async function use(entry: ArchiveEntry, then: (f: File) => unknown) {
    status.textContent = `Unpacking ${baseName(entry.path)}…`
    status.classList.remove('bad')
    try {
      const file = await archive.read(entry)
      status.textContent = ''
      if (!ctx.signal.aborted) await then(file)
    } catch (e) {
      console.warn(e)
      status.classList.add('bad')
      status.textContent = e instanceof ReaderError ? [e.message, e.hint].filter(Boolean).join(' ') : `${baseName(entry.path)} could not be unpacked. It may be damaged.`
    }
  }

  function render() {
    const q = filter.value.trim().toLowerCase()
    path.replaceChildren(
      h('button.link', { type: 'button', onclick: () => go('') }, ctx.file.name),
      ...folder.split('/').filter(Boolean).flatMap((part, i, all) => [' / ', h('button.link', { type: 'button', onclick: () => go(all.slice(0, i + 1).join('/') + '/') }, part)]))

    const folders = new Map<string, number>()
    const files: ArchiveEntry[] = []
    for (const e of archive.entries) {
      if (q) { if (e.path.toLowerCase().includes(q)) files.push(e); continue }
      if (!e.path.startsWith(folder)) continue
      const rest = e.path.slice(folder.length), cut = rest.indexOf('/')
      if (cut < 0) files.push(e)
      else folders.set(rest.slice(0, cut), (folders.get(rest.slice(0, cut)) ?? 0) + 1)
    }
    files.sort((a, b) => comparePaths(a.path, b.path))

    const rows: HTMLElement[] = [...folders].sort(([a], [b]) => comparePaths(a, b)).map(([name, n]) =>
      h('div.arc-row', null,
        h('button.arc-open', { type: 'button', onclick: () => go(`${folder}${name}/`) }, icon('folder'), h('span', null, name)),
        h('span.arc-size', null, `${n} ${n === 1 ? 'file' : 'files'}`)))
    for (const e of files.slice(0, MAX_ROWS)) {
      rows.push(h('div.arc-row', null,
        h('button.arc-open', { type: 'button', onclick: () => void use(e, ctx.open) },
          icon(viewersFor(extOf(e.path))[0]?.icon ?? 'file'), h('span', null, q ? e.path : baseName(e.path)), e.encrypted && icon('lock')),
        h('span.arc-size', null, formatBytes(e.size)),
        h('button.tool', { type: 'button', title: 'Save', 'aria-label': `Save ${baseName(e.path)}`, onclick: () => void use(e, (f) => download(f, f.name)) }, icon('download'))))
    }
    if (files.length > MAX_ROWS) rows.push(h('p.dim', null, `Showing the first ${MAX_ROWS.toLocaleString()} of ${files.length.toLocaleString()}. Use “Find a file” to narrow it down.`))
    if (!rows.length) rows.push(h('p.dim', null, q ? `Nothing matches “${filter.value}”.` : 'This archive is empty.'))
    list.replaceChildren(...rows)
  }
  function go(to: string) { folder = to; filter.value = ''; render(); ctx.root.scrollTop = 0 }

  filter.oninput = render
  ctx.onKey((e) => {
    if (e.key === 'Backspace' && folder) { go(folder.replace(/[^/]+\/$/, '')); return true }
  })
  // Step into a lone top folder, which most archives have
  const tops = new Set(archive.entries.map((e) => e.path.slice(0, e.path.indexOf('/') + 1)))
  if (tops.size === 1) folder = [...tops][0]
  render()
}
