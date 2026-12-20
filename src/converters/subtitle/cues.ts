import { parseTime } from '../../convert/time'

export interface Cue { start: number; end: number; text: string }

const stamp = (t: number, mark: string) => {
  const ms = Math.max(0, Math.round(t * 1000)), two = (n: number) => String(n).padStart(2, '0')
  return `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${mark}${String(ms % 1000).padStart(3, '0')}`
}

export function readCues(source: string): Cue[] {
  const text = source.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  const out: Cue[] = []
  if (/^\[Events\]/im.test(text)) {
    let names = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text']
    for (const line of text.slice(text.search(/^\[Events\]/im)).split('\n')) {
      const format = /^Format:\s*(.+)/i.exec(line)
      if (format) { names = format[1].split(',').map((s) => s.trim().toLowerCase()); continue }
      const body = /^Dialogue:\s*(.+)/i.exec(line)?.[1]
      if (!body) continue
      // Only the last field may hold commas
      const cells = body.split(','), parts = [...cells.slice(0, names.length - 1), cells.slice(names.length - 1).join(',')]
      const start = parseTime(parts[names.indexOf('start')] ?? ''), end = parseTime(parts[names.indexOf('end')] ?? '')
      const words = (parts[names.indexOf('text')] ?? '').replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n').replace(/\\h/g, ' ').trim()
      if (start !== null && end !== null && words) out.push({ start, end, text: words })
    }
    return out.sort((a, b) => a.start - b.start)
  }
  for (const block of text.split(/\n[ \t]*\n+/)) {
    const lines = block.split('\n'), at = lines.findIndex((l) => l.includes('-->'))
    if (at < 0) continue
    const [a, b] = lines[at].split('-->').map((s) => parseTime(s.trim().split(/\s+/)[0]))
    const words = lines.slice(at + 1).join('\n').trim()
    if (a !== null && b !== null && words) out.push({ start: a, end: b, text: words })
  }
  return out
}

export function writeCues(cues: Cue[], to: string, shift = 0): string {
  const bare = (s: string) => s.replace(/<[^>]+>/g, '')
  if (to === 'txt') return cues.map((c) => bare(c.text)).join('\n') + '\n'
  const moved = cues.map((c) => ({ ...c, start: c.start + shift, end: c.end + shift })).filter((c) => c.end > 0)
  // SRT players know b, i, u and font. WebVTT has voice and class tags that they would show as text.
  if (to === 'srt') return moved.map((c, i) => `${i + 1}\n${stamp(c.start, ',')} --> ${stamp(c.end, ',')}\n${c.text.replace(/<(?!\/?(?:b|i|u|font)\b)[^>]+>/gi, '')}\n`).join('\n')
  return `WEBVTT\n\n${moved.map((c) => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text.replace(/<\/?font[^>]*>/gi, '')}\n`).join('\n')}`
}
