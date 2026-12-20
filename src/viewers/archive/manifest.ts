import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'archive',
  name: 'Archive',
  group: 'Archives',
  icon: 'archive',
  description: 'Browse without unpacking, open files in place, and save the ones you need. Locked ZIP and RAR files work with their password.',
  extensions: [
    'zip', 'zipx', 'rar', '7z', 'tar', 'gz', 'tgz', 'tar.gz', 'bz2', 'tbz2', 'tar.bz2', 'xz', 'txz', 'tar.xz', 'zst', 'tzst', 'tar.zst',
    'iso', 'cab', 'lzh', 'lha', 'cpio', 'ar', 'deb', 'rpm', 'xar', 'jar', 'war', 'apk', 'aab', 'ipa', 'xpi', 'whl', 'nupkg', 'vsix', 'kmz',
    // Also containers. Their own viewer comes first; this one shows up under "Open with".
    'cbz', 'cbr', 'cb7', 'cbt', 'epub', 'docx', 'xlsx', 'pptx', 'odt', 'odp', 'ods', '3mf',
  ],
  priority: -1,
  load: () => import('./viewer'),
})
