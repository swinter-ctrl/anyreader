import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { ReaderError } from './types'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** Opens a PDF and asks for a password when it needs one. Call destroy when done. */
export async function openPdf(file: Blob, ask: (wrong: boolean) => Promise<string | null>, onTask?: (destroy: () => void) => void) {
  const assets = new URL('vendor/pdfjs/', document.baseURI).href
  const task = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    cMapUrl: `${assets}cmaps/`, cMapPacked: true, standardFontDataUrl: `${assets}standard_fonts/`, wasmUrl: `${assets}wasm/`, iccUrl: `${assets}iccs/`,
  })
  const destroy = () => void task.destroy()
  onTask?.(destroy)
  let cancelled = false
  let password: string | undefined
  task.onPassword = async (give: (p: string | Error) => void, reason: number) => {
    const p = await ask(reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD)
    cancelled = p === null
    password = p ?? undefined
    give(p ?? new Error('cancelled'))
  }
  const doc = await task.promise.catch((e) => {
    if (cancelled) throw new ReaderError('This PDF is locked.', 'Open it again when you have the password.')
    throw e
  })
  return { doc, destroy, password }
}
export { pdfjs }
