import PostalMime from 'postal-mime'
import { lockedFrame } from '../../core/html'
import { formatBytes } from '../../core/names'
import type { Mount } from '../../core/types'
import { h } from '../../ui/dom'
import { icon } from '../../ui/icons'
import './email.css'

export const mount: Mount = async (ctx) => {
  const mail = await new PostalMime({ attachmentEncoding: 'arraybuffer' }).parse(await ctx.file.arrayBuffer())
  const who = (list?: { name?: string; address?: string }[]) =>
    list?.map((a) => (a.name ? `${a.name} <${a.address ?? ''}>` : a.address)).join(', ')
  const fact = (k: string, v?: string | null) => (v ? [h('dt', null, k), h('dd', null, v)] : [])
  const attachments = mail.attachments.map((a) => ({ ...a, file: new File([a.content as ArrayBuffer], a.filename || 'attachment', { type: a.mimeType }) }))

  let html = mail.html ?? ''
  for (const a of attachments) {
    const id = a.contentId?.replace(/^<|>$/g, '')
    if (id && html.includes(`cid:${id}`)) html = html.replaceAll(`cid:${id}`, await dataUrl(a.file))
  }
  ctx.root.append(h('div.mail', null,
    h('header.mail-head', null,
      h('h2', null, mail.subject || 'No subject'),
      h('dl', null,
        fact('From', who(mail.from && [mail.from])), fact('To', who(mail.to)), fact('Cc', who(mail.cc)),
        fact('Date', mail.date && new Date(mail.date).toLocaleString())),
      attachments.length > 0 && h('div.mail-files', null, attachments.map(({ file }) =>
        h('button', { type: 'button', onclick: () => void ctx.open(file) }, icon('file'), `${file.name}, ${formatBytes(file.size)}`)))),
    /<img[^>]+src\s*=\s*["']?\s*(https?:)?\/\//i.test(html) && h('p.mail-note', null, 'Pictures stored online are not loaded, because they can tell the sender you opened this email.'),
    html ? lockedFrame(html, 'Message') : h('pre.mail-text', null, mail.text ?? '')))
}

const dataUrl = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader()
  r.onload = () => ok(r.result as string)
  r.onerror = () => no(r.error)
  r.readAsDataURL(b)
})
