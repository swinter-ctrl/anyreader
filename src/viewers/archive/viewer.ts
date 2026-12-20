import { openArchive } from '../../core/archive'
import type { Mount } from '../../core/types'
import { mountBrowser } from './browser'

export const mount: Mount = async (ctx) => mountBrowser(ctx, await openArchive(ctx.file, ctx.askPassword))
