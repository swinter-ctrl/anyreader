import type { IconName } from '../ui/icons'
import type { Toolbar } from '../ui/toolbar'

export const GROUPS = [
  'Comics', 'Books & documents', 'Images', 'Sheets & data', 'Archives', 'Audio & video', '3D models', 'Text & code', 'Other',
] as const
export type Group = (typeof GROUPS)[number]

/** Everything a viewer gets from the app. Viewers never touch the app shell directly. */
export interface ViewerContext {
  file: File
  /** Detected type, lower case, no dot. May differ from the file name when the name is wrong. */
  ext: string
  /** Empty element that the viewer fills. */
  root: HTMLElement
  toolbar: Toolbar
  /** Aborted when the view closes. Pass it to addEventListener, or use onClose. */
  signal: AbortSignal
  onClose(fn: () => void): void
  /** Object URL that is revoked when the view closes. */
  url(blob: Blob): string
  /** Key presses while this view is on top. Return true when handled. */
  onKey(fn: (e: KeyboardEvent) => boolean | void): void
  /** Opens another file on top of this one, for example a file inside an archive. */
  open(file: File): Promise<void>
  /** Asks for a password. Resolves to null when the user cancels. */
  askPassword(wrong: boolean): Promise<string | null>
}

export type Mount = (ctx: ViewerContext) => void | Promise<void>

export interface ViewerManifest {
  id: string
  name: string
  group: Group
  icon: IconName
  /** One sentence for the format list. */
  description: string
  /** Lower case, no dot. */
  extensions: string[]
  /** Set when every file can be opened this way, such as hex. */
  fallback?: boolean
  /** Higher wins when two viewers claim the same extension. Default 0. */
  priority?: number
  load: () => Promise<{ mount: Mount }>
}

export const defineViewer = (m: ViewerManifest) => m

/** Thrown for problems we can explain. The message is shown to the user as is. */
export class ReaderError extends Error {
  hint?: string
  constructor(message: string, hint?: string) {
    super(message)
    this.name = 'ReaderError'
    this.hint = hint
  }
}
