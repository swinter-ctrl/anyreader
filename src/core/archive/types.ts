export interface ArchiveEntry {
  /** Forward slashes, no leading slash. */
  path: string
  size: number
  modified?: Date
  encrypted?: boolean
}

export interface ArchiveReader {
  format: string
  /** Files only. Folders are implied by paths. */
  entries: ArchiveEntry[]
  read(entry: ArchiveEntry): Promise<File>
  close(): void
}

/** The archive or entry needs a password, or the given one is wrong. */
export class PasswordError extends Error {
  wrong: boolean
  constructor(wrong: boolean) {
    super(wrong ? 'Wrong password' : 'Password required')
    this.name = 'PasswordError'
    this.wrong = wrong
  }
}
