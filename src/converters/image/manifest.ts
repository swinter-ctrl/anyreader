import { IMAGE_EXTENSIONS } from '../../core/images/formats'
import { maxSize, quality, sizeOptions } from '../../convert/options'
import { defineConverter } from '../../convert/types'
import { PAPERS, paperOptions } from '../../convert/paper'

const LOSSY = ['jpg', 'webp', 'avif', 'jxl', 'same']
const STILL = ['same', 'jpg', 'png', 'webp', 'avif', 'jxl', 'gif', 'tiff', 'bmp', 'ico', 'pdf']
const has = (list: string[]) => (to: string) => list.includes(to)

export default defineConverter({
  id: 'image',
  name: 'Pictures',
  description: 'Change the format, the size in pixels, or the size in KB. Join pictures into one PDF.',
  from: IMAGE_EXTENSIONS,
  to: [...STILL, 'mp4', 'webm'],
  targets: (ext) => (['gif', 'apng', 'webp'].includes(ext) ? [...STILL, 'mp4', 'webm'] : STILL),
  join: { pdf: 'Put all pictures into one PDF' },
  joined: ['pdf'],
  notes: {
    same: 'Keeps each picture’s format. Types that cannot be saved, such as HEIC and RAW, become JPG.',
    ico: 'Holds the sizes 16, 32, 48 and 256 that fit.',
    mp4: 'For animated pictures.', webm: 'For animated pictures.',
  },
  options: [
    ...sizeOptions((to) => to !== 'ico'),
    quality(has(LOSSY)),
    maxSize(has([...LOSSY, 'png'])),
    ...paperOptions([{ value: 'picture', label: 'As large as the picture' }, ...PAPERS], (to) => to === 'pdf'),
  ],
  load: () => import('./convert'),
})
