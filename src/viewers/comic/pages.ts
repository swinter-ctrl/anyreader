import type { ArchiveEntry } from '../../core/archive/types'
import { IMAGE_EXTENSIONS } from '../../core/images/formats'
import { comparePaths, extOf } from '../../core/names'

const isJunk = (path: string) => path.split('/').some((p) => p === '__MACOSX' || p.startsWith('.'))

/** The archive's images in reading order. */
export const pickPages = (entries: ArchiveEntry[]) =>
  entries
    .filter((e) => e.size > 0 && !isJunk(e.path) && IMAGE_EXTENSIONS.includes(extOf(e.path)))
    .sort((a, b) => comparePaths(a.path, b.path))

/**
 * Groups pages into what is shown at once. In two-page mode the cover stands alone,
 * and a page that is already a double spread is never paired.
 */
export function buildSpreads(count: number, wide: ReadonlySet<number>, double: boolean): number[][] {
  const out: number[][] = []
  for (let i = 0; i < count; i++) {
    if (double && i > 0 && i + 1 < count && !wide.has(i) && !wide.has(i + 1)) out.push([i, ++i])
    else out.push([i])
  }
  return out
}

export interface ComicInfo {
  title: string
  rightToLeft: boolean
  facts: [string, string][]
  summary: string
}

/** Reads the ComicInfo.xml that ComicRack, Kavita and Komga write. */
export function parseComicInfo(xml: string): ComicInfo {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const get = (tag: string) => doc.querySelector(`ComicInfo > ${tag}`)?.textContent?.trim() ?? ''
  const series = [get('Series'), get('Number') && `#${get('Number')}`].filter(Boolean).join(' ')
  const facts = ['Writer', 'Penciller', 'Inker', 'Colorist', 'Publisher', 'Year', 'Genre']
    .map((t): [string, string] => [t, get(t)]).filter(([, v]) => v)
  return { title: [series, get('Title')].filter(Boolean).join(': '), rightToLeft: get('Manga') === 'YesAndRightToLeft', facts, summary: get('Summary') }
}
