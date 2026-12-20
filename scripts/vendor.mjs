// Copies runtime assets that libraries fetch by URL into public/vendor.
// The folder is generated, so it is git-ignored.
import { cp, mkdir, rm } from 'node:fs/promises'

const out = 'public/vendor'
const nm = 'node_modules'
const copies = [
  [`${nm}/libarchive.js/dist/worker-bundle.js`, `${out}/libarchive/worker-bundle.js`],
  [`${nm}/libarchive.js/dist/libarchive.wasm`, `${out}/libarchive/libarchive.wasm`],
  [`${nm}/pdfjs-dist/cmaps`, `${out}/pdfjs/cmaps`],
  [`${nm}/pdfjs-dist/standard_fonts`, `${out}/pdfjs/standard_fonts`],
  [`${nm}/pdfjs-dist/wasm`, `${out}/pdfjs/wasm`],
  [`${nm}/pdfjs-dist/iccs`, `${out}/pdfjs/iccs`],
]

await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })
for (const [from, to] of copies) await cp(from, to, { recursive: true })
