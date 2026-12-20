/** Small settings store. Survives blocked or full localStorage. */
const PREFIX = 'anyreader:'

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function save(key: string, value: unknown) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)) } catch { /* private mode or full */ }
}

/** Identifies a file for saved positions without reading it all. */
const fileKey = (f: File) => `${f.name}:${f.size}`

const MAX = 200
/** Remembers a position per file and forgets the oldest past 200 files. */
export function savePosition(kind: string, file: File, value: unknown) {
  const all = load<Record<string, unknown>>(`pos:${kind}`, {})
  const key = fileKey(file)
  delete all[key]
  all[key] = value
  const keys = Object.keys(all)
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete all[k]
  save(`pos:${kind}`, all)
}
export const loadPosition = <T>(kind: string, file: File, fallback: T): T =>
  (load<Record<string, T>>(`pos:${kind}`, {})[fileKey(file)] ?? fallback)
