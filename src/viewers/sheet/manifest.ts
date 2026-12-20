import { defineViewer } from '../../core/types'

export default defineViewer({
  id: 'sheet',
  name: 'Spreadsheet',
  group: 'Sheets & data',
  icon: 'table',
  description: 'Every sheet with formatted values. Click a heading to sort.',
  extensions: ['xlsx', 'xlsm', 'xlsb', 'xls', 'xlt', 'ods', 'numbers'],
  load: () => import('./viewer'),
})
