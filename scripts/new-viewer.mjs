// npm run new-viewer -- <id> <ext,ext> ["Display name"]
// Creates src/viewers/<id> with a manifest and a small working viewer.
import { access, mkdir, writeFile } from 'node:fs/promises'

const [id, list, name = id] = process.argv.slice(2)
const exts = (list ?? '').split(',').map((e) => e.trim().toLowerCase().replace(/^\./, '')).filter(Boolean)

if (!/^[a-z][a-z0-9-]*$/.test(id ?? '') || !exts.length || !exts.every((e) => /^[a-z0-9][a-z0-9.]*$/.test(e))) {
  console.error('Usage: npm run new-viewer -- <id> <ext,ext> ["Display name"]\nExample: npm run new-viewer -- midi mid,midi "MIDI"')
  process.exit(1)
}
const dir = `src/viewers/${id}`
if (await access(dir).then(() => true, () => false)) {
  console.error(`${dir} already exists.`)
  process.exit(1)
}
await mkdir(dir, { recursive: true })
await writeFile(`${dir}/manifest.ts`, `import { defineViewer } from '../../core/types'

export default defineViewer({
  id: '${id}',
  name: ${JSON.stringify(name)},
  group: 'Other', // see GROUPS in src/core/types.ts
  icon: 'file',
  description: 'One sentence that says what this viewer does.',
  extensions: ${JSON.stringify(exts).replaceAll('"', "'").replaceAll(',', ', ')},
  load: () => import('./viewer'),
})
`)
await writeFile(`${dir}/viewer.ts`, `import { ReaderError, type Mount } from '../../core/types'
import { h } from '../../ui/dom'

export const mount: Mount = async (ctx) => {
  const bytes = new Uint8Array(await ctx.file.arrayBuffer())
  if (!bytes.length) throw new ReaderError('This file is empty.')
  ctx.toolbar.text(\`\${bytes.length.toLocaleString()} bytes\`)
  ctx.root.append(h('p', { style: 'padding: 24px' }, \`Parse \${ctx.file.name} here.\`))
}
`)
console.log(`Created ${dir}. Run "npm run dev" and open a .${exts[0]} file.`)
