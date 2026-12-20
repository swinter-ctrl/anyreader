import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'markdown',
  name: 'Markdown',
  group: 'Books & documents',
  icon: 'page',
  description: 'GitHub-style Markdown with highlighted code. Switch to the source at any time.',
  extensions: ['md', 'markdown', 'mdown', 'mkd'],
  load: () => import('./viewer'),
})
