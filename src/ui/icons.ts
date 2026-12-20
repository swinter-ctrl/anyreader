// Add an icon: import it from lucide-static and put it in the map. See https://lucide.dev/icons
import book from 'lucide-static/icons/book-open.svg?raw'
import page from 'lucide-static/icons/file-text.svg?raw'
import image from 'lucide-static/icons/image.svg?raw'
import table from 'lucide-static/icons/table.svg?raw'
import archive from 'lucide-static/icons/archive.svg?raw'
import film from 'lucide-static/icons/film.svg?raw'
import box from 'lucide-static/icons/box.svg?raw'
import code from 'lucide-static/icons/code.svg?raw'
import hex from 'lucide-static/icons/binary.svg?raw'
import font from 'lucide-static/icons/type.svg?raw'
import mail from 'lucide-static/icons/mail.svg?raw'
import db from 'lucide-static/icons/database.svg?raw'
import slides from 'lucide-static/icons/presentation.svg?raw'
import spread from 'lucide-static/icons/columns-2.svg?raw'
import scroll from 'lucide-static/icons/scroll.svg?raw'
import theme from 'lucide-static/icons/sun-moon.svg?raw'
import fullscreen from 'lucide-static/icons/maximize.svg?raw'
import prev from 'lucide-static/icons/chevron-left.svg?raw'
import next from 'lucide-static/icons/chevron-right.svg?raw'
import rotate from 'lucide-static/icons/rotate-cw.svg?raw'
import download from 'lucide-static/icons/download.svg?raw'
import zoomIn from 'lucide-static/icons/zoom-in.svg?raw'
import zoomOut from 'lucide-static/icons/zoom-out.svg?raw'
import sidebar from 'lucide-static/icons/panel-left.svg?raw'
import close from 'lucide-static/icons/x.svg?raw'
import folder from 'lucide-static/icons/folder.svg?raw'
import open from 'lucide-static/icons/folder-open.svg?raw'
import search from 'lucide-static/icons/search.svg?raw'
import rtl from 'lucide-static/icons/arrow-right-left.svg?raw'
import fitWidth from 'lucide-static/icons/move-horizontal.svg?raw'
import fitHeight from 'lucide-static/icons/move-vertical.svg?raw'
import lock from 'lucide-static/icons/lock.svg?raw'
import flip from 'lucide-static/icons/flip-horizontal-2.svg?raw'
import wrap from 'lucide-static/icons/wrap-text.svg?raw'
import eye from 'lucide-static/icons/eye.svg?raw'
import file from 'lucide-static/icons/file.svg?raw'
import back from 'lucide-static/icons/arrow-left.svg?raw'
import warn from 'lucide-static/icons/triangle-alert.svg?raw'
import info from 'lucide-static/icons/info.svg?raw'
import single from 'lucide-static/icons/square.svg?raw'
import actual from 'lucide-static/icons/expand.svg?raw'
import bookmark from 'lucide-static/icons/book-marked.svg?raw'
import notebook from 'lucide-static/icons/notebook.svg?raw'
import up from 'lucide-static/icons/arrow-up.svg?raw'
import down from 'lucide-static/icons/arrow-down.svg?raw'
import convert from 'lucide-static/icons/refresh-cw.svg?raw'

const icons = {
  book, page, image, table, archive, film, box, code, hex, font, mail, db, slides, spread, scroll, theme,
  fullscreen, prev, next, rotate, download, zoomIn, zoomOut, sidebar, close, folder, open, search, rtl,
  fitWidth, fitHeight, lock, flip, wrap, eye, file, back, warn, info, single, actual, bookmark, notebook, up, down, convert,
}
export type IconName = keyof typeof icons

export function icon(name: IconName): SVGElement {
  const t = document.createElement('template')
  t.innerHTML = icons[name].replace(/<!--.*?-->/s, '').trim()
  const svg = t.content.firstElementChild as SVGElement
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'icon')
  return svg
}
