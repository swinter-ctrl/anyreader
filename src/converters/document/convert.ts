import { openZip } from '../../core/archive/zip'
import { readText } from '../../core/text'
import { ReaderError } from '../../core/types'
import { fromHtml, tidy } from '../../convert/documents'
import { dataUrl, result, stem } from '../../convert/files'
import { DOCUMENT_CSS, printHtml } from '../../convert/print'
import type { Run } from '../../convert/types'
import { escapeHtml } from '../../viewers/richtext/escape'

export const run: Run = async (job) => {
  const out: File[] = []
  for (const [i, file] of job.files.entries()) {
    job.signal.throwIfAborted()
    const ext = job.exts[i]
    if (job.to === 'pdf' && ['docx', 'docm', 'dotx'].includes(ext)) await printWord(file)
    else {
      const html = await toHtml(file, ext)
      if (job.to === 'pdf') await printHtml(tidy(html).innerHTML, stem(file.name), DOCUMENT_CSS)
      else out.push(result(await fromHtml(html, job.to, file.name), file.name, job.to))
    }
    job.progress((i + 1) / job.files.length)
  }
  return out
}

/** Reads any supported document as HTML. It is not cleaned yet. */
async function toHtml(file: File, ext: string): Promise<string> {
  switch (ext) {
    case 'docx': case 'docm': case 'dotx': {
      const { default: mammoth } = await import('mammoth')
      return (await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, { styleMap: ['u => u'] })).value
    }
    case 'odt': {
      const zip = await openZip(file)
      try {
        const part = zip.entries.find((e) => e.path === 'content.xml')
        if (!part) throw new Error('content.xml is missing')
        const { odtToHtml } = await import('../../viewers/richtext/odt')
        return odtToHtml(new DOMParser().parseFromString(await readText(await zip.read(part)), 'application/xml'))
      } finally { zip.close() }
    }
    case 'rtf': return (await import('../../viewers/richtext/rtf')).rtfToHtml(new TextDecoder('latin1').decode(await file.arrayBuffer()))
    case 'md': case 'markdown': case 'mdown': case 'mkd': {
      const { marked } = await import('marked')
      return marked.parse((await readText(file)).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, ''))
    }
    case 'html': case 'htm': case 'xhtml': return readText(file)
    case 'eml': return emailHtml(file)
    case 'epub': case 'mobi': case 'azw': case 'azw3': case 'prc': case 'fb2': case 'fbz': return bookHtml(file)
  }
  // Blank lines part paragraphs. Single line breaks stay.
  return (await readText(file)).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/).filter((p) => p.trim())
    .map((p) => `<p>${escapeHtml(p).replaceAll('\n', '<br>')}</p>`).join('\n')
}

async function bookHtml(file: File): Promise<string> {
  const { makeBook } = await import('foliate-js/view.js')
  const book = await makeBook(file).catch((e) => {
    if (/encrypt|drm/i.test(String(e))) throw new ReaderError('This book is protected by DRM.', 'It only opens in the store app it came from.')
    throw e
  })
  const name = book.metadata?.title
  const title = typeof name === 'string' ? name : Object.values(name ?? {})[0]
  let html = ''
  for (const section of book.sections) {
    if (section.linear === 'no') continue
    const doc = new DOMParser().parseFromString(await (await fetch(await section.load())).text(), 'text/html')
    for (const img of doc.querySelectorAll('img, image')) {
      const src = img.getAttribute('src') ?? img.getAttribute('href') ?? img.getAttribute('xlink:href')
      if (!src?.startsWith('blob:')) continue
      const own = document.createElement('img')
      own.src = await dataUrl(await (await fetch(src)).blob())
      own.alt = img.getAttribute('alt') ?? ''
      ;(img.closest('svg') ?? img).replaceWith(own)
    }
    for (const x of doc.querySelectorAll('style, script, title')) x.remove()
    html += doc.body.innerHTML + '\n'
    section.unload?.()
  }
  book.destroy?.()
  if (!html.trim()) throw new Error('no chapters found')
  const start = new DOMParser().parseFromString(html, 'text/html').body.textContent!.slice(0, 500)
  return title && !start.includes(title) ? `<h1>${escapeHtml(title)}</h1>${html}` : html
}

async function emailHtml(file: File): Promise<string> {
  const { default: PostalMime } = await import('postal-mime')
  const mail = await new PostalMime({ attachmentEncoding: 'arraybuffer' }).parse(await file.arrayBuffer())
  let html = mail.html ?? `<pre>${escapeHtml(mail.text ?? '')}</pre>`
  for (const a of mail.attachments) {
    const id = a.contentId?.replace(/^<|>$/g, '')
    if (id && html.includes(`cid:${id}`)) html = html.replaceAll(`cid:${id}`, await dataUrl(new Blob([a.content as ArrayBuffer], { type: a.mimeType })))
  }
  const who = (list?: { name?: string; address?: string }[]) => (list ?? []).map((a) => [a.name, a.address && `<${a.address}>`].filter(Boolean).join(' ')).join(', ')
  const facts = [['From', who(mail.from && [mail.from])], ['To', who(mail.to)], ['Cc', who(mail.cc)], ['Date', mail.date ? new Date(mail.date).toLocaleString() : '']]
  return `<h1>${escapeHtml(mail.subject || 'No subject')}</h1><p>${facts.filter(([, v]) => v).map(([k, v]) => `<strong>${k}:</strong> ${escapeHtml(v)}`).join('<br>')}</p><hr>${html}`
}

/** Word files print from the page view, which keeps their layout. */
async function printWord(file: File) {
  const { renderAsync } = await import('docx-preview')
  const styles = document.createElement('div'), pages = document.createElement('div'), off = document.createElement('div')
  // It measures text, so it has to be in the page
  off.style.cssText = 'position:fixed;left:-20000px;top:0;visibility:hidden'
  off.append(styles, pages)
  document.body.append(off)
  try {
    await renderAsync(file, pages, styles, { useBase64URL: true, experimental: true, renderComments: false, renderChanges: false, ignoreLastRenderedPageBreak: false })
    for (const a of pages.querySelectorAll('a')) if (!/^(https?:|mailto:|#)/i.test(a.getAttribute('href') ?? '')) a.removeAttribute('href')
    const first = pages.querySelector<HTMLElement>('section')
    const w = first?.offsetWidth || 794, ht = (first && parseFloat(getComputedStyle(first).minHeight)) || 1123
    const css = [...styles.querySelectorAll('style')].map((s) => s.textContent).join('\n').replaceAll('</style', '')
    await printHtml(pages.innerHTML, stem(file.name), `${css}
      @page{size:${w}px ${ht}px;margin:0}body{margin:0}.docx-wrapper{background:none!important;padding:0!important;display:block!important}
      .docx-wrapper>section.docx{box-shadow:none!important;margin:0!important;break-after:page}.docx-wrapper>section.docx:last-child{break-after:auto}`)
  } finally { off.remove() }
}
