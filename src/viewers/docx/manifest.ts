import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'docx',
  name: 'Word',
  group: 'Books & documents',
  icon: 'page',
  description: 'Pages, styles, tables, images, footnotes and headers, laid out like the original.',
  extensions: ['docx', 'docm', 'dotx'],
  load: () => import('./viewer'),
})
