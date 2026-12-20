import { quality, sizeOptions } from '../../convert/options'
import { PAPERS, paperOptions } from '../../convert/paper'
import { defineConverter } from '../../convert/types'

const saves = (to: string) => to !== 'pdf'

export default defineConverter({
  id: 'comic',
  name: 'Comics',
  description: 'CBR, CB7 and CBT to CBZ or PDF, with smaller pages for phones and e-readers.',
  from: ['cbr', 'cbz', 'cb7', 'cbt'],
  to: ['cbz', 'pdf', 'zip'],
  options: [
    { id: 'pictures', label: 'Pages', kind: 'select', default: 'keep', when: (_, to) => saves(to), choices: [
      { value: 'keep', label: 'Keep as they are' }, { value: 'jpg', label: 'Save again as JPG' }, { value: 'webp', label: 'Save again as WebP, smaller' },
    ] },
    ...sizeOptions(undefined, ['keep', 'fit', 'percent']).map((o) => ({ ...o, when: (v: Record<string, string | number | boolean>, to: string) => (to === 'pdf' || v.pictures !== 'keep') && o.when!(v, to) })),
    { ...quality(() => true), when: (v, to) => (saves(to) ? v.pictures !== 'keep' : v.resize !== 'keep') },
    ...paperOptions([{ value: 'picture', label: 'As large as the picture' }, ...PAPERS], (to) => to === 'pdf'),
  ],
  priority: 1,
  load: () => import('./convert'),
})
