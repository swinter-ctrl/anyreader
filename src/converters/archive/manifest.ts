import { defineConverter } from '../../convert/types'

export default defineConverter({
  id: 'archive',
  name: 'Archives',
  description: 'RAR, 7z, TAR, ISO and others to ZIP, 7z or TAR. RAR can be read but not made, because its licence forbids it.',
  from: ['zip', 'zipx', 'rar', '7z', 'tar', 'tgz', 'tar.gz', 'tbz2', 'tar.bz2', 'txz', 'tar.xz', 'tzst', 'tar.zst', 'iso', 'cab', 'lzh', 'lha', 'cpio', 'ar', 'xar'],
  to: ['zip', '7z', 'tar', 'tar.gz'],
  options: [{ id: 'password', label: 'Password', kind: 'password', default: '', placeholder: 'None', when: (_, to) => to === 'zip' || to === '7z' }],
  load: () => import('./convert'),
})
