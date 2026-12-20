import { detect, type Detection } from './core/detect'
import { formatBytes } from './core/names'
import { knownExtensions, viewersFor } from './core/registry'
import { virtualArchive } from './core/archive'
import { ReaderError, type ViewerContext, type ViewerManifest } from './core/types'
import { askPassword } from './ui/dialog'
import { download, h } from './ui/dom'
import { icon } from './ui/icons'
import { Toolbar } from './ui/toolbar'

interface View {
  el: HTMLElement
  title: string
  close(): void
  key(e: KeyboardEvent): boolean
  /** Set when the view takes dropped and pasted files itself. */
  accept?(files: File[]): Promise<void>
}

/** Open files stack up: an image opened from a ZIP sits on top of the ZIP, which stays loaded below. */
const stack: View[] = []
let host: HTMLElement
let home: HTMLElement

export function initApp(root: HTMLElement, homeEl: HTMLElement) {
  home = homeEl
  host = h('main.views')
  root.append(home, host)

  addEventListener('keydown', (e) => {
    const top = stack.at(-1)
    if (!top || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
    const t = e.target as HTMLElement
    const typing = t.matches?.('input, textarea, select, [contenteditable]')
    if (e.key === 'Escape' && !document.fullscreenElement) return typing ? t.blur() : void history.back()
    if (!typing && top.key(e)) e.preventDefault()
  })

  // The browser back button closes the top view. Each view adds one history entry.
  addEventListener('popstate', () => {
    const depth = (history.state as { depth?: number } | null)?.depth ?? 0
    while (stack.length > depth) stack.pop()!.close()
    sync()
  })
  history.replaceState({ depth: 0 }, '')
}

function sync() {
  stack.forEach((v, i) => (v.el.hidden = i !== stack.length - 1))
  home.hidden = stack.length > 0
  host.hidden = stack.length === 0
  document.documentElement.classList.toggle('converting', !!stack.at(-1)?.accept)
  document.title = stack.length ? `${stack.at(-1)!.title} · AnyReader` : 'AnyReader'
}

export async function openFile(file: File): Promise<void> {
  const found = await detect(file, knownExtensions)
  return show(file, found, viewersFor(found.ext))
}

/** One file opens directly. Several open as a browsable list. */
export async function openFiles(files: { path: string; file: File }[]): Promise<void> {
  if (!files.length) return
  const top = stack.at(-1)
  if (top?.accept) return top.accept(files.map((f) => f.file))
  if (files.length === 1) return openFile(files[0].file)
  const root = files[0].path.split('/')[0]
  const name = files.every((f) => f.path.startsWith(root + '/')) ? root : `${files.length} files`
  const { mountBrowser } = await import('./viewers/archive/browser')
  const reader = virtualArchive('Folder', files)
  const viewer: ViewerManifest = {
    id: 'folder', name: 'Folder', group: 'Archives', icon: 'folder', description: '', extensions: [],
    load: async () => ({ mount: (ctx) => mountBrowser(ctx, reader) }),
  }
  return show(new File([], name), { ext: 'folder' }, [viewer], files.map((f) => f.file))
}

const backButton = () => h('button.tool', { type: 'button', title: 'Back (Esc)', 'aria-label': 'Back', onclick: () => history.back() }, icon('back'))
const trail = (current: HTMLElement) => h('nav.crumbs', { 'aria-label': 'Open files' },
  ...stack.map((v, i) => h('button.crumb', { type: 'button', onclick: () => history.go(i + 1 - stack.length) }, v.title)), current)

function push(view: View) {
  stack.push(view)
  history.pushState({ depth: stack.length }, '')
  host.append(view.el)
  sync()
}

/** Opens the convert screen, with or without files. */
export async function openConverter(files: File[] = []): Promise<void> {
  const { createConvertView } = await import('./convert/view')
  const view = createConvertView((file) => void openFile(file))
  const title = 'Convert or resize'
  const el = h('section.view', { 'aria-label': title }, h('header.bar', null, backButton(), trail(h('span.crumb', { 'aria-current': 'page' }, title))), h('div.view-body', null, view.el))
  push({ el, title, accept: view.add, key: () => false, close: () => { view.close(); el.remove() } })
  await view.add(files)
}

/** `loose` holds the files of a folder view, which has no file of its own. */
async function show(file: File, found: Detection, options: ViewerManifest[], loose?: File[]) {
  const body = h('div.view-body')
  const tools = h('div.view-tools')
  const virtual = found.ext === 'folder'
  const picker = h<HTMLSelectElement>('select.tool-select', { 'aria-label': 'Open with', title: 'Open with' },
    options.map((v) => h('option', { value: v.id }, v.name)))
  for (const [i, o] of [...picker.options].entries()) o.value = options[i].id
  const crumbs = trail(h('span.crumb', { 'aria-current': 'page', title: virtual ? file.name : `${file.name}, ${formatBytes(file.size)}` }, file.name))
  const bar = h('header.bar', null,
    backButton(), crumbs, tools,
    h('div.view-fixed', null,
      options.length > 1 && picker,
      h('button.tool', { type: 'button', title: 'Convert or resize', 'aria-label': 'Convert or resize', onclick: () => void openConverter(loose ?? [file]) }, icon('convert')),
      !virtual && h('button.tool', { type: 'button', title: 'Save a copy', 'aria-label': 'Save a copy', onclick: () => download(file, file.name) }, icon('download'))))
  const el = h('section.view', { 'aria-label': file.name }, bar, body)
  if (found.mismatch) {
    const note = h('div.note', { role: 'status' }, icon('info'),
      `Named .${found.mismatch.named}, but the content is ${found.mismatch.actual.toUpperCase()}. Opened as ${found.mismatch.actual.toUpperCase()}.`,
      h('button.tool', { type: 'button', 'aria-label': 'Dismiss', onclick: () => note.remove() }, icon('close')))
    bar.after(note)
  }

  let closers: (() => void)[] = []
  let keys: ((e: KeyboardEvent) => boolean | void)[] = []
  let abort = new AbortController()
  const unmount = () => {
    abort.abort()
    for (const fn of closers) try { fn() } catch (e) { console.warn(e) }
    closers = []
    keys = []
  }

  async function mount(viewer: ViewerManifest) {
    unmount()
    const ac = (abort = new AbortController())
    const toolbar = new Toolbar()
    const root = h('div.viewer', { 'data-viewer': viewer.id })
    const busy = h('div.busy', { role: 'status' }, 'Opening…')
    tools.replaceChildren(toolbar.el)
    body.replaceChildren(root, busy)
    const own = <T extends unknown[]>(fn: (...a: T) => void) => (...a: T) => { if (!ac.signal.aborted) fn(...a) }
    const ctx: ViewerContext = {
      file, ext: found.ext, root, toolbar, signal: ac.signal,
      // A slow viewer may register its cleanup after it was closed. Run it right away then.
      onClose: (fn) => void (ac.signal.aborted ? fn() : closers.push(fn)),
      url(blob) {
        const u = URL.createObjectURL(blob)
        ctx.onClose(() => URL.revokeObjectURL(u))
        return u
      },
      onKey: own((fn) => void keys.push(fn)),
      open: openFile,
      askPassword: (wrong) => askPassword(file.name, wrong),
    }
    try {
      if (!file.size && !virtual) throw new ReaderError('This file is empty.', 'It has no content. It may be an unfinished download.')
      await (await viewer.load()).mount(ctx)
    } catch (e) {
      if (ac.signal.aborted) return
      console.error(e)
      root.remove()
      toolbar.el.replaceChildren()
      body.append(failure(e, viewer, options, (v) => { picker.value = v.id; void mount(v) }))
    } finally {
      busy.remove()
    }
  }
  picker.onchange = () => void mount(options.find((v) => v.id === picker.value)!)

  push({ el, title: file.name, close: () => { unmount(); el.remove() }, key: (e) => keys.some((fn) => fn(e) === true) })
  await mount(options[0])
}

function failure(e: unknown, viewer: ViewerManifest, options: ViewerManifest[], retry: (v: ViewerManifest) => void) {
  const known = e instanceof ReaderError
  return h('div.failure', { role: 'alert' },
    h('h2', null, known ? e.message : `This file could not be opened as ${viewer.name}.`),
    h('p', null, known ? e.hint : `It may be damaged, or use a feature this viewer does not support. Details: ${e instanceof Error ? e.message : e}`),
    h('div.failure-actions', null, options.filter((v) => v !== viewer).map((v) =>
      h('button', { type: 'button', onclick: () => retry(v) }, `Open with ${v.name}`))))
}
