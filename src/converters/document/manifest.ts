import { defineConverter } from '../../convert/types'

const WORD = ['docx', 'docm', 'dotx'], TEXT = ['txt', 'log'], MARKDOWN = ['md', 'markdown', 'mdown', 'mkd'], WEB = ['html', 'htm', 'xhtml']
const BOOK = ['epub', 'mobi', 'azw', 'azw3', 'prc', 'fb2', 'fbz']
const TO = ['pdf', 'docx', 'html', 'md', 'txt', 'epub']
const SAME: Record<string, string[]> = { docx: WORD, html: WEB, md: MARKDOWN, txt: TEXT, epub: ['epub'] }

export default defineConverter({
  id: 'document',
  name: 'Documents',
  description: 'Word, e-books, web pages, Markdown, email and text, from any of them to any other.',
  from: [...WORD, 'odt', 'rtf', ...MARKDOWN, ...WEB, ...TEXT, ...BOOK, 'eml'],
  to: TO,
  targets: (ext) => TO.filter((to) => !SAME[to]?.includes(ext)),
  notes: {
    pdf: 'Opens the print dialog. Choose “Save as PDF” there. The text stays sharp and searchable.',
    docx: 'Keeps text, headings, lists, tables, links and pictures. The page layout may differ.',
    md: 'Pictures are stored inside the file, which can make it long.',
  },
  load: () => import('./convert'),
})
