/// <reference types="vitest/config" />
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join, relative } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/**
 * The production page may only talk to its own origin. That keeps the
 * "nothing is uploaded" promise honest and stops scripts and tracking pixels
 * inside opened e-books, emails and HTML files.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline' blob: data:",
  "img-src 'self' blob: data:",
  "media-src 'self' blob: data:",
  "font-src 'self' blob: data:",
  "connect-src 'self' blob: data:",
  "frame-src 'self' blob: data:",
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const csp = (): Plugin => ({
  name: 'anyreader-csp',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
  ],
})

/**
 * woff2-encoder builds its one call wrapper from a string, which the policy above forbids.
 * This puts an ordinary function in its place. Remove it when the library stops using eval.
 */
const noEval = (): Plugin => ({
  name: 'anyreader-no-eval',
  apply: 'build',
  transform(code, id) {
    if (!/woff2-encoder[\\/]dist[\\/]index\.js/.test(id)) return
    const call = /\(function\(A,g\)\{if\(!\(A instanceof Function\)\).{0,400}?\}\)\(Function,h\)\.apply\(null,F\)/
    if (!call.test(code)) throw new Error('woff2-encoder changed. Check noEval in vite.config.ts.')
    // g: argument types, B: caller, I: function, AD: clean-up, i: whether it returns a value
    return { code: code.replace(call, () => '(function(...a){const d=[],r=B(I,...a.map((x,n)=>g[n+2].toWireType(d,x)));AD(d);if(i)return g[0].fromWireType(r)})'), map: null }
  },
})

async function walk(dir: string): Promise<string[]> {
  const out: string[] = []
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) out.push(...(await walk(p)))
    else out.push(p)
  }
  return out
}

/** Writes dist/sw.js with the full list of built files, for offline use. */
const serviceWorker = (): Plugin => {
  let outDir = 'dist'
  let shell: string[] = []
  return {
    name: 'anyreader-sw',
    apply: 'build',
    configResolved: (c) => void (outDir = c.build.outDir),
    generateBundle(_, bundle) {
      // What the start page needs: the entry, its static imports, and their styles
      const need = new Set<string>()
      const visit = (name: string) => {
        const c = bundle[name]
        if (!c || need.has(name)) return
        need.add(name)
        if (c.type !== 'chunk') return
        c.imports.forEach(visit)
        c.viteMetadata?.importedCss.forEach((f) => need.add(f))
      }
      for (const c of Object.values(bundle)) if (c.type === 'chunk' && c.isEntry) visit(c.fileName)
      shell = ['./', './index.html', './manifest.webmanifest', './icon.svg', ...[...need].map((f) => './' + f)]
    },
    async closeBundle() {
      const files = (await walk(outDir)).filter((f) => !/(sw\.js|\.map|LICENSE[^/\\]*)$/.test(f)).sort()
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(await readFile(f))
      const list = files.map((f) => './' + relative(outDir, f).replaceAll('\\', '/'))
      const src = await readFile('src/sw.js', 'utf8')
      await writeFile(
        join(outDir, 'sw.js'),
        src.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__SHELL__', JSON.stringify(shell)).replace('__FILES__', JSON.stringify(list)),
      )
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [csp(), noEval(), serviceWorker()],
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 4000 },
  optimizeDeps: { exclude: ['node-unrar-js', '@jsquash/jxl', 'foliate-js', 'libarchive.js'] },
  test: { include: ['tests/**/*.test.ts'] },
})
