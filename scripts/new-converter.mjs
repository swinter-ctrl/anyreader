// npm run new-converter -- <id> <from,from> <to,to> ["Display name"]
// Creates src/converters/<id> with a manifest and a small working converter.
import { access, mkdir, writeFile } from 'node:fs/promises'

const [id, a, b, name = id] = process.argv.slice(2)
const list = (s) => (s ?? '').split(',').map((e) => e.trim().toLowerCase().replace(/^\./, '')).filter(Boolean)
const from = list(a), to = list(b)

if (!/^[a-z][a-z0-9-]*$/.test(id ?? '') || !from.length || !to.length || ![...from, ...to].every((e) => /^[a-z0-9][a-z0-9.]*$/.test(e))) {
  console.error('Usage: npm run new-converter -- <id> <from,from> <to,to> ["Display name"]\nExample: npm run new-converter -- midi mid,midi wav "MIDI"')
  process.exit(1)
}
const dir = `src/converters/${id}`
if (await access(dir).then(() => true, () => false)) {
  console.error(`${dir} already exists.`)
  process.exit(1)
}
const show = (l) => JSON.stringify(l).replaceAll('"', "'").replaceAll(',', ', ')
await mkdir(dir, { recursive: true })
await writeFile(`${dir}/manifest.ts`, `import { defineConverter } from '../../convert/types'

export default defineConverter({
  id: '${id}',
  name: ${JSON.stringify(name)},
  description: 'One sentence that says what this converter does.',
  from: ${show(from)},
  to: ${show(to)},
  options: [], // see Option in src/convert/types.ts
  load: () => import('./convert'),
})
`)
await writeFile(`${dir}/convert.ts`, `import { result } from '../../convert/files'
import type { Run } from '../../convert/types'

export const run: Run = async (job) => {
  const out: File[] = []
  for (const [i, file] of job.files.entries()) {
    job.signal.throwIfAborted()
    const bytes = await file.arrayBuffer() // turn these into the new format
    out.push(result(bytes, file.name, job.to))
    job.progress((i + 1) / job.files.length)
  }
  return out
}
`)
console.log(`Created ${dir}. Run "npm run dev", choose "Convert or resize" and add a .${from[0]} file.`)
