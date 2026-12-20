import { openZip } from '../../core/archive/zip'
import { sanitize } from '../../core/html'
import { readText } from '../../core/text'
import type { Mount } from '../../core/types'
import { h } from '../../ui/dom'
import { odtToHtml } from './odt'
import { rtfToHtml } from './rtf'

export const mount: Mount = async (ctx) => {
  let html: string
  if (ctx.ext === 'rtf') html = rtfToHtml(new TextDecoder('latin1').decode(await ctx.file.arrayBuffer()))
  else {
    const zip = await openZip(ctx.file)
    ctx.onClose(() => zip.close())
    const part = zip.entries.find((e) => e.path === 'content.xml')
    if (!part) throw new Error('content.xml is missing')
    html = odtToHtml(new DOMParser().parseFromString(await readText(await zip.read(part)), 'application/xml'))
  }
  ctx.root.append(h('article.paper.prose', null, sanitize(html)))
}
