import { readText } from '../../core/text'
import { ReaderError } from '../../core/types'
import { result } from '../../convert/files'
import type { Run } from '../../convert/types'

export const run: Run = async (job) => {
  const [YAML, TOML] = await Promise.all([import('yaml'), import('smol-toml')])
  return Promise.all(job.files.map(async (file, i) => {
    const text = (await readText(file)).replace(/^\ufeff/, ''), ext = job.exts[i]
    let data: unknown
    try {
      // JSON with comments and trailing commas is valid YAML once the comments are gone, so one reader covers both
      data = ext === 'toml' ? TOML.parse(text) : ext === 'json' || ext === 'geojson' ? JSON.parse(text) : ext === 'jsonc' ? YAML.parse(stripComments(text)) : docs(YAML.parseAllDocuments(text))
    } catch (e) {
      throw new ReaderError(`${file.name} has a mistake in it.`, e instanceof Error ? e.message : undefined)
    }
    if (job.to === 'json') return result(JSON.stringify(data, (_, v) => (typeof v === 'bigint' ? Number(v) : v), 2) + '\n', file.name, 'json')
    if (job.to === 'yaml') return result(YAML.stringify(data), file.name, 'yaml')
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ReaderError('TOML needs named values at the top.', 'This file is a list or a single value. Choose JSON or YAML.')
    return result(TOML.stringify(withoutNull(data) as Record<string, unknown>) + '\n', file.name, 'toml')
  }))
}

function docs(list: ReturnType<typeof import('yaml').parseAllDocuments>): unknown {
  const all = [...list].map((d) => { if (d.errors.length) throw d.errors[0]; return d.toJS() as unknown })
  return all.length > 1 ? all : all[0]
}

export function stripComments(s: string): string {
  return s.replace(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => (m[0] === '"' ? m : ' '))
}

/** TOML has no null. */
const withoutNull = (v: unknown): unknown =>
  Array.isArray(v) ? v.filter((x) => x !== null).map(withoutNull)
    : v && typeof v === 'object' && !(v instanceof Date) && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined).map(([k, x]) => [k, withoutNull(x)])) : v
