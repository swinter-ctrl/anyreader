import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'pdf',
  name: 'PDF',
  group: 'Books & documents',
  icon: 'page',
  description: 'Selectable text, search, outline, form fields, and password-protected files.',
  extensions: ['pdf', 'ai'],
  load: () => import('./viewer'),
})
