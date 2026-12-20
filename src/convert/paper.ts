import type { Choice, Option } from './types'

export const PAPERS: Choice[] = [
  { value: 'a4', label: 'A4' }, { value: 'letter', label: 'Letter' }, { value: 'a3', label: 'A3' }, { value: 'a5', label: 'A5' }, { value: 'legal', label: 'Legal' },
]
/** Points, portrait. */
export const PAPER_SIZE: Record<string, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792], a3: [841.89, 1190.55], a5: [419.53, 595.28], legal: [612, 1008] }

export const paperOptions = (choices: Choice[], when: (to: string) => boolean): Option[] => [
  { id: 'paper', label: 'Page size', kind: 'select', default: choices[0].value, choices, when: (_, to) => when(to) },
  { id: 'margin', label: 'Leave a margin', kind: 'check', default: true, when: (v, to) => when(to) && String(v.paper) in PAPER_SIZE },
]
