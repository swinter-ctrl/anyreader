import { createExtractorFromData, type Extractor } from 'node-unrar-js/esm'

export interface RarListing {
  solid: boolean
  volume: boolean
  entries: { path: string; size: number; time: string; encrypted: boolean }[]
}

/** Official UnRAR code compiled to WebAssembly: covers RAR 1.5 to RAR 5, solid and encrypted. */
export class RarArchive {
  private ex: Extractor<Uint8Array>
  private password?: string
  private constructor(ex: Extractor<Uint8Array>, password?: string) {
    this.ex = ex
    this.password = password
  }

  static async open(data: ArrayBuffer, wasmBinary: ArrayBuffer, password?: string) {
    return new RarArchive(await createExtractorFromData({ data, wasmBinary, password }), password)
  }

  list(): RarListing {
    const { arcHeader, fileHeaders } = this.ex.getFileList()
    const entries = [...fileHeaders]
      .filter((h) => !h.flags.directory)
      .map((h) => ({ path: h.name, size: h.unpSize, time: h.time, encrypted: h.flags.encrypted }))
    return { solid: arcHeader.flags.solid, volume: arcHeader.flags.volume, entries }
  }

  /** Extracts the named files, or all of them. Solid archives are much faster in one pass. */
  *extract(names?: string[]): Generator<{ path: string; data: Uint8Array }> {
    const wanted = names && new Set(names)
    const { files } = this.ex.extract({ files: (h) => !h.flags.directory && (!wanted || wanted.has(h.name)), password: this.password })
    for (const f of files) if (f.extraction) yield { path: f.fileHeader.name, data: f.extraction }
  }
}

export interface RarFailure { password?: 'missing' | 'wrong'; message: string }

export function describeRarError(e: unknown, hadPassword: boolean): RarFailure {
  const message = e instanceof Error ? e.message : String(e)
  const reason = (e as { reason?: string })?.reason
  if (reason === 'ERAR_MISSING_PASSWORD') return { password: 'missing', message }
  // RAR 3 has no password check value, so a wrong password shows up as bad data.
  if (reason === 'ERAR_BAD_PASSWORD' || (hadPassword && reason === 'ERAR_BAD_DATA')) return { password: 'wrong', message }
  return { message }
}
