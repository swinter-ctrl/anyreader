import { describe, expect, it } from 'vitest'
import { result, stem, uniqueNames } from '../src/convert/files'
import { parsePages, targetSize } from '../src/convert/options'
import { parseTime } from '../src/convert/time'
import { unfilter } from '../src/converters/pdf/unfilter'
import { toParagraphs } from '../src/converters/pdf/text'
import { sfntToWoff, woffToSfnt } from '../src/converters/font/woff'
import { readCues, writeCues } from '../src/converters/subtitle/cues'
import { cellOf, fromJson, toJson, toMarkdown, toSeparated } from '../src/converters/sheet/tables'
import { stripComments } from '../src/converters/data/convert'
import { makeTar } from '../src/core/archive/tar'
import { encodeBmp, encodeIco, jpegOrientation } from '../src/core/images/encoders'

describe('names', () => {
  it('builds result names', () => {
    expect(stem('a/b/photo.final.jpg')).toBe('photo.final')
    expect(stem('x.tar.gz')).toBe('x')
    expect(result('', 'photo.PNG', 'jpg').name).toBe('photo.jpg')
    expect(result('', 'photo.jpg', 'jpg').name).toBe('photo-new.jpg')
    expect(uniqueNames(['a.jpg', 'A.jpg', 'a.jpg', 'd.x/a'])).toEqual(['a.jpg', 'A (2).jpg', 'a (3).jpg', 'd.x/a'])
  })
})

describe('targetSize', () => {
  it('fits without enlarging', () => {
    expect(targetSize(4000, 3000, { resize: 'fit', width: 800, height: '' })).toEqual({ width: 800, height: 600 })
    expect(targetSize(4000, 3000, { resize: 'fit', width: 800, height: 300 })).toEqual({ width: 400, height: 300 })
    expect(targetSize(100, 50, { resize: 'fit', width: 800, height: 800 })).toEqual({ width: 100, height: 50 })
  })
  it('scales, stretches and crops', () => {
    expect(targetSize(400, 300, { resize: 'percent', percent: 50 })).toEqual({ width: 200, height: 150 })
    expect(targetSize(400, 300, { resize: 'stretch', width: 100, height: 100 })).toEqual({ width: 100, height: 100 })
    expect(targetSize(400, 200, { resize: 'exact', width: 100, height: 100 })).toEqual({ width: 100, height: 100, crop: { x: 100, y: 0, width: 200, height: 200 } })
    expect(targetSize(3, 3, { resize: 'percent', percent: 1 })).toEqual({ width: 1, height: 1 })
  })
})

describe('parsePages', () => {
  it('reads ranges in the order written', () => {
    expect(parsePages('', 3)).toEqual([0, 1, 2])
    expect(parsePages('3, 1-2, 4-', 5)).toEqual([2, 0, 1, 3, 4])
    expect(parsePages('3-1', 5)).toEqual([2, 1, 0])
    expect(parsePages('2-99', 3)).toEqual([1, 2])
  })
  it('rejects nonsense', () => {
    for (const bad of ['x', '0', '9', '1-2-3', '-', ',']) expect(parsePages(bad, 5), bad).toBeNull()
  })
})

it('parseTime', () => {
  expect(parseTime('90')).toBe(90)
  expect(parseTime('1:30')).toBe(90)
  expect(parseTime('01:02:03,5')).toBe(3723.5)
  expect(parseTime('soon')).toBeNull()
})

describe('pictures', () => {
  const data = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 9, 8, 7, 255, 1, 2, 3, 255, 4, 5, 6, 255])
  it('writes BMP rows from the bottom up, in blue, green, red order', () => {
    const solid = encodeBmp({ width: 3, height: 2, data })
    expect([solid.length, solid[28]]).toEqual([54 + 2 * 12, 24])
    expect([...solid.subarray(54)]).toEqual([7, 8, 9, 3, 2, 1, 6, 5, 4, 0, 0, 0, 0, 0, 255, 0, 255, 0, 255, 0, 0, 0, 0, 0])
    const clear = data.slice()
    clear[3] = 10
    const b = encodeBmp({ width: 3, height: 2, data: clear })
    expect(b[28]).toBe(32)
    expect(b[122 + 12 + 3]).toBe(10)
  })
  it('writes the ICO directory', () => {
    const b = encodeIco([{ size: 16, data: new Uint8Array(5) }, { size: 256, data: new Uint8Array(7) }])
    const v = new DataView(b.buffer)
    expect([v.getUint16(4, true), b[6], b[22], v.getUint32(18, true), v.getUint32(34, true), b.length]).toEqual([2, 16, 0, 38, 43, 50])
  })
  it('finds the rotation in a JPEG', () => {
    const exif = [0xff, 0xd8, 0xff, 0xe1, 0, 32, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]
    expect(jpegOrientation(Uint8Array.from(exif))).toBe(6)
    expect(jpegOrientation(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 2]))).toBe(1)
    expect(jpegOrientation(Uint8Array.from(exif.slice(0, 20)))).toBe(1)
  })
})

it('undoes every PNG row filter', () => {
  const rows = [[10, 20, 30, 40], [1, 2, 3, 4], [1, 2, 3, 4], [5, 5, 5, 5], [7, 7, 7, 7]]
  const filtered = Uint8Array.from(rows.flatMap((r, i) => [i, ...r]))
  expect([...unfilter(filtered, 4, 5, 2)]).toEqual([10, 20, 30, 40, 1, 2, 4, 6, 2, 4, 7, 10, 6, 7, 11, 13, 13, 14, 20, 21])
})

