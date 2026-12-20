import { defineConverter } from '../../convert/types'

const TO = ['woff2', 'woff', 'ttf']

export default defineConverter({
  id: 'font',
  name: 'Fonts',
  description: 'Between TTF or OTF and the web formats WOFF and WOFF2.',
  from: ['ttf', 'otf', 'woff', 'woff2'],
  to: TO,
  // TTF and OTF hold different outlines. Going from one to the other would mean redrawing every letter.
  targets: (ext) => (ext === 'ttf' || ext === 'otf' ? ['woff2', 'woff'] : ext === 'woff' ? ['woff2', 'ttf'] : ['woff', 'ttf']),
  notes: { ttf: 'A font with OpenType outlines is saved as OTF.' },
  load: () => import('./convert'),
})
