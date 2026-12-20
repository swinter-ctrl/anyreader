/** Reads "90", "1:30", "01:02:03.5" and "00:01:02,500" as seconds. Null when it is none of these. */
export function parseTime(text: string): number | null {
  const m = /^(?:(?:(\d+):)?(\d{1,2}):)?(\d+(?:[.,]\d+)?)$/.exec(text.trim())
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3].replace(',', '.')) : null
}
