import { detect } from '../core/detect'
import { formatBytes } from '../core/names'
import { knownExtensions } from '../core/registry'
import { ReaderError } from '../core/types'
import { askPassword } from '../ui/dialog'
import { download, h } from '../ui/dom'
import { icon, type IconName } from '../ui/icons'
import './convert.css'
import type { Values } from './options'
import { converters, labelOf, routesFor, type Route } from './registry'
import type { Option } from './types'

interface Row { file: File; ext: string; routes: Route[]; error?: string }

export interface ConvertView { el: HTMLElement; add(files: File[]): Promise<void>; close(): void }

const iconButton = (name: IconName, label: string, onclick: () => void, disabled = false) =>
  h('button.tool', { type: 'button', title: label, 'aria-label': label, onclick, disabled }, icon(name))

/** The convert screen. Files of one kind share a panel with one format choice. */
export function createConvertView(open: (file: File) => void): ConvertView {
  const groups = new Map<string, Group>()
  const picker = h<HTMLInputElement>('input', { type: 'file', multiple: true, hidden: true, 'aria-hidden': 'true' })
  picker.onchange = () => { void add([...(picker.files ?? [])]); picker.value = '' }
  const choose = () => picker.click()
  const empty = h('div.cv-empty', null,
    h('h1', null, 'Convert or resize files'),
    h('p', null, 'Drop files here or pick them. The work happens in this tab, and nothing is uploaded.'),
    h('button.primary', { type: 'button', onclick: choose }, 'Choose files'))
  const list = h('div.cv-groups')
  const more = h('button.cv-more', { type: 'button', onclick: choose, hidden: true }, 'Add more files')
  const el = h('div.cv', null, h('div.cv-page', null, empty, list, more, picker))

  async function add(files: File[]) {
    const found = await Promise.all(files.map(async (file): Promise<Row> => {
      const { ext } = await detect(file, knownExtensions)
      return { file, ext, routes: routesFor(ext) }
    }))
    for (const row of found) {
      const kind = converters.find((c) => c.from.includes(row.ext)) ?? converters.at(-1)!
      let group = groups.get(kind.id)
      if (!group) {
        group = new Group(kind.name, open, () => { groups.delete(kind.id); group!.el.remove(); sync() })
        groups.set(kind.id, group)
        list.append(group.el)
      }
      group.rows.push(row)
    }
    for (const g of groups.values()) g.draw()
    sync()
  }
  function sync() {
    empty.hidden = groups.size > 0
    more.hidden = groups.size === 0
  }
  return { el, add, close: () => { for (const g of groups.values()) g.stop() } }
}

class Group {
  rows: Row[] = []
  readonly el: HTMLElement
  private to = ''
  private values: Values = {}
  private run?: AbortController
  private done: { file: File; from: number }[] = []
  private notes: string[] = []
  private touched = false
  private name: string
  private open: (file: File) => void
  private remove: () => void
  private head = h('h2')
  private files = h('ul.cv-files')
  private settings = h('div.cv-settings')
  private status = h('div.cv-status')
  private results = h('div.cv-results', { 'aria-live': 'polite' })

  constructor(name: string, open: (file: File) => void, remove: () => void) {
    this.name = name
    this.open = open
    this.remove = remove
    this.el = h('section.cv-group', { 'aria-label': name }, this.head,
      h('div.cv-cols', null, h('div.cv-left', null, this.files, this.results), h('div.cv-right', null, this.settings, this.status)))
  }

  stop() { this.run?.abort() }

  private route = (row: Row) => row.routes.find((r) => r.to === this.to)

  /** The one converter that can join the files, when the format allows it. */
  private joiner() {
    const all = this.rows.map(this.route)
    const c = all[0]?.converter
    return this.rows.length > 1 && c?.join?.[this.to] && all.every((r) => r?.converter === c) ? c : undefined
  }
  private joins = () => !!this.joiner() && !!this.values.join

  draw() {
    const targets = [...new Set(this.rows.flatMap((r) => r.routes.map((x) => x.to)))]
    if (!targets.includes(this.to)) this.pick(targets[0])
    else if (!this.touched) this.values.join = !!this.joiner()?.joined?.includes(this.to)
    this.head.textContent = this.rows.length > 1 ? `${this.name}, ${this.rows.length} files` : this.name
    this.drawFiles()
    this.drawSettings(targets)
    this.drawStatus()
    this.drawResults()
  }

  private pick(to: string) {
    this.to = to
    this.touched = false
    for (const o of this.options()) if (!(o.id in this.values)) this.values[o.id] = o.default
    this.values.join = !!this.joiner()?.joined?.includes(to)
  }

