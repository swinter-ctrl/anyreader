import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'sqlite',
  name: 'SQLite database',
  group: 'Sheets & data',
  icon: 'db',
  description: 'Browse tables and run your own SQL on a copy in memory.',
  extensions: ['sqlite', 'sqlite3', 'db', 'db3', 's3db'],
  load: () => import('./viewer'),
})
