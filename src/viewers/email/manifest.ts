import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'email',
  name: 'Email',
  group: 'Other',
  icon: 'mail',
  description: 'Message, headers and attachments. Remote images and tracking pixels are blocked.',
  extensions: ['eml'],
  load: () => import('./viewer'),
})
