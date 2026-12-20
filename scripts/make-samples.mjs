// Regenerates public/samples. All content is original and covered by this project's licence.
import { mkdir, writeFile } from 'node:fs/promises'
import { crc32 } from 'node:zlib'
import { storedRar } from './stored-rar.mjs'

const out = 'public/samples'
await mkdir(out, { recursive: true })

const INK = '#14191c', YELLOW = '#ffcf33', PAPER = '#fffdf5', RED = '#e4502e', BLUE = '#2f6f9f'
const text = (x, y, s, size = 40, o = '') => `<text x="${x}" y="${y}" font-size="${size}" font-family="'Comic Neue','Comic Sans MS','Segoe Print',sans-serif" font-weight="700" ${o.includes('fill=') ? '' : `fill="${INK}" `}${o}>${s}</text>`
// Which font is used depends on the device, so cover lines get a set width that always fits the page.
const FULL = 'textLength="860" lengthAdjust="spacingAndGlyphs"'
const balloon = (x, y, w, lines) => {
  const ht = lines.length * 46 + 44
  return `<rect x="${x}" y="${y}" width="${w}" height="${ht}" rx="34" fill="#fff" stroke="${INK}" stroke-width="6"/>` +
    `<path d="M${x + 70} ${y + ht - 4} l14 52 l40 -52z" fill="#fff" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/><rect x="${x + 66}" y="${y + ht - 14}" width="66" height="12" fill="#fff"/>` +
    lines.map((l, i) => text(x + 30, y + 58 + i * 46, l, 36)).join('')
}
// The hero is a manila folder with legs.
const folder = (x, y, s = 1, mood = 'happy') => `<g transform="translate(${x} ${y}) scale(${s})" stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">
  <path d="M50 190v60M150 190v60M50 250h-22M150 250h22" fill="none"/><path d="M0 20h74l20 24h106v150H0z" fill="${YELLOW}"/>
  <circle cx="66" cy="104" r="9" fill="${INK}"/><circle cx="134" cy="104" r="9" fill="${INK}"/>
  <path d="${mood === 'happy' ? 'M70 138q30 30 60 0' : mood === 'wow' ? 'M88 146a12 14 0 1 0 24 0a12 14 0 1 0-24 0' : 'M74 150q26-18 52 0'}" fill="none"/></g>`
const panel = (x, y, w, ht, fill, inner) => `<svg x="${x}" y="${y}" width="${w}" height="${ht}" viewBox="0 0 ${w} ${ht}"><rect width="${w}" height="${ht}" fill="${fill}"/>${inner}<rect x="4" y="4" width="${w - 8}" height="${ht - 8}" fill="none" stroke="${INK}" stroke-width="8"/></svg>`
const page = (inner, w = 1000, ht = 1500) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${ht}" viewBox="0 0 ${w} ${ht}"><rect width="${w}" height="${ht}" fill="${PAPER}"/>${inner}</svg>`
const dots = (id, c) => `<defs><pattern id="${id}" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="6" fill="${c}"/></pattern></defs>`