it('joins PDF text into paragraphs', () => {
  const piece = (str: string, x: number, y: number, size = 10) => ({ str, x, y, width: str.length * 5, size })
  const out = toParagraphs([piece('Title', 0, 100, 20), piece('One line that is hyphen-', 0, 70), piece('ated here.', 0, 58), piece('Next', 0, 20), piece('word', 30, 20)])
  expect(out.map((p) => p.text)).toEqual(['Title', 'One line that is hyphenated here.', 'Next word'])
})

it('turns a font into WOFF and back', async () => {
  const font = new Uint8Array(12 + 32 + 400 + 8)
  const v = new DataView(font.buffer)
  v.setUint32(0, 0x00010000)
  ;[2, 32, 1, 0].forEach((x, i) => v.setUint16(4 + i * 2, x))
  ;[0x61626364, 111, 44, 400, 0x65666768, 222, 444, 5].forEach((x, i) => v.setUint32(12 + i * 4, x))
  font.set([1, 2, 3, 4, 5], 444)
  const woff = await sfntToWoff(font)
  expect(woff.length).toBeLessThan(font.length)
  expect([...(await woffToSfnt(woff))]).toEqual([...font])
})

describe('subtitles', () => {
  it('reads SRT and writes VTT, moved', () => {
    const cues = readCues('\ufeff1\r\n00:00:01,000 --> 00:00:02,500\r\n<i>Hi</i>\r\nthere\r\n\r\n2\r\n01:00:00,000 --> 01:00:01,000\r\nBye\r\n')
    expect(cues).toEqual([{ start: 1, end: 2.5, text: '<i>Hi</i>\nthere' }, { start: 3600, end: 3601, text: 'Bye' }])
    expect(writeCues(cues, 'vtt', -0.5)).toBe('WEBVTT\n\n00:00:00.500 --> 00:00:02.000\n<i>Hi</i>\nthere\n\n00:59:59.500 --> 01:00:00.500\nBye\n')
    expect(writeCues(cues, 'srt', -5)).toBe('1\n00:59:55,000 --> 00:59:56,000\nBye\n')
    expect(writeCues(cues, 'txt')).toBe('Hi\nthere\nBye\n')
  })
  it('reads ASS with commas and codes', () => {
    const ass = '[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Text\nDialogue: 0,0:00:01.00,0:00:02.00,Main,{\\i1}Yes, sir{\\i0}\\NGo\n'
    expect(readCues(ass)).toEqual([{ start: 1, end: 2, text: 'Yes, sir\nGo' }])
  })
})

describe('tables', () => {
  it('turns text into numbers only when nothing is lost', () => {
    expect(['12', '-3.5', '007', '1.50', '1e5', '12345678901234567890', '', 'x'].map(cellOf)).toEqual([12, -3.5, '007', '1.50', '1e5', '12345678901234567890', '', 'x'])
  })
  it('flattens records and quotes cells', () => {
    const rows = fromJson([{ a: 1, b: { c: 2 } }, { a: null, d: 'x,"y"' }])
    expect(toSeparated(rows, ',')).toBe('a,b,d\r\n1,"{""c"":2}",\r\n,,"x,""y"""\r\n')
    expect(fromJson({ meta: 1, items: [{ a: 1 }] })).toEqual([['a'], [1]])
    expect(fromJson([1, 2])).toEqual([['value'], [1], [2]])
  })
  it('names repeated and empty columns', () => {
    expect(toJson([['a', 'a', ''], [1, 2, 3]], true)).toEqual([{ a: 1, a_2: 2, column3: 3 }])
    expect(toMarkdown([['a|b'], ['x\ny']], true)).toBe('| a\\|b |\n| --- |\n| x<br>y |\n')
  })
})

it('removes comments from JSON but not from its strings', () => {
  expect(JSON.parse(stripComments('{ // note\n "u": "http://x/*y*/" /* z */ }'))).toEqual({ u: 'http://x/*y*/' })
})

it('writes TAR with long names in PAX records', async () => {
  const long = `${'folder/'.repeat(20)}नाम.txt`
  const b = new Uint8Array(await makeTar([{ path: 'a.txt', data: new Blob(['hi']), modified: new Date(1e12) }, { path: long, data: new Blob(['x'.repeat(513)]) }]).arrayBuffer())
  const text = (from: number, to: number) => new TextDecoder().decode(b.subarray(from, to)).replace(/\0.*$/s, '')
  expect(b.length % 512).toBe(0)
  expect([text(0, 100), text(124, 135), text(136, 147), text(257, 262), text(512, 514)]).toEqual(['a.txt', '00000000002', '07346545000', 'ustar', 'hi'])
  const pax = text(1536, 2048)
  expect(pax.endsWith(` path=${long}\n`)).toBe(true)
  expect(Number(pax.split(' ')[0])).toBe(new TextEncoder().encode(pax).length)
  const sum = b.subarray(0, 512).reduce((n, x, i) => n + (i >= 148 && i < 156 ? 32 : x), 0)
  expect(parseInt(text(148, 154), 8)).toBe(sum)
})
