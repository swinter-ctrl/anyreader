import type { ViewerManifest } from './types'

// Every src/viewers/<id>/manifest.ts registers itself. Adding a viewer needs no edit here.
const modules = import.meta.glob<{ default: ViewerManifest }>('../viewers/*/manifest.ts', { eager: true })

export const viewers: ViewerManifest[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || a.id.localeCompare(b.id))

export const knownExtensions = new Set(viewers.flatMap((v) => v.extensions))

/** Viewers for a type, best first, followed by the ones that can open anything. */
export function viewersFor(ext: string): ViewerManifest[] {
  const direct = viewers.filter((v) => v.extensions.includes(ext))
  return [...direct, ...viewers.filter((v) => v.fallback && !direct.includes(v))]
}