const pages = [
  page(`${dots('d', '#f2b705')}<rect width="1000" height="1500" fill="${YELLOW}"/><rect y="640" width="1000" height="860" fill="url(#d)"/>${text(70, 230, 'THE FILE', 170, FULL)}${text(70, 390, 'THAT WOULD', 120, FULL)}${text(70, 550, 'NOT OPEN', 154, FULL)}${folder(290, 760, 2.1, 'wow')}${text(70, 1430, 'A very short comic', 44)}`),
  page(panel(40, 40, 920, 680, '#cfe3ee', balloon(60, 60, 560, ['I am a .cbr file.', 'Nobody opens me.']) + folder(600, 330, 1.4, 'sad')) +
    panel(40, 760, 440, 700, '#f6d9cf', text(40, 110, 'Photo app?', 46) + text(40, 440, 'NO.', 190, `fill="${RED}"`)) + panel(520, 760, 440, 700, '#d9e8d2', text(40, 110, 'PDF app?', 46) + text(40, 440, 'NO.', 190))),
  page(panel(40, 40, 920, 900, '#fff', `<g stroke="${INK}" stroke-width="6">${Array.from({ length: 24 }, (_, i) => `<path d="M460 450L${460 + 900 * Math.cos(i * Math.PI / 12)} ${450 + 900 * Math.sin(i * Math.PI / 12)}"/>`).join('')}</g><circle cx="460" cy="450" r="300" fill="${YELLOW}" stroke="${INK}" stroke-width="8"/>${text(460, 440, 'DROP!', 150, 'text-anchor="middle"')}${text(460, 520, 'onto the page', 50, 'text-anchor="middle"')}`) +
    panel(40, 980, 920, 480, '#cfe3ee', folder(80, 130, 1.2, 'wow') + balloon(380, 70, 480, ['Wait. Nothing', 'was uploaded?']))),
  page(`${dots('e', '#3f83b5')}<rect width="2000" height="1500" fill="${BLUE}"/><rect width="2000" height="1500" fill="url(#e)" opacity=".5"/><rect x="120" y="150" width="1760" height="260" fill="#fff" stroke="${INK}" stroke-width="8"/>${text(1000, 270, 'Everything happens inside this tab.', 78, 'text-anchor="middle"')}${text(1000, 360, 'This wide page is never paired in two-page mode.', 46, 'text-anchor="middle"')}${folder(260, 720, 2, 'happy')}${folder(900, 660, 2.3, 'happy')}${folder(1500, 720, 2, 'happy')}`, 2000, 1500),
  page(panel(40, 40, 920, 1000, '#f7efd8', text(60, 130, 'Try these keys', 80) + [['← →', 'turn the page'], ['1  2  3', 'one page, two pages, strip'], ['M', 'right to left, for manga'], ['T', 'thumbnails'], ['F', 'full screen'], ['+  −  0', 'zoom']].map(([k, v], i) => `<rect x="60" y="${200 + i * 125}" width="220" height="90" rx="12" fill="#fff" stroke="${INK}" stroke-width="6"/>${text(170, 260 + i * 125, k, 42, 'text-anchor="middle"')}${text(310, 260 + i * 125, v, 40)}`).join('')) +
    panel(40, 1080, 920, 380, '#d9e8d2', folder(640, 70, 1.1) + balloon(60, 60, 500, ['Now open one', 'of your own!']))),
]
const info = `<?xml version="1.0" encoding="utf-8"?>
<ComicInfo><Title>The File That Would Not Open</Title><Series>AnyReader Comics</Series><Number>1</Number><Summary>A lonely .cbr finds a reader.</Summary><Writer>AnyReader contributors</Writer><Year>2026</Year></ComicInfo>`
await writeFile(`${out}/how-it-works.cbr`, storedRar([
  ...pages.map((p, i) => [`page-${i + 1}.svg`, Buffer.from(p)]), ['ComicInfo.xml', Buffer.from(info)],
], crc32))

await writeFile(`${out}/planets.csv`, `Planet,Type,Diameter (km),Day (hours),Year (days),Moons,Mean temperature (°C)
Mercury,Rocky,4879,4222.6,88.0,0,167
Venus,Rocky,12104,2802.0,224.7,0,464
Earth,Rocky,12756,24.0,365.2,1,15
Mars,Rocky,6792,24.7,687.0,2,-65
Jupiter,Gas giant,142984,9.9,4331,95,-110
Saturn,Gas giant,120536,10.7,10747,146,-140
Uranus,Ice giant,51118,17.2,30589,28,-195
Neptune,Ice giant,49528,16.1,59800,16,-200
`)

await writeFile(`${out}/notes.md`, `# Notes on opening files

A file name is a hint. The first few bytes say what a file **really** is, and AnyReader trusts those.

| First bytes | Format |
| --- | --- |
| \`50 4B 03 04\` | ZIP, and everything built on it: EPUB, DOCX, CBZ |
| \`52 61 72 21\` | RAR, and so CBR |
| \`25 50 44 46\` | PDF |

That is why a comic named \`.cbr\` that is secretly a ZIP still opens.

\`\`\`ts
import { sniff } from './core/detect'

const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
console.log(sniff(head)) // "rar"
\`\`\`

- [x] Read in the browser
- [x] Nothing uploaded
- [ ] Your favourite format, if it is missing
`)

// A spur gear as binary STL
const teeth = 18, tris = [], z = 8, hole = 9
const ring = []
for (let i = 0; i < teeth * 4; i++) {
  const a = (i / (teeth * 4)) * Math.PI * 2, r = i % 4 === 1 || i % 4 === 2 ? 34 : 28
  ring.push([Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * hole, Math.sin(a) * hole])
}
ring.forEach(([ax, ay, aix, aiy], i) => {
  const [bx, by, bix, biy] = ring[(i + 1) % ring.length]
  const quad = (a, b, c, d) => tris.push([a, b, c], [a, c, d])
  quad([ax, ay, z], [bx, by, z], [bix, biy, z], [aix, aiy, z])
  quad([aix, aiy, 0], [bix, biy, 0], [bx, by, 0], [ax, ay, 0])
  quad([ax, ay, 0], [bx, by, 0], [bx, by, z], [ax, ay, z])
  quad([aix, aiy, z], [bix, biy, z], [bix, biy, 0], [aix, aiy, 0])
})
const stl = Buffer.alloc(84 + tris.length * 50)
stl.write('AnyReader sample gear')
stl.writeUInt32LE(tris.length, 80)
tris.forEach((t, i) => t.flat().forEach((v, k) => stl.writeFloatLE(v, 84 + i * 50 + 12 + k * 4)))
await writeFile(`${out}/gear.stl`, stl)
