import { defineConverter } from '../../convert/types'

const SAME: Record<string, string[]> = { yaml: ['yaml', 'yml'], json: ['json', 'jsonc', 'json5', 'geojson'], toml: ['toml'] }
const TO = ['json', 'yaml', 'toml']

export default defineConverter({
  id: 'data',
  name: 'Structured data',
  description: 'JSON, YAML and TOML. Lists in JSON also become tables.',
  from: ['json', 'jsonc', 'geojson', 'yaml', 'yml', 'toml'],
  to: TO,
  targets: (ext) => TO.filter((to) => !SAME[to].includes(ext)),
  notes: { yaml: 'Comments are not kept.', json: 'Comments are not kept.', toml: 'Comments and empty values are not kept.' },
  priority: 1,
  load: () => import('./convert'),
})
