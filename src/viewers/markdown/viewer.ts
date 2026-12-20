import { renderMarkdown } from '../../core/markdown'
import { readText } from '../../core/text'
import type { Mount } from '../../core/types'
import { h } from '../../ui/dom'

export const mount: Mount = async (ctx) => {
  ctx.root.append(h('article.paper.prose', null, await renderMarkdown(await readText(ctx.file))))
}
