import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'html',
  name: 'Web page',
  group: 'Books & documents',
  icon: 'code',
  description: 'Saved pages with their styles. Scripts and network access are blocked.',
  extensions: ['html', 'htm', 'xhtml'],
  load: () => import('./viewer'),
})
