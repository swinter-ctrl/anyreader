import { marked } from 'marked'
import { highlight } from './highlight'
import { sanitize } from './html'

export async function renderMarkdown(source: string): Promise<DocumentFragment> {
  // Front matter is settings for a site builder, not content
  const frag = sanitize(await marked.parse(source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')))
  for (const code of frag.querySelectorAll('pre > code')) {
    const lang = /language-(\S+)/.exec(code.className)?.[1]
    const html = lang && highlight(code.textContent ?? '', lang)
    if (html) code.innerHTML = html
  }
  return frag
}
