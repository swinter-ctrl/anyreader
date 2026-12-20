import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'comic',
  name: 'Comic reader',
  group: 'Comics',
  icon: 'book',
  description: 'Single page, two-page and long-strip reading, right-to-left for manga, thumbnails, and your place kept.',
  extensions: ['cbr', 'cbz', 'cb7', 'cbt'],
  load: () => import('./viewer'),
})
