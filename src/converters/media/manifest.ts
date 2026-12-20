import { maxSize } from '../../convert/options'
import { defineConverter } from '../../convert/types'

const VIDEO = ['mp4', 'm4v', 'webm', 'mov', 'mkv', 'ogv', '3gp']
const AUDIO = ['mp3', 'wav', 'flac', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'weba', 'mka']
const TO_VIDEO = ['mp4', 'webm', 'mkv', 'mov']
const TO_AUDIO = ['mp3', 'm4a', 'wav', 'flac', 'ogg']
const video = (to: string) => TO_VIDEO.includes(to)
const shrinks = (to: string) => video(to) || ['mp3', 'm4a', 'ogg'].includes(to)

export default defineConverter({
  id: 'media',
  name: 'Video and sound',
  description: 'Change the format, lower the resolution, cut a part, reach a size in MB, take the sound out of a video, or make a GIF.',
  from: [...VIDEO, ...AUDIO],
  to: [...TO_VIDEO, 'gif', ...TO_AUDIO],
  targets: (ext) => (VIDEO.includes(ext) ? [...TO_VIDEO, 'gif', ...TO_AUDIO] : TO_AUDIO),
  notes: { gif: 'GIF files grow fast. Keep the part short and the size small.', m4a: 'Uses the AAC encoder of your browser. Firefox does not have one.' },
  options: [
    { id: 'height', label: 'Resolution', kind: 'select', default: '', when: (_, to) => video(to), choices: [
      { value: '', label: 'Keep the size' }, { value: '2160', label: '4K (2160p)' }, { value: '1440', label: '1440p' }, { value: '1080', label: 'Full HD (1080p)' },
      { value: '720', label: 'HD (720p)' }, { value: '480', label: '480p' }, { value: '360', label: '360p' }, { value: '240', label: '240p' },
    ] },
    { id: 'gifWidth', label: 'Largest width', kind: 'number', default: 480, min: 16, max: 1920, unit: 'px', when: (_, to) => to === 'gif' },
    { id: 'fps', label: 'Pictures per second', kind: 'number', default: 12, min: 1, max: 50, when: (_, to) => to === 'gif' },
    { id: 'level', label: 'Quality', kind: 'select', default: 'keep', when: (_, to) => shrinks(to), choices: [
      { value: 'keep', label: 'Keep when possible (fastest)' }, { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low, smallest file' },
    ] },
    maxSize(shrinks, 'MB'),
    { id: 'start', label: 'Start at', kind: 'text', default: '', placeholder: '0:00' },
    { id: 'end', label: 'Stop at', kind: 'text', default: '', placeholder: 'End' },
    { id: 'mute', label: 'Remove the sound', kind: 'check', default: false, when: (_, to) => video(to) },
  ],
  load: () => import('./convert'),
})
