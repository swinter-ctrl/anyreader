import { describe, expect, it } from 'vitest'
import { converters, routesFor } from '../src/convert/registry'

describe('converters', () => {
  it('are well formed', () => {
    expect(new Set(converters.map((c) => c.id)).size).toBe(converters.length)
    expect(converters.filter((c) => c.fallback)).toHaveLength(1)
    for (const c of converters) {
      for (const ext of c.from) {
        expect(ext, c.id).toMatch(/^[a-z0-9][a-z0-9.]*$/)
        for (const to of c.targets?.(ext) ?? c.to) expect(c.to, `${c.id}: ${ext}`).toContain(to)
      }
      for (const to of [...Object.keys(c.join ?? {}), ...(c.joined ?? []), ...Object.keys(c.notes ?? {})]) expect(c.to, c.id).toContain(to)
      const ids = (c.options ?? []).map((o) => o.id)
      expect(new Set(ids).size, c.id).toBe(ids.length)
      for (const o of c.options ?? []) if (o.kind === 'select') expect(o.choices?.map((x) => x.value), `${c.id}.${o.id}`).toContain(o.default)
    }
  })

  it('can all be loaded', async () => {
    for (const c of converters) expect(c.load, c.id).toBeTypeOf('function')
  })

  it('offer the useful outputs', () => {
    const to = (ext: string) => routesFor(ext).map((r) => r.to)
    expect(to('cbr')).toEqual(expect.arrayContaining(['cbz', 'pdf']))
    expect(to('heic')).toEqual(expect.arrayContaining(['jpg', 'png']))
    expect(to('json')).toEqual(expect.arrayContaining(['yaml', 'csv', 'xlsx']))
    expect(to('docx')).toEqual(expect.arrayContaining(['pdf', 'md', 'docx']))
    expect(to('unknown')).toEqual(['zip', '7z', 'tar.gz'])
  })

  it('never offer RAR, which its licence forbids', () => {
    for (const c of converters) expect(c.to.filter((t) => t === 'rar' || t === 'cbr')).toEqual([])
  })
})
