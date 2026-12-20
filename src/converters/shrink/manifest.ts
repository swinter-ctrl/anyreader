import { maxSize } from '../../convert/options'
import { defineConverter } from '../../convert/types'

const TYPES = ['docx', 'docm', 'pptx', 'pptm', 'ppsx', 'xlsx', 'xlsm', 'epub', 'odt', 'odp', 'ods']

export default defineConverter({
  id: 'shrink',
  name: 'Office files and e-books',
  description: 'Make Word, PowerPoint, Excel, OpenDocument and EPUB files smaller. Only the pictures inside change.',
  from: TYPES,
  to: TYPES,
  targets: (ext) => [ext],
  notes: Object.fromEntries(TYPES.map((t) => [t, 'Makes the same file smaller by shrinking the pictures inside. Text and layout stay as they are.'])),
  options: [
    { id: 'squeeze', label: 'Pictures inside', kind: 'select', default: 'medium', choices: [
      { value: 'light', label: 'A little smaller' }, { value: 'medium', label: 'Smaller, good for screens' }, { value: 'strong', label: 'Smallest' },
    ] },
    maxSize(() => true),
  ],
  priority: -1,
  load: () => import('./convert'),
})