  private options(): Option[] {
    const all = [...new Set(this.rows.map(this.route).map((r) => r?.converter))].flatMap((c) => c?.options ?? [])
    return all.filter((o, i) => all.findIndex((x) => x.id === o.id) === i)
  }

  private drawFiles() {
    const busy = !!this.run, order = this.joins()
    this.files.replaceChildren(...this.rows.map((row, i) => h('li', null,
      h('div.cv-file', null,
        h('span.cv-name', { title: row.file.name }, row.file.name),
        h('span.cv-size', null, formatBytes(row.file.size)),
        order && iconButton('up', `Move ${row.file.name} up`, () => this.move(i, -1), busy || i === 0),
        order && iconButton('down', `Move ${row.file.name} down`, () => this.move(i, 1), busy || i === this.rows.length - 1),
        iconButton('close', `Remove ${row.file.name}`, () => this.drop(row), busy)),
      !this.route(row) && h('p.cv-problem', null, `A ${row.ext.toUpperCase()} file cannot become ${labelOf(this.to)}. It will be left out.`),
      row.error && h('p.cv-problem', { role: 'alert' }, row.error))))
  }
  private move(i: number, d: number) {
    const [row] = this.rows.splice(i, 1)
    this.rows.splice(i + d, 0, row)
    this.drawFiles()
    const buttons = this.files.children[i + d].querySelectorAll<HTMLButtonElement>('.tool')
    ;(buttons[d < 0 ? 0 : 1].disabled ? buttons[d < 0 ? 1 : 0] : buttons[d < 0 ? 0 : 1]).focus()
  }
  private drop(row: Row) {
    this.rows = this.rows.filter((r) => r !== row)
    if (this.rows.length) this.draw()
    else this.remove()
  }

  private drawSettings(targets: string[]) {
    const busy = !!this.run
    const radio = `cv-${this.name}`
    const formats = h('fieldset.cv-formats', { disabled: busy }, h('legend', null, 'Convert to'), targets.map((to) => {
      const shrinks = this.rows.some((r) => r.routes.some((x) => x.to === to && x.converter.id === 'shrink'))
      return h('label', null, h('input', { type: 'radio', name: radio, checked: to === this.to, onchange: () => { this.pick(to); this.refresh() } }), h('span', null, labelOf(to) + (shrinks ? ', smaller' : '')))
    }))
    const note = this.rows.map(this.route).find((r) => r?.converter.notes?.[this.to])?.converter.notes?.[this.to]
    const joiner = this.joiner()
    const fields = this.options().filter((o) => !o.when || o.when(this.values, this.to)).map((o) => this.field(o, busy))
    this.settings.replaceChildren(formats, ...[
      note && h('p.cv-note', null, note),
      joiner && this.field({ id: 'join', label: joiner.join![this.to], kind: 'check', default: false }, busy),
      ...fields,
    ].filter((x) => x instanceof HTMLElement))
  }

  private field(o: Option, busy: boolean): HTMLElement {
    const id = `cv-${this.name}-${o.id}`.replace(/\W+/g, '-')
    const value = this.values[o.id] ?? o.default
    const hint = o.hint && h('p.cv-hint', { id: `${id}-hint` }, o.hint)
    const common = { id, disabled: busy, 'aria-describedby': o.hint ? `${id}-hint` : undefined }
    const set = (v: string | number | boolean) => { this.values[o.id] = v }
    if (o.kind === 'check') {
      return h('div.cv-field.cv-check', null, h('label', null,
        h<HTMLInputElement>('input', { ...common, type: 'checkbox', checked: !!value, onchange: (e: Event) => { if (o.id === 'join') this.touched = true; set((e.target as HTMLInputElement).checked); this.refresh() } }), h('span', null, o.label)), hint)
    }
    let control: HTMLElement
    if (o.kind === 'select') {
      const s = h<HTMLSelectElement>('select', { ...common, onchange: () => { set(s.value); this.refresh() } }, o.choices!.map((c) => h('option', { value: c.value }, c.label)))
      for (const [i, x] of [...s.options].entries()) x.value = o.choices![i].value
      s.value = String(value)
      control = s
    } else if (o.kind === 'range') {
      const out = h('output', { for: id }, value as number)
      control = h('div.cv-unit', null, h('input', { ...common, type: 'range', min: o.min, max: o.max, value, oninput: (e: Event) => { const v = Number((e.target as HTMLInputElement).value); set(v); out.textContent = String(v) } }), out)
    } else {
      control = h('div.cv-unit', null, h('input', {
        ...common, type: o.kind, value, min: o.min, max: o.max, step: o.kind === 'number' ? 'any' : undefined, placeholder: o.placeholder, autocomplete: o.kind === 'password' ? 'new-password' : 'off',
        oninput: (e: Event) => set((e.target as HTMLInputElement).value),
        onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter') void this.start() },
      }), o.unit && h('span', null, o.unit))
    }
    return h('div.cv-field', null, h('label', { for: id }, o.label), control, hint)
  }

