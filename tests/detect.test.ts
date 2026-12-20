import { describe, expect, it } from 'vitest'
import { resolveType, sniff } from '../src/core/detect'
import { comparePaths, extOf, formatBytes } from '../src/core/names'
import { decodeText } from '../src/core/text'

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
const known = new Set(['cbr', 'cbz', 'zip', 'rar', 'jpg', 'png', 'docx', 'txt', 'mkv', 'webm', 'csv'])
const ZIP = bytes('PK\x03\x04rest')
const RAR5 = bytes('Rar!\x1a\x07\x01\x00')
const PNG = bytes('\x89PNG\r\n\x1a\n')

describe('sniff', () => {
  it('knows common signatures', () => {
    expect(sniff(ZIP)).toBe('zip')
    expect(sniff(RAR5)).toBe('rar')
    expect(sniff(bytes('%PDF-1.7'))).toBe('pdf')
    expect(sniff(bytes('\0\0\0\x18ftypheic\0\0\0\0mif1heic'))).toBe('heic')
    expect(sniff(bytes('\0\0\0\x18ftypisom'))).toBe('mp4')
    expect(sniff(bytes('hello'))).toBeNull()
    expect(sniff(new Uint8Array())).toBeNull()
  })
})

describe('resolveType', () => {
  it('keeps names that fit the content', () => {
    expect(resolveType('docx', ZIP, known)).toEqual({ ext: 'docx' })
    expect(resolveType('webm', bytes('\x1a\x45\xdf\xa3'), known)).toEqual({ ext: 'webm' })
  })
  it('accepts comics packed with the wrong archiver', () => {
    expect(resolveType('cbr', ZIP, known)).toEqual({ ext: 'cbr' })
    expect(resolveType('cbz', RAR5, known)).toEqual({ ext: 'cbz' })
  })
  it('trusts the content over a wrong name', () => {
    expect(resolveType('jpg', PNG, known)).toEqual({ ext: 'png', mismatch: { named: 'jpg', actual: 'png' } })
  })
  it('falls back to text or the unknown extension', () => {
    expect(resolveType('weird', bytes('plain words\n'), known)).toEqual({ ext: 'txt' })
    expect(resolveType('weird', bytes('\0\x01\x02'), known)).toEqual({ ext: 'weird' })
    expect(resolveType('csv', bytes('a,b'), known)).toEqual({ ext: 'csv' })
  })
})

describe('names', () => {
  it('reads extensions', () => {
    expect(extOf('a/b/Backup.TAR.GZ')).toBe('tar.gz')
    expect(extOf('photo.JPeG')).toBe('jpeg')
    expect(extOf('.gitignore')).toBe('gitignore')
    expect(extOf('Dockerfile')).toBe('dockerfile')
  })
  it('sorts pages the way people number them', () => {
    expect(['p10.jpg', 'p2.jpg', 'ch2/p1.jpg', 'ch10/p1.jpg', 'P1.jpg'].sort(comparePaths)).toEqual(['ch2/p1.jpg', 'ch10/p1.jpg', 'P1.jpg', 'p2.jpg', 'p10.jpg'])
  })
  it('formats sizes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(50 * 1024 ** 2)).toBe('50 MB')
  })
})

describe('decodeText', () => {
  it('handles encodings', () => {
    expect(decodeText(new TextEncoder().encode('naïve 漢字')).text).toBe('naïve 漢字')
    expect(decodeText(Uint8Array.of(0x63, 0x61, 0x66, 0xe9))).toEqual({ text: 'café', encoding: 'Windows-1252' })
    expect(decodeText(Uint8Array.of(0xff, 0xfe, 0x41, 0)).text).toBe('A')
  })
  it('survives a character cut at the end of a partial read', () => {
    expect(decodeText(new TextEncoder().encode('ok é').slice(0, -1), true).encoding).toBe('UTF-8')
  })
})
