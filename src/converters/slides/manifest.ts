import { defineConverter } from '../../convert/types'

export default defineConverter({
  id: 'slides',
  name: 'Presentations',
  description: 'PowerPoint to PDF, pictures or text.',
  from: ['pptx', 'pptm', 'ppsx'],
  to: ['pdf', 'png', 'jpg', 'txt'],
  notes: {
    pdf: 'Opens the print dialog. Choose “Save as PDF” there. Charts and SmartArt are not drawn.',
    png: 'One picture per slide. Charts and SmartArt are not drawn.', jpg: 'One picture per slide. Charts and SmartArt are not drawn.',
  },
  options: [
    { id: 'slideWidth', label: 'Width', kind: 'number', default: 1920, min: 320, max: 7680, unit: 'px', when: (_, to) => to === 'png' || to === 'jpg' },
  ],
  load: () => import('./convert'),
})
