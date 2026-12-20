import type { Values } from './options'

export interface Choice { value: string; label: string }

/** One control on the convert screen. The screen draws it, so converters never build their own forms. */
export interface Option {
  id: string
  label: string
  kind: 'select' | 'range' | 'number' | 'text' | 'password' | 'check'
  default: string | number | boolean
  choices?: Choice[]
  min?: number
  max?: number
  unit?: string
  placeholder?: string
  hint?: string
  /** Hidden unless this returns true. Leave out to always show it. */
  when?: (v: Values, to: string) => boolean
}

export interface Job {
  /** One file, or all of them when the user joins files. */
  files: File[]
  /** Detected type of each file. */
  exts: string[]
  /** Chosen output type. */
  to: string
  values: Values
  signal: AbortSignal
  /** 0 to 1. */
  progress(done: number): void
  /** Tells the user about something that was lost or could not be met. */
  warn(message: string): void
  askPassword(fileName: string, wrong: boolean): Promise<string | null>
}

/** Returns the new files. An empty list means the result went somewhere else, such as the print dialog. */
export type Run = (job: Job) => Promise<File[]>

export interface ConverterManifest {
  id: string
  /** Heading for a group of such files, for example "Pictures". */
  name: string
  from: string[]
  /** Output types in the order shown. */
  to: string[]
  /** Outputs for a given input, when they differ from `to`. */
  targets?: (ext: string) => string[]
  /** What the home page says. */
  description: string
  /** Output types that can take several files into one. The text is the checkbox label. */
  join?: Record<string, string>
  /** Output types where that checkbox starts ticked. */
  joined?: string[]
  /** Said under the format choice. */
  notes?: Record<string, string>
  options?: Option[]
  /** Higher is asked first when two converters take the same file. Default 0. */
  priority?: number
  /** Takes every file type. */
  fallback?: boolean
  load: () => Promise<{ run: Run }>
}

export const defineConverter = (m: ConverterManifest) => m
