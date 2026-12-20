import { defineConverter } from '../../convert/types'

const TO = ['xlsx', 'csv', 'tsv', 'json', 'ods', 'html', 'md']
const DATA = ['parquet', 'sqlite', 'sqlite3', 'db', 'db3', 's3db']

export default defineConverter({
  id: 'sheet',
  name: 'Tables',
  description: 'Excel, CSV, OpenDocument, JSON, SQLite and Parquet tables.',
  from: ['csv', 'tsv', 'psv', 'xlsx', 'xlsm', 'xlsb', 'xls', 'xlt', 'ods', 'numbers', ...DATA, 'json', 'ndjson', 'jsonl'],
  to: TO,
  targets: (ext) => TO.filter((to) => to !== ext),
  notes: {
    xlsx: 'Values and sheets are kept. Colours, charts and formulas are not.', ods: 'Values and sheets are kept. Colours, charts and formulas are not.',
    csv: 'A workbook with several sheets gives one file per sheet.', tsv: 'A workbook with several sheets gives one file per sheet.',
  },
  options: [
    { id: 'header', label: 'The first row holds the column names', kind: 'check', default: true, when: (_, to) => to === 'json' || to === 'md' },
    { id: 'separator', label: 'Separator', kind: 'select', default: ',', when: (_, to) => to === 'csv', choices: [{ value: ',', label: 'Comma' }, { value: ';', label: 'Semicolon' }] },
    { id: 'bom', label: 'Mark as UTF-8, so Excel shows every language', kind: 'check', default: false, when: (_, to) => to === 'csv' },
  ],
  load: () => import('./convert'),
})
