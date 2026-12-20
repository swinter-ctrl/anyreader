import { mimeOf } from '../../core/names'
import { ReaderError, type Mount } from '../../core/types'
import { h } from '../../ui/dom'
import './media.css'

const AUDIO = ['mp3', 'wav', 'flac', 'm4a', 'm4b', 'aac', 'ogg', 'oga', 'opus', 'weba', 'mka']

export const mount: Mount = async (ctx) => {
  const audio = AUDIO.includes(ctx.ext)
  const el = h<HTMLVideoElement>(audio ? 'audio' : 'video', { controls: true, preload: 'metadata', playsinline: true })
  el.src = ctx.url(new Blob([ctx.file], { type: mimeOf(ctx.ext) }))
  ctx.root.append(h('div.media', null, audio && h('h2', null, ctx.file.name), el))
  ctx.onClose(() => { el.pause(); el.removeAttribute('src'); el.load() })

  await new Promise<void>((ok, no) => {
    el.onloadedmetadata = () => ok()
    el.onerror = () => no(new ReaderError(`Your browser cannot play this ${ctx.ext.toUpperCase()} file.`, 'It uses a codec the browser does not include. VLC will play it.'))
  })
  const { videoWidth: w, videoHeight: ht } = el
  if (!audio && !w) ctx.toolbar.text('Sound only: the picture uses a codec your browser does not include')
  else if (w) ctx.toolbar.text(`${w} × ${ht}`)
  ctx.toolbar.select('Speed', ['0.5', '0.75', '1', '1.25', '1.5', '2', '3'].map((s) => [s, `${s}×`] as const), '1', (v) => { el.playbackRate = Number(v) })

  ctx.onKey((e) => {
    if (e.target === el || (e.target as HTMLElement).closest('button')) return
    switch (e.key) {
      case ' ': case 'k': if (el.paused) void el.play(); else el.pause(); return true
      case 'ArrowLeft': el.currentTime -= 5; return true
      case 'ArrowRight': el.currentTime += 5; return true
      case 'm': el.muted = !el.muted; return true
      case 'f': if (!audio) void el.requestFullscreen(); return true
    }
  })
}
