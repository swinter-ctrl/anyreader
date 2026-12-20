import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'hex',
  name: 'Hex',
  group: 'Other',
  icon: 'hex',
  description: 'The raw bytes of any file, however large.',
  extensions: ['bin', 'dat', 'exe', 'dll', 'so', 'dylib', 'wasm', 'class', 'o', 'img', 'dmg'],
  fallback: true,
  load: () => import('./viewer'),
})
