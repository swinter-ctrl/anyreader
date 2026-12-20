import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'media',
  name: 'Audio and video',
  group: 'Audio & video',
  icon: 'film',
  description: 'Plays what your browser can decode, with speed control. MKV, MOV and AVI depend on the codec inside.',
  extensions: ['mp4', 'm4v', 'webm', 'mov', 'mkv', 'ogv', '3gp', 'avi', 'mp3', 'wav', 'flac', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'weba', 'mka'],
  load: () => import('./viewer'),
})
