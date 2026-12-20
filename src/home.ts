import { openConverter, openFile, openFiles } from './app'
import { converters } from './convert/registry'
import { viewers } from './core/registry'
import { load, save } from './core/store'
import { GROUPS } from './core/types'
import { h } from './ui/dom'
import { icon } from './ui/icons'

const SAMPLES = [
  ['how-it-works.cbr', 'a short comic'],
  ['planets.csv', 'a table'],
  ['notes.md', 'a document'],
  ['gear.stl', 'a 3D model'],
] as const

export function createHome(): HTMLElement {
  const picker = h<HTMLInputElement>('input', { type: 'file', multiple: true, hidden: true, 'aria-hidden': 'true' })
  picker.onchange = () => {
    void openFiles([...(picker.files ?? [])].map((file) => ({ path: file.name, file })))
    picker.value = ''
  }
  const folder = h<HTMLInputElement>('input', { type: 'file', webkitdirectory: true, hidden: true, 'aria-hidden': 'true' })
  folder.onchange = () => {
    void openFiles([...(folder.files ?? [])].map((file) => ({ path: file.webkitRelativePath || file.name, file })))
    folder.value = ''
  }

  const sample = async (name: string) => {
    const res = await fetch(`samples/${name}`)
    if (res.ok) await openFile(new File([await res.blob()], name))
  }

  const count = new Set(viewers.flatMap((v) => v.extensions)).size
  return h('main.home', null,
    h('header.home-bar', null,
      h('span.wordmark', null, 'AnyReader'),
      h('button.tool', { type: 'button', title: 'Switch theme', 'aria-label': 'Switch theme', onclick: toggleTheme }, icon('theme'))),
    h('section.drop', null,
      h('h1', null, 'Open any file'),
      h('p', null, 'Drop it here, paste it, or pick it. It is read inside this tab and never uploaded.'),
      h('div.drop-actions', null,
        h('button.primary', { type: 'button', onclick: () => picker.click() }, 'Choose files'),
        h('button', { type: 'button', onclick: () => folder.click() }, 'Choose a folder'),
        h('button', { type: 'button', onclick: () => void openConverter() }, 'Convert or resize')),
      h('p.samples', null, 'No file at hand? Try ', SAMPLES.flatMap(([file, label], i) => [
        i ? ', ' : '', h('button.link', { type: 'button', onclick: () => void sample(file) }, label),
      ]), '.'),
      picker, folder),
    h('section.tools-list', null, h('h2', null, 'Convert and resize'),
      ...[...converters].sort((a, b) => Number(!!a.fallback) - Number(!!b.fallback) || a.name.localeCompare(b.name)).map((c) => h('div.format-group', null, h('h3', null, c.name), h('p', null, c.description)))),
    formatList(count),
    h('footer.home-foot', null, 'Free and open source under the MIT licence. Works offline after the first visit.'))
}

function formatList(count: number) {
  const search = h<HTMLInputElement>('input.format-search', { type: 'search', placeholder: 'Find a format, e.g. heic', 'aria-label': 'Find a format' })
  const none = h('p.dim', { hidden: true, role: 'status' })
  const rows = GROUPS.map((group) => {
    const items = viewers.filter((v) => v.group === group)
    return h('section.format-group', null, h('h3', null, group),
      h('div', null, items.map((v) => h('div.format', { 'data-find': `${v.name} ${group}`.toLowerCase() },
        h('p', null, h('strong', null, v.name), ' ', v.description),
        h('p.exts', null, v.extensions.map((e) => h('span.ext', null, e)))))))
  })
  search.oninput = () => {
    const q = search.value.trim().toLowerCase().replace(/^\./, '')
    let shown = 0
    for (const row of rows) {
      let any = false
      for (const f of row.querySelectorAll<HTMLElement>('.format')) {
        let hit = !q || f.dataset.find!.includes(q)
        for (const x of f.querySelectorAll('.ext')) {
          const match = !!q && x.textContent!.startsWith(q)
          x.classList.toggle('hit', match)
          hit ||= match
        }
        f.hidden = !hit
        any ||= hit
      }
      row.hidden = !any
      if (any) shown++
    }
    none.hidden = shown > 0
    none.textContent = `No viewer for “${q}” yet. You can still open the file as text or hex.`
  }
  return h('section.formats', null,
    h('div.formats-head', null, h('h2', null, `${count} file types`), search),
    ...rows, none)
}

export function applyTheme() {
  const t = load<'light' | 'dark' | null>('theme', null)
  if (t) document.documentElement.dataset.theme = t
}

function toggleTheme() {
  const root = document.documentElement
  const now = root.dataset.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  root.dataset.theme = now === 'dark' ? 'light' : 'dark'
  save('theme', root.dataset.theme)
}
