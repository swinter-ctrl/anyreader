import SevenZip from '7z-wasm'
import wasmUrl from '7z-wasm/7zz.wasm?url'

export interface PackRequest { files: { path: string; data: Blob; time: number }[]; password: string }

/** Runs 7-Zip once. The files are read from their blobs, so only the result is held in memory. */
self.onmessage = async ({ data: { files, password } }: MessageEvent<PackRequest>) => {
  const post = (msg: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer)
  const said: string[] = []
  try {
    const wasmBinary = await (await fetch(new URL(wasmUrl, import.meta.url))).arrayBuffer()
    const zip = await SevenZip({ wasmBinary, print: () => {}, printErr: (s: string) => said.push(s) })
    const { FS } = zip
    FS.mkdir('/in')
    FS.mount(zip.WORKERFS, { blobs: files.map((f) => ({ name: f.path, data: f.data })) }, '/in')
    for (const f of files) if (f.time) FS.utime(`/in/${f.path}`, f.time, f.time)
    FS.chdir('/in')
    zip.callMain(['a', '-t7z', '-mx=6', '-bd', '-y', ...(password ? [`-p${password}`, '-mhe=on'] : []), '/out.7z', '.'])
    const out = FS.readFile('/out.7z') as Uint8Array<ArrayBuffer>
    if (!out.length || said.some((s) => /error/i.test(s))) throw new Error(said.join(' ') || 'the archive is empty')
    post({ result: out }, [out.buffer])
  } catch (e) {
    post({ error: said.join(' ') || (e instanceof Error ? e.message : String(e)) })
  }
}
