import { defineConverter } from '../../convert/types'

const TO = ['srt', 'vtt', 'txt']

export default defineConverter({
  id: 'subtitle',
  name: 'Subtitles',
  description: 'SRT, VTT, ASS and SSA. Move every line earlier or later when they are out of step.',
  from: ['srt', 'vtt', 'ass', 'ssa'],
  to: TO,
  notes: { txt: 'The words only, without times.' },
  options: [{ id: 'shift', label: 'Move by', kind: 'number', default: 0, min: -86400, max: 86400, unit: 'seconds', hint: 'Use a minus sign to show them earlier.', when: (_, to) => to !== 'txt' }],
  load: () => import('./convert'),
})
