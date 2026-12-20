import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'parquet',
  name: 'Parquet',
  group: 'Sheets & data',
  icon: 'db',
  description: 'Rows and column types, with all common compression methods.',
  extensions: ['parquet'],
  load: () => import('./viewer'),
})
