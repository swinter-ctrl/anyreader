import { lockedFrame } from '../../core/html'
import { readText } from '../../core/text'
import type { Mount } from '../../core/types'

export const mount: Mount = async (ctx) => {
  ctx.toolbar.text('Scripts and network blocked')
  ctx.root.append(lockedFrame(await readText(ctx.file), ctx.file.name))
}
