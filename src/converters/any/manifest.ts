import { defineConverter } from '../../convert/types'

export default defineConverter({
  id: 'any',
  name: 'Other files',
  description: 'Pack files of any kind as ZIP, 7z or TAR.GZ. ZIP and 7z can have a password.',
  from: [],
  to: ['zip', '7z', 'tar.gz'],
  join: { zip: 'Put all files into one ZIP', '7z': 'Put all files into one 7Z', 'tar.gz': 'Put all files into one TAR.GZ' },
  joined: ['zip', '7z', 'tar.gz'],
  options: [{ id: 'password', label: 'Password', kind: 'password', default: '', placeholder: 'None', when: (_, to) => to === 'zip' || to === '7z' }],
  fallback: true,
  load: () => import('./convert'),
})
