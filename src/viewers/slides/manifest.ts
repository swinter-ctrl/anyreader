import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'slides',
  name: 'PowerPoint',
  group: 'Books & documents',
  icon: 'slides',
  description: 'Text, pictures, shapes and tables in place. Charts, SmartArt and animations are left out.',
  extensions: ['pptx', 'pptm', 'ppsx'],
  load: () => import('./viewer'),
})
