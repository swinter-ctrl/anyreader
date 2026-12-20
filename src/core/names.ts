export const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path

/** Lower-case extension without the dot. Knows compound ones such as tar.gz. */
export function extOf(name: string): string {
  const base = baseName(name).toLowerCase()
  const compound = /\.(tar\.(?:gz|bz2|xz|zst|lz4|lzma))$/.exec(base)
  if (compound) return compound[1]
  const dot = base.lastIndexOf('.')
  if (dot > 0) return base.slice(dot + 1)
  // Dockerfile, Makefile and .gitignore are their own type.
  return base.replace(/^\./, '')
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/** Natural order, folder by folder, so page 2 comes before page 10. */
export function comparePaths(a: string, b: string): number {
  const x = a.split('/'), y = b.split('/')
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const c = collator.compare(x[i], y[i])
    if (c) return c
  }
  return x.length - y.length
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let i = -1
  do { n /= 1024; i++ } while (n >= 1024 && i < units.length - 1)
  return `${n < 10 ? n.toFixed(1) : Math.round(n)} ${units[i]}`
}

const MIME: Record<string, string> = {
  png: 'image/png', apng: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', jpe: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', avif: 'image/avif', bmp: 'image/bmp', svg: 'image/svg+xml', ico: 'image/x-icon', cur: 'image/x-icon',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', ogv: 'video/ogg', '3gp': 'video/3gpp',
  mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4',
  m4b: 'audio/mp4', aac: 'audio/aac', weba: 'audio/webm', pdf: 'application/pdf', html: 'text/html', txt: 'text/plain',
}
export const mimeOf = (ext: string) => MIME[ext] ?? 'application/octet-stream'
