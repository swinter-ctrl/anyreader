import hljs from 'highlight.js'
import './highlight.css'

/** File extensions that highlight.js knows under another name. */
const ALIASES: Record<string, string> = {
  mts: 'ts', cts: 'ts', mjs: 'js', cjs: 'js', jsonc: 'json', json5: 'json', geojson: 'json', ipynb: 'json', webmanifest: 'json', gltf: 'json', har: 'json',
  h: 'c', hh: 'cpp', hpp: 'cpp', ino: 'cpp', vue: 'html', svelte: 'html', astro: 'html', xsl: 'xml', xsd: 'xml', plist: 'xml', gpx: 'xml', kml: 'xml', resx: 'xml', csproj: 'xml', dae: 'xml',
  zsh: 'bash', fish: 'bash', bashrc: 'bash', zshrc: 'bash', profile: 'bash', env: 'bash', conf: 'ini', cfg: 'ini', toml: 'ini', editorconfig: 'ini', gitconfig: 'ini', properties: 'properties',
  patch: 'diff', kts: 'kotlin', psm1: 'powershell', pyi: 'python', pyw: 'python', rmd: 'markdown', mk: 'makefile', cmd: 'bat', containerfile: 'dockerfile', f90: 'fortran', jl: 'julia', ex: 'elixir', exs: 'elixir', tf: 'ini',
}

/** Highlighted HTML, or null when the language is unknown. The output is escaped by highlight.js. */
export function highlight(code: string, lang: string): string | null {
  const name = ALIASES[lang] ?? lang
  return hljs.getLanguage(name) ? hljs.highlight(code, { language: name, ignoreIllegals: true }).value : null
}
