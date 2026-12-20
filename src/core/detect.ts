import { extOf } from './names'

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n))
const starts = (b: Uint8Array, ...sig: number[]) => sig.every((v, i) => b[i] === v)

/** Identifies a file from its first bytes. Returns an extension, or null when there is no known signature. */
export function sniff(b: Uint8Array): string | null {
  if (ascii(b, 0, 2) === 'PK' && [0x0304, 0x0506, 0x0708].includes((b[2] << 8) | b[3])) return 'zip'
  if (ascii(b, 0, 6) === 'Rar!\x1a\x07') return 'rar'
  if (starts(b, 0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c)) return '7z'
  if (starts(b, 0x1f, 0x8b)) return 'gz'
  if (ascii(b, 0, 3) === 'BZh') return 'bz2'
  if (starts(b, 0xfd, 0x37, 0x7a, 0x58, 0x5a)) return 'xz'
  if (starts(b, 0x28, 0xb5, 0x2f, 0xfd)) return 'zst'
  if (ascii(b, 257, 5) === 'ustar') return 'tar'
  if (ascii(b, 0, 4) === 'MSCF') return 'cab'
  if (starts(b, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1)) return 'ole'
  if (ascii(b, 0, 1024).includes('%PDF-')) return 'pdf'
  if (ascii(b, 0, 5) === '{\\rtf') return 'rtf'
  if (starts(b, 0x89, 0x50, 0x4e, 0x47)) return 'png'
  if (starts(b, 0xff, 0xd8, 0xff)) return 'jpg'
  if (ascii(b, 0, 4) === 'GIF8') return 'gif'
  if (ascii(b, 0, 4) === '8BPS') return 'psd'
  if (ascii(b, 0, 4) === 'qoif') return 'qoi'
  if (starts(b, 0xff, 0x0a) || starts(b, 0, 0, 0, 0x0c, 0x4a, 0x58, 0x4c, 0x20)) return 'jxl'
  if (starts(b, 0x49, 0x49, 0x2a, 0) || starts(b, 0x4d, 0x4d, 0, 0x2a) || starts(b, 0x49, 0x49, 0x2b, 0)) return 'tiff'
  if (ascii(b, 0, 4) === 'RIFF') {
    const kind = ascii(b, 8, 4)
    if (kind === 'WEBP') return 'webp'
    if (kind === 'WAVE') return 'wav'
    if (kind === 'AVI ') return 'avi'
  }
  if (ascii(b, 4, 4) === 'ftyp') {
    const brand = ascii(b, 8, 4)
    if (/^avi[fs]$/.test(brand)) return 'avif'
    if (/^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(brand)) return ascii(b, 16, 24).includes('avif') ? 'avif' : 'heic'
    if (brand === 'M4A ' || brand === 'M4B ') return 'm4a'
    if (brand === 'qt  ') return 'mov'
    if (brand === 'crx ') return 'cr3'
    return 'mp4'
  }
  if (starts(b, 0x1a, 0x45, 0xdf, 0xa3)) return 'mkv'
  if (ascii(b, 0, 4) === 'OggS') return 'ogg'
  if (ascii(b, 0, 4) === 'fLaC') return 'flac'
  if (ascii(b, 0, 3) === 'ID3') return 'mp3'
  if (ascii(b, 0, 15) === 'SQLite format 3') return 'sqlite'
  if (ascii(b, 0, 4) === 'PAR1') return 'parquet'
  if (ascii(b, 0, 4) === 'wOFF') return 'woff'
  if (ascii(b, 0, 4) === 'wOF2') return 'woff2'
  if (ascii(b, 0, 4) === 'OTTO') return 'otf'
  if (ascii(b, 0, 4) === 'glTF') return 'glb'
  if (ascii(b, 0, 18) === 'Kaydara FBX Binary') return 'fbx'
  if (ascii(b, 60, 8) === 'BOOKMOBI') return 'mobi'
  return null
}

const COMIC = ['cbz', 'cbr', 'cb7', 'cbt']

/**
 * Formats whose files legitimately carry another format's signature.
 * Comic archives are listed under every container because mislabelled ones are common.
 */
const CARRIED_BY: Record<string, string[]> = {
  zip: [
    ...COMIC, 'docx', 'docm', 'dotx', 'xlsx', 'xlsm', 'xlsb', 'pptx', 'pptm', 'ppsx', 'odt', 'ods', 'odp', 'numbers', 'epub', 'fbz',
    '3mf', 'kmz', 'jar', 'apk', 'aab', 'ipa', 'xpi', 'whl', 'nupkg', 'vsix', 'war', 'usdz', 'zipx', 'sketch',
  ],
  rar: COMIC,
  '7z': COMIC,
  tar: COMIC,
  gz: ['tgz', 'tar.gz', 'svgz'],
  bz2: ['tbz2', 'tar.bz2'],
  xz: ['txz', 'tar.xz'],
  zst: ['tzst', 'tar.zst'],
  ole: ['xls', 'xlt', 'doc', 'ppt', 'msg', 'msi'],
  tiff: ['tif', 'dng', 'nef', 'cr2', 'arw', 'pef', 'srw', 'nrw', 'sr2'],
  jpg: ['jpeg', 'jfif', 'jpe'],
  png: ['apng'],
  psd: ['psb'],
  heic: ['heif'],
  mkv: ['webm', 'mka'],
  mp4: ['m4v', 'm4a', 'm4b', '3gp', 'mov'],
  mov: ['mp4', 'm4v'],
  m4a: ['m4b', 'mp4'],
  ogg: ['oga', 'ogv', 'opus'],
  mp3: ['aac', 'flac'],
  sqlite: ['db', 'sqlite3', 'db3', 's3db'],
  mobi: ['azw', 'azw3', 'prc'],
  pdf: ['ai'],
}

/** True when the sample looks like text in UTF-8, UTF-16 or a single-byte encoding. */
export function looksLikeText(b: Uint8Array): boolean {
  if (!b.length || starts(b, 0xff, 0xfe) || starts(b, 0xfe, 0xff)) return true
  let control = 0
  for (const c of b) {
    if (c === 0) return false
    if (c < 9 || (c > 13 && c < 32 && c !== 27)) control++
  }
  return control / b.length < 0.02
}

export interface Detection {
  ext: string
  /** Set when the content does not match the file name. */
  mismatch?: { named: string; actual: string }
}

export function resolveType(nameExt: string, head: Uint8Array, known: ReadonlySet<string>): Detection {
  const found = sniff(head)
  if (found) {
    if (nameExt === found || CARRIED_BY[found]?.includes(nameExt)) return { ext: nameExt }
    return known.has(nameExt) ? { ext: found, mismatch: { named: nameExt, actual: found } } : { ext: found }
  }
  if (known.has(nameExt)) return { ext: nameExt }
  return { ext: looksLikeText(head) ? 'txt' : nameExt || 'bin' }
}

export async function detect(file: File, known: ReadonlySet<string>): Promise<Detection> {
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
  return resolveType(extOf(file.name), head, known)
}
