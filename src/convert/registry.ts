import type { ConverterManifest } from './types'

// Every src/converters/<id>/manifest.ts registers itself, like viewers do.
const modules = import.meta.glob<{ default: ConverterManifest }>('../converters/*/manifest.ts', { eager: true })

export const converters: ConverterManifest[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => Number(!!a.fallback) - Number(!!b.fallback) || (b.priority ?? 0) - (a.priority ?? 0) || a.id.localeCompare(b.id))

export interface Route { to: string; converter: ConverterManifest }

/** Everything a type can become, best converter first. Each output appears once. */
export function routesFor(ext: string): Route[] {
  const out = new Map<string, Route>()
  for (const converter of converters) {
    if (!converter.fallback && !converter.from.includes(ext)) continue
    for (const to of converter.targets?.(ext) ?? converter.to) if (!out.has(to)) out.set(to, { to, converter })
  }
  return [...out.values()]
}

const LABELS: Record<string, string> = {
  jpg: 'JPG', webp: 'WebP', jxl: 'JPEG XL', tiff: 'TIFF', md: 'Markdown', txt: 'Plain text', docx: 'Word (DOCX)', xlsx: 'Excel (XLSX)', html: 'Web page (HTML)',
  webm: 'WebM', same: 'Same format', '7z': '7-Zip (7Z)', 'tar.gz': 'TAR.GZ', epub: 'E-book (EPUB)', cbz: 'Comic (CBZ)', pptx: 'PowerPoint (PPTX)',
  yaml: 'YAML', ods: 'OpenDocument (ODS)', gz: 'GZ',
}
export const labelOf = (ext: string) => LABELS[ext] ?? ext.toUpperCase()
