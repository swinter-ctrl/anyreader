import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'font',
  name: 'Font',
  group: 'Other',
  icon: 'font',
  description: 'Type your own text, see every size, and browse the characters.',
  extensions: ['ttf', 'otf', 'woff', 'woff2'],
  load: () => import('./viewer'),
})
