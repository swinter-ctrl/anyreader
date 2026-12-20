import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { describeRarError, RarArchive } from '../src/core/archive/rar-core'

const load = (path: string | URL) => { const b = readFileSync(path); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer }
const wasm = load('node_modules/node-unrar-js/esm/js/unrar.wasm')
const open = (name: string, password?: string) => RarArchive.open(load(`tests/fixtures/${name}.rar`), wasm, password)
const all = (a: RarArchive) => [...a.extract()].map((f) => ({ ...f, data: f.data.slice() }))

describe('RAR', () => {
  // Compressed, solid, nested folders, RAR 3 and RAR 5
  it.each(['rar3-solid', 'rar3-subdirs', 'rar5-solid', 'rar5-crc', 'rar5-subdirs', 'seektest', 'unicode'])('extracts every file of %s', async (name) => {
    const a = await open(name)
    const { entries } = a.list()
    const files = all(a)
    expect(entries.length).toBeGreaterThan(0)
    expect(files.map((f) => f.path)).toEqual(entries.map((e) => e.path))
    files.forEach((f, i) => expect(f.data.length).toBe(entries[i].size))
  })
  it('extracts one file by name, repeatedly', async () => {
    const a = await open('rar5-subdirs')
    const { entries } = a.list()
    for (const e of [entries.at(-1)!, entries[0], entries.at(-1)!]) {
      const got = [...a.extract([e.path])]
      expect(got.map((g) => [g.path, g.data.length])).toEqual([[e.path, e.size]])
    }
  })
  it('reports solid archives', async () => {
    expect((await open('rar5-solid')).list().solid).toBe(true)
    expect((await open('rar5-crc')).list().solid).toBe(false)
  })

  describe.each(['rar5-psw', 'rar3-comment-hpsw', 'rar5-hpsw'])('%s', (name) => {
    const attempt = async (p?: string) => {
      try { const a = await open(name, p); a.list(); return all(a).length } catch (e) { return describeRarError(e, !!p).password }
    }
    it('asks for the password, refuses a wrong one, accepts the right one', async () => {
      expect(await attempt()).toBe('missing')
      expect(await attempt('nope')).toBe('wrong')
      expect(await attempt('password')).toBeGreaterThan(0)
    })
  })

  it('opens the sample comic', async () => {
    const a = await RarArchive.open(load('public/samples/how-it-works.cbr'), wasm)
    expect(a.list().entries.map((e) => e.path)).toContain('ComicInfo.xml')
    expect(new TextDecoder().decode(all(a)[0].data)).toContain('<svg')
  })
  it('rejects garbage', async () => {
    const a = await RarArchive.open(new Uint8Array(500).fill(7).buffer, wasm)
    expect(() => a.list()).toThrow()
  })
})
