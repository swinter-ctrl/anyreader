import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'text',
  name: 'Text and code',
  group: 'Text & code',
  icon: 'code',
  description: 'Highlighting, line numbers, wrapping, JSON formatting, and automatic text encoding.',
  extensions: [
    'txt', 'log', 'nfo', 'srt', 'vtt', 'ass', 'lrc', 'ics', 'vcf', 'tex', 'bib', 'rst', 'adoc', 'diff', 'patch',
    'json', 'jsonc', 'json5', 'jsonl', 'ndjson', 'geojson', 'har', 'ipynb', 'webmanifest', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf', 'env', 'properties', 'reg',
    'xml', 'xsl', 'xsd', 'plist', 'gpx', 'kml', 'rss', 'atom', 'resx', 'csproj',
    'js', 'mjs', 'cjs', 'jsx', 'ts', 'mts', 'cts', 'tsx', 'vue', 'svelte', 'astro', 'css', 'scss', 'sass', 'less', 'graphql', 'wat',
    'py', 'pyi', 'rb', 'php', 'java', 'kt', 'kts', 'scala', 'groovy', 'gradle', 'c', 'h', 'cpp', 'cc', 'cxx', 'hpp', 'hh', 'ino', 'cs', 'fs', 'vb',
    'go', 'rs', 'swift', 'm', 'mm', 'dart', 'lua', 'pl', 'pm', 'r', 'jl', 'hs', 'elm', 'ex', 'exs', 'erl', 'clj', 'lisp', 'ml', 'nim', 'zig', 'f90', 'asm', 's', 'v', 'sol',
    'sql', 'sh', 'bash', 'zsh', 'fish', 'ps1', 'psm1', 'bat', 'cmd', 'tf', 'proto', 'cmake', 'mk', 'makefile', 'dockerfile', 'gitignore', 'gitattributes', 'editorconfig', 'npmrc', 'license', 'readme',
    // Also available as source through "Open with"
    'md', 'markdown', 'html', 'htm', 'xhtml', 'svg', 'csv', 'tsv', 'eml', 'fb2', 'obj', 'gltf', 'dae', 'rtf',
  ],
  priority: -2,
  fallback: true,
  load: () => import('./viewer'),
})
