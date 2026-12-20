import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'ebook',
  name: 'E-book',
  group: 'Books & documents',
  icon: 'bookmark',
  description: 'Contents, text size, light, sepia and dark pages, paged or scrolling, and your place kept. Books without DRM only.',
  extensions: ['epub', 'mobi', 'azw', 'azw3', 'prc', 'fb2', 'fbz'],
  load: () => import('./viewer'),
})
