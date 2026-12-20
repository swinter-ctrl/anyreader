import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'richtext',
  name: 'Rich text',
  group: 'Books & documents',
  icon: 'page',
  description: 'Text and basic formatting from RTF and OpenDocument files.',
  extensions: ['rtf', 'odt'],
  load: () => import('./viewer'),
})