  /** Redraws after a change and puts the keyboard back where it was. */
  private refresh() {
    const a = document.activeElement as HTMLInputElement | null
    const inside = a && this.settings.contains(a)
    this.draw()
    if (!inside) return
    ;(a.id ? document.getElementById(a.id) : this.settings.querySelector<HTMLElement>('input[type=radio]:checked'))?.focus()
  }

  private drawStatus() {
    const n = this.rows.filter(this.route).length
    if (this.run) {
      const bar = h<HTMLProgressElement>('progress', { max: 1, 'aria-label': 'Progress' })
      this.status.replaceChildren(bar, h('p.cv-hint', { role: 'status' }, 'Working…'), h('button', { type: 'button', onclick: () => this.stop() }, 'Cancel'))
    } else {
      const prints = this.to === 'pdf' && this.rows.some((r) => ['document', 'slides'].includes(this.route(r)?.converter.id ?? ''))
      const label = prints ? 'Print to PDF' : this.joins() ? 'Make one file' : n > 1 ? `Convert ${n} files` : 'Convert'
      this.status.replaceChildren(h('button.primary', { type: 'button', disabled: !n, onclick: () => void this.start() }, label))
    }
  }

  private drawResults() {
    const all = this.done
    const saved = (d: { file: File; from: number }) => {
      if (!d.from) return ''
      const change = Math.round((d.file.size / d.from - 1) * 100)
      if (change > 300) return `${Math.round(d.file.size / d.from)} times the size`
      return change < 0 ? `${-change}% smaller` : change > 0 ? `${change}% larger` : 'same size'
    }
    this.results.replaceChildren(...[
      all.length > 0 && h('div.cv-results-head', null, h('h3', null, all.length > 1 ? `${all.length} new files` : 'New file'),
        all.length > 1 && h('button', { type: 'button', onclick: () => void this.saveAll() }, 'Save all as ZIP')),
      all.length > 0 && h('ul', null, all.map((d) => h('li.cv-file', null,
        h('button.link.cv-name', { type: 'button', title: `Open ${d.file.name}`, onclick: () => this.open(d.file) }, d.file.name),
        h('span.cv-size', null, [formatBytes(d.file.size), saved(d)].filter(Boolean).join(', ')),
        h('button.cv-save', { type: 'button', 'aria-label': `Save ${d.file.name}`, onclick: () => download(d.file, d.file.name) }, 'Save')))),
      ...this.notes.map((n) => h('p.cv-warn', null, icon('info'), n)),
    ].filter((x) => x instanceof HTMLElement))
  }

  private async saveAll() {
    const { makeZip, uniqueNames } = await import('./files')
    const names = uniqueNames(this.done.map((d) => d.file.name))
    download(await makeZip(this.done.map((d, i) => ({ path: names[i], data: d.file }))), 'converted.zip')
  }

  private async start() {
    if (this.run) return
    const run = (this.run = new AbortController())
    for (const r of this.rows) r.error = undefined
    this.done = []
    this.notes = []
    const rows = this.rows.filter(this.route)
    const jobs = this.joins() ? [rows] : rows.map((r) => [r])
    const to = this.to, values = { ...this.values, join: this.joins() }
    this.draw()
    const bar = this.status.querySelector('progress')!, text = this.status.querySelector('p')!
    for (const [i, job] of jobs.entries()) {
      if (jobs.length > 1) text.textContent = `File ${i + 1} of ${jobs.length}`
      try {
        const { run: convert } = await this.route(job[0])!.converter.load()
        const out = await convert({
          files: job.map((r) => r.file), exts: job.map((r) => r.ext), to, values, signal: run.signal, askPassword,
          progress: (n) => { bar.value = (i + Math.min(1, n)) / jobs.length },
          warn: (m) => { if (!this.notes.includes(m)) this.notes.push(m) },
        })
        if (run.signal.aborted) break
        const from = job.reduce((n, r) => n + r.file.size, 0)
        this.done.push(...out.map((file) => ({ file, from: out.length === 1 ? from : 0 })))
        if (!out.length) this.notes.push(`${job[0].file.name} went to the print dialog. Choose “Save as PDF” as the printer.`)
      } catch (e) {
        if (run.signal.aborted) break
        console.error(e)
        job[0].error = e instanceof ReaderError ? [e.message, e.hint].filter(Boolean).join(' ') : `This did not work. The file may be damaged or too large. Details: ${e instanceof Error ? e.message : e}`
      }
      bar.value = (i + 1) / jobs.length
      this.drawResults()
    }
    this.run = undefined
    if (this.el.isConnected) this.draw()
  }
}
