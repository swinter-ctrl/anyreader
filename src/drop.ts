import { openFiles } from './app'

type Found = { path: string; file: File }

async function walk(entry: FileSystemEntry, out: Found[], prefix = ''): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((ok, no) => (entry as FileSystemFileEntry).file(ok, no))
    out.push({ path: prefix + file.name, file })
    return
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  // readEntries returns at most 100 items per call
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((ok, no) => reader.readEntries(ok, no))
    if (!batch.length) break
    for (const e of batch) await walk(e, out, `${prefix}${entry.name}/`)
  }
}

/** Accepts files from anywhere on the page: drag and drop, paste, and "Open with" from the system. */
export function listenForFiles() {
  let depth = 0
  const isFile = (e: DragEvent) => e.dataTransfer?.types.includes('Files')
  const mark = (on: boolean) => document.documentElement.classList.toggle('dragging', on)

  addEventListener('dragenter', (e) => { if (isFile(e)) { depth++; mark(true) } })
  addEventListener('dragleave', (e) => { if (isFile(e) && --depth <= 0) { depth = 0; mark(false) } })
  addEventListener('dragover', (e) => { if (isFile(e)) e.preventDefault() })
  addEventListener('drop', async (e) => {
    if (!isFile(e)) return
    e.preventDefault()
    depth = 0
    mark(false)
    const loose = [...e.dataTransfer!.files]
    const entries = [...e.dataTransfer!.items].map((i) => i.webkitGetAsEntry?.()).filter((x) => !!x)
    const out: Found[] = []
    try { for (const entry of entries) await walk(entry, out) } catch (err) { console.warn(err) }
    await openFiles(out.length ? out : loose.map((file) => ({ path: file.name, file })))
  })
  addEventListener('paste', (e) => {
    const files = [...(e.clipboardData?.files ?? [])]
    if (files.length) { e.preventDefault(); void openFiles(files.map((file) => ({ path: file.name, file }))) }
  })

  type Launch = { files: FileSystemFileHandle[] }
  const queue = (window as unknown as { launchQueue?: { setConsumer(fn: (p: Launch) => void): void } }).launchQueue
  queue?.setConsumer(async ({ files }) => {
    if (files?.length) await openFiles(await Promise.all(files.map(async (f) => ({ path: f.name, file: await f.getFile() }))))
  })
}
