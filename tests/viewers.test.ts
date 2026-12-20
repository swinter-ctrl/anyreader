import { describe, expect, it } from 'vitest'
import manifest from '../public/manifest.webmanifest?raw'
import { decodePnm, decodeQoi, decodeTga, largestJpeg } from '../src/core/images/decoders'
import { knownExtensions, viewers, viewersFor } from '../src/core/registry'
import { GROUPS } from '../src/core/types'
import { buildSpreads, pickPages } from '../src/viewers/comic/pages'
import { rtfToHtml } from '../src/viewers/richtext/rtf'
import { resolvePath } from '../src/viewers/slides/pptx'

describe('registry', () => {
  it('has well-formed manifests', () => {
    expect(new Set(viewers.map((v) => v.id)).size).toBe(viewers.length)
    for (const v of viewers) {
      expect(GROUPS).toContain(v.group)
      expect(new Set(v.extensions).size, v.id).toBe(v.extensions.length)
      for (const e of v.extensions) expect(e, v.id).toMatch(/^[a-z0-9][a-z0-9.]*$/)
    }
  })
  it('picks the right viewer first and always offers a way in', () => {
    expect(viewersFor('cbr')[0].id).toBe('comic')
    expect(viewersFor('docx')[0].id).toBe('docx')
    expect(viewersFor('svg')[0].id).toBe('image')
    expect(viewersFor('md')[0].id).toBe('markdown')
    expect(viewersFor('zip')[0].id).toBe('archive')
    expect(viewersFor('nothing-like-this').map((v) => v.id)).toEqual(expect.arrayContaining(['text', 'hex']))
  })
  it('only registers file types with the system that it can open', () => {
    const accept = JSON.parse(manifest).file_handlers[0].accept as Record<string, string[]>
    for (const ext of Object.values(accept).flat()) expect(knownExtensions, ext).toContain(ext.slice(1))
  })
})

describe('comic pages', () => {
  const entry = (path: string, size = 1) => ({ path, size })
  it('picks images in order and skips junk', () => {
    const list = ['p10.jpg', 'p2.JPG', '__MACOSX/._p1.jpg', '.hidden.png', 'ComicInfo.xml', 'p1.webp', 'Thumbs.db'].map((p) => entry(p))
    expect(pickPages([...list, entry('empty.jpg', 0)]).map((e) => e.path)).toEqual(['p1.webp', 'p2.JPG', 'p10.jpg'])
  })
  it('pairs pages after the cover', () => {
    expect(buildSpreads(6, new Set(), true)).toEqual([[0], [1, 2], [3, 4], [5]])
    expect(buildSpreads(3, new Set(), false)).toEqual([[0], [1], [2]])
  })
  it('never pairs a double-width page', () => {
    expect(buildSpreads(6, new Set([3]), true)).toEqual([[0], [1, 2], [3], [4, 5]])
    expect(buildSpreads(6, new Set([2]), true)).toEqual([[0], [1], [2], [3, 4], [5]])
  })
})

describe('image decoders', () => {
  it('reads QOI: rgb, run, diff and index', () => {
    const qoi = Uint8Array.from([0x71, 0x6f, 0x69, 0x66, 0, 0, 0, 5, 0, 0, 0, 1, 4, 0,
      0xfe, 10, 20, 30, 0xc0, 0b01111010, 0xff, 1, 2, 3, 4, (10 * 3 + 20 * 5 + 30 * 7 + 255 * 11) % 64, 0, 0, 0, 0, 0, 0, 0, 1])
    expect([...decodeQoi(qoi).data]).toEqual([10, 20, 30, 255, 10, 20, 30, 255, 11, 20, 30, 255, 1, 2, 3, 4, 10, 20, 30, 255])
  })
  it('reads TGA bottom-up, raw and RLE', () => {
    const head = (type: number) => [0, 0, type, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 2, 0, 24, 0]
    const want = [4, 5, 6, 255, 1, 2, 3, 255]
    expect([...decodeTga(Uint8Array.from([...head(2), 3, 2, 1, 6, 5, 4])).data]).toEqual(want)
    expect([...decodeTga(Uint8Array.from([...head(10), 0x80, 3, 2, 1, 0x00, 6, 5, 4])).data]).toEqual(want)
  })
  it('reads PNM text and binary', () => {
    const t = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
    expect([...decodePnm(t('P3 # note\n1 1\n15\n15 0 15')).data]).toEqual([255, 0, 255, 255])
    expect([...decodePnm(t('P5 2 1 255\n\x00\xff')).data]).toEqual([0, 0, 0, 255, 255, 255, 255, 255])
    expect([...decodePnm(t('P4 2 1\n\x80')).data]).toEqual([0, 0, 0, 255, 255, 255, 255, 255])
  })
  it('refuses absurd sizes', () => {
    expect(() => decodePnm(Uint8Array.from('P5 999999 999999 255\n', (c) => c.charCodeAt(0)))).toThrow(/size/)
  })
  it('finds the largest real JPEG in a camera file', () => {
    const jpeg = (w: number, sof = 0xc0) => [0xff, 0xd8, 0xff, sof, 0, 11, 8, 0, 10, 0, w, 1, 0, 0, 0, 0xff, 0xda, 0, 2, 1, 0xff, 0, 2, 0xff, 0xd9]
    const raw = Uint8Array.from([1, 2, 3, ...jpeg(5), 9, ...jpeg(50), 9, ...jpeg(200, 0xc3), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    expect([...largestJpeg(raw)!]).toEqual(jpeg(50))
    expect(largestJpeg(new Uint8Array(100))).toBeNull()
  })
})

describe('documents', () => {
  it('reads RTF formatting, code pages and Unicode', () => {
    const html = rtfToHtml(String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl{\f0 Arial;}}\b Bold\b0  caf\'e9 \u8364?5 <x>\par Second}`)
    expect(html).toBe('<p><strong>Bold</strong> café €5 &lt;x&gt;</p><p>Second</p>')
  })
  it('resolves package paths', () => {
    expect(resolvePath('ppt/slides/slide1.xml', '../media/a.png')).toBe('ppt/media/a.png')
    expect(resolvePath('ppt/presentation.xml', '/ppt/x.xml')).toBe('ppt/x.xml')
  })
})
