import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'csv',
  name: 'CSV',
  group: 'Sheets & data',
  icon: 'table',
  description: 'Finds the separator by itself and stays smooth with hundreds of thousands of rows.',
  extensions: ['csv', 'tsv', 'psv'],
  load: () => import('./viewer'),
})
