import { maxSize, quality } from '../../convert/options'
import { PAPERS } from '../../convert/paper'
import { defineConverter } from '../../convert/types'

const PICTURE = ['jpg', 'png', 'webp', 'cbz']
const pdf = (to: string) => to === 'pdf'

export default defineConverter({
  id: 'pdf',
  name: 'PDF',
  description: 'Make smaller, join, split, pick and reorder pages, rotate, change the paper size, add or remove a password, or save as pictures, text or Word.',
  from: ['pdf'],
  to: ['pdf', ...PICTURE, 'docx', 'txt', 'md', 'html'],
  join: { pdf: 'Join all files into one PDF' },
  notes: {
    docx: 'Text only. Pictures, columns and tables are not kept.', html: 'Text only.', md: 'Text only.',
    cbz: 'One picture per page, for comic readers.',
  },
  options: [
    { id: 'pages', label: 'Pages', kind: 'text', default: '', placeholder: 'All, or 1-3, 5, 8-', hint: 'The order you write is the order you get.' },
    { id: 'squeeze', label: 'Pictures inside', kind: 'select', default: 'keep', when: (_, to) => pdf(to), choices: [
      { value: 'keep', label: 'Keep as they are' }, { value: 'light', label: 'A little smaller' }, { value: 'medium', label: 'Smaller, good for screens' }, { value: 'strong', label: 'Smallest' },
    ] },
    maxSize(pdf),
    { id: 'paper', label: 'Page size', kind: 'select', default: 'keep', when: (_, to) => pdf(to), choices: [{ value: 'keep', label: 'Keep the size' }, ...PAPERS] },
    { id: 'turn', label: 'Rotate', kind: 'select', default: '0', when: (_, to) => pdf(to) || PICTURE.includes(to), choices: [
      { value: '0', label: 'No' }, { value: '90', label: 'Right' }, { value: '180', label: 'Upside down' }, { value: '270', label: 'Left' },
    ] },
    { id: 'split', label: 'One file for each page', kind: 'check', default: false, when: (v, to) => pdf(to) && !v.join },
    { id: 'password', label: 'New password', kind: 'password', default: '', placeholder: 'None', when: (_, to) => pdf(to), hint: 'A locked PDF comes out unlocked unless you set one.' },
    { id: 'dpi', label: 'Sharpness', kind: 'select', default: '150', when: (_, to) => PICTURE.includes(to), choices: [
      { value: '72', label: '72 dpi, small' }, { value: '150', label: '150 dpi, good for screens' }, { value: '300', label: '300 dpi, good for print' },
    ] },
    quality((to) => ['jpg', 'webp', 'cbz'].includes(to), 85),
  ],
  load: () => import('./convert'),
})
