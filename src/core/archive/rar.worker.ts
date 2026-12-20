import wasmUrl from 'node-unrar-js/esm/js/unrar.wasm?url'
import { describeRarError, RarArchive } from './rar-core'

type Request =
  | { id: number; op: 'open'; data: ArrayBuffer; password?: string }
  | { id: number; op: 'extract'; names?: string[] }

let archive: RarArchive | null = null
let hadPassword = false
const post = (msg: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer)

self.onmessage = async ({ data: req }: MessageEvent<Request>) => {
  try {
    if (req.op === 'open') {
      const wasm = await (await fetch(new URL(wasmUrl, import.meta.url))).arrayBuffer()
      hadPassword = !!req.password
      archive = await RarArchive.open(req.data, wasm, req.password)
      post({ id: req.id, result: archive.list() })
    } else {
      const out: { path: string; data: ArrayBuffer }[] = []
      for (const f of archive!.extract(req.names)) out.push({ path: f.path, data: f.data.slice().buffer })
      post({ id: req.id, result: out }, out.map((f) => f.data))
    }
  } catch (e) {
    post({ id: req.id, error: describeRarError(e, hadPassword) })
  }
}
