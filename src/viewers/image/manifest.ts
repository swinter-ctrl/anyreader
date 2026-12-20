import { IMAGE_EXTENSIONS } from '../../core/images/formats'
import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'image',
  name: 'Image',
  group: 'Images',
  icon: 'image',
  description: 'Zoom, pan, rotate and flip. Includes iPhone HEIC, JPEG XL, Photoshop, multi-page TIFF, and the preview inside camera RAW files.',
  extensions: IMAGE_EXTENSIONS,
  load: () => import('./viewer'),
})
