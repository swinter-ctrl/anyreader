import { escapeHtml } from './escape'

interface State { b: boolean; i: boolean; u: boolean; skip: boolean; uc: number }

// Groups that hold settings or binary data rather than text
const HIDDEN = new Set(['fonttbl', 'colortbl', 'stylesheet', 'info', 'pict', 'object', 'header', 'footer', 'headerl', 'headerr', 'footerl', 'footerr', 'listtable', 'listoverridetable', 'rsidtbl', 'themedata', 'datastore', 'generator', 'fldinst', 'latentstyles'])
const SYMBOLS: Record<string, string> = { tab: '\u2003', emdash: '—', endash: '–', bullet: '•', lquote: '‘', rquote: '’', ldblquote: '“', rdblquote: '”', cell: '\u2003', line: '\n' }

/** Text, paragraphs, bold, italic and underline. Input is the file decoded as Latin-1, which is how RTF is stored. */
export function rtfToHtml(src: string): string {
  const codepage = Number(/\\ansicpg(\d+)/.exec(src)?.[1]) || 1252
  let decoder: TextDecoder
  try { decoder = new TextDecoder(`windows-${codepage}`) } catch { decoder = new TextDecoder('windows-1252') }

  let st: State = { b: false, i: false, u: false, skip: false, uc: 1 }
  const stack: State[] = []
  const paras: string[] = []
  let para = '', pending = 0
  const token = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|([^\\{}\r\n]+)|[\r\n]+/gi

  const write = (text: string) => {
    if (st.skip || !text) return
    let x = escapeHtml(text).replaceAll('\n', '<br>')
    if (st.b) x = `<strong>${x}</strong>`
    if (st.i) x = `<em>${x}</em>`
    if (st.u) x = `<u>${x}</u>`
    para += x
  }
  const endPara = () => { paras.push(para); para = '' }

  for (let m = token.exec(src); m; m = token.exec(src)) {
    const [, word, num, hex, symbol, brace, text] = m
    if (brace === '{') stack.push({ ...st })
    else if (brace === '}') st = stack.pop() ?? st
    else if (text !== undefined) {
      // Skip the plain-text stand-in that follows a \u character
      const drop = Math.min(pending, text.length)
      pending -= drop
      write(text.slice(drop))
    } else if (hex) {
      if (pending) pending--
      else write(decoder.decode(Uint8Array.of(parseInt(hex, 16))))
    } else if (symbol) {
      if (symbol === '*') st.skip = true
      else if (symbol === '~') write('\u00a0')
      else if ('\\{}'.includes(symbol)) write(symbol)
    } else if (word) {
      const on = num !== '0'
      if (HIDDEN.has(word)) st.skip = true
      else if (word === 'b') st.b = on
      else if (word === 'i') st.i = on
      else if (word === 'ul') st.u = on
      else if (word === 'ulnone') st.u = false
      else if (word === 'plain') st.b = st.i = st.u = false
      else if (word === 'uc') st.uc = Number(num)
      else if (word === 'u') { write(String.fromCharCode(Number(num) & 0xffff)); pending = st.uc }
      else if (word === 'par' || word === 'row') { if (!st.skip) endPara() }
      else if (word === 'bin') token.lastIndex += Number(num) || 0
      else if (SYMBOLS[word]) write(SYMBOLS[word])
    }
  }
  if (para) endPara()
  return paras.map((p) => `<p>${p || '<br>'}</p>`).join('')
}
