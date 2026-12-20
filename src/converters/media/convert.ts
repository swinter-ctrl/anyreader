import {
  ALL_FORMATS, BlobSource, BufferTarget, canEncodeAudio, canEncodeVideo, CanvasSink, Conversion, FlacOutputFormat, Input, MkvOutputFormat, MovOutputFormat, Mp3OutputFormat, Mp4OutputFormat,
  OggOutputFormat, Output, QUALITY_HIGH, QUALITY_LOW, QUALITY_MEDIUM, WavOutputFormat, WebMOutputFormat, type ConversionAudioOptions, type ConversionVideoOptions, type OutputFormat,
} from 'mediabunny'
import { result } from '../../convert/files'
import { noEncoder } from '../../convert/media'
import { makeEven, num } from '../../convert/options'
import { encodeGif } from '../../convert/pictures'
import { parseTime } from '../../convert/time'
import { formatBytes } from '../../core/names'
import { ReaderError } from '../../core/types'
import type { Job, Run } from '../../convert/types'

const FORMATS: Record<string, () => OutputFormat> = {
  mp4: () => new Mp4OutputFormat({ fastStart: 'in-memory' }), m4a: () => new Mp4OutputFormat({ fastStart: 'in-memory' }), mov: () => new MovOutputFormat({ fastStart: 'in-memory' }),
  webm: () => new WebMOutputFormat(), mkv: () => new MkvOutputFormat(), mp3: () => new Mp3OutputFormat(), wav: () => new WavOutputFormat(), flac: () => new FlacOutputFormat(), ogg: () => new OggOutputFormat(),
}
const LEVELS = { high: QUALITY_HIGH, medium: QUALITY_MEDIUM, low: QUALITY_LOW }
const VIDEO = ['mp4', 'mov', 'webm', 'mkv']

export const run: Run = async (job) => {
  const out: File[] = []
  for (const file of job.files) out.push(result(await one(job, file), file.name, job.to))
  return out
}

async function one(job: Job, file: File): Promise<Blob> {
  const { to, values: v } = job
  using input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  if (!(await input.canRead())) throw new ReaderError('This file could not be read.', 'Its container is not supported here, or the file is damaged. AVI and WMV files do not work.')
  const video = await input.getPrimaryVideoTrack()
  const audio = await input.getPrimaryAudioTrack()
  const length = await input.computeDuration()
  const start = time(v.start, 0), end = Math.min(time(v.end, length), length)
  if (start >= end) throw new ReaderError('The chosen part is empty.', `“Stop at” must come after “Start at”. This file is ${clock(length)} long.`)
  const trim = start > 0 || end < length ? { start, end } : undefined

  if (to === 'gif') {
    if (!video) throw new ReaderError('This file has no picture.', 'It only holds sound.')
    if (!(await video.canDecode())) throw cannotDecode()
    const w = await video.getDisplayWidth(), h = await video.getDisplayHeight()
    const width = Math.min(w, num(v, 'gifWidth') || 480), fps = Math.min(50, Math.max(1, num(v, 'fps') || 12))
    const sink = new CanvasSink(video, { width, height: Math.max(1, Math.round((h * width) / w)), fit: 'fill', poolSize: 1 })
    const count = Math.max(1, Math.floor((end - start) * fps))
    const times = Array.from({ length: count }, (_, i) => start + i / fps)
    return await encodeGif((async function* () {
      let i = 0
      for await (const f of sink.canvasesAtTimestamps(times)) {
        if (f) yield { canvas: f.canvas, delay: 1000 / fps }
        job.progress(++i / count)
      }
    })(), job.signal)
  }

  const picture = VIDEO.includes(to)
  if (picture && !video) throw new ReaderError('This file has no picture.', 'It only holds sound. Choose a sound format such as MP3.')
  if (!picture && !audio) throw new ReaderError('This video has no sound.', 'There is nothing to save as a sound file.')
  if (to === 'mp3' && !(await canEncodeAudio('mp3'))) (await import('@mediabunny/mp3-encoder')).registerMp3Encoder()
  if (to === 'flac' && !(await canEncodeAudio('flac'))) (await import('@mediabunny/flac-encoder')).registerFlacEncoder()

  // "Keep" copies the streams only when common players can read them in the new container
  const heard = audio && (await audio.getCodec()), seen = video && (await video.getCodec())
  const apple = to === 'mp4' || to === 'mov' || to === 'm4a'
  const aac = apple && heard !== 'aac' && !(to !== 'm4a' && heard === 'mp3') && (await canEncodeAudio('aac'))
  const h264 = apple && picture && seen !== 'avc' && seen !== 'hevc' && (await canEncodeVideo('avc'))

  const limit = num(v, 'limit') * 1024 * 1024
  const level = v.level === 'keep' ? undefined : LEVELS[v.level as keyof typeof LEVELS]
  let last: Blob | undefined
  for (let tries = 0, squeeze = 0.94; tries < 3; tries++) {
    const bits = limit ? (limit * 8 * squeeze) / (end - start) : 0
    const sound = !bits ? undefined : picture ? (v.mute || !audio ? 0 : bits > 900_000 ? 128_000 : bits > 300_000 ? 64_000 : 32_000) : Math.min(320_000, Math.max(16_000, bits))
    const ao: ConversionAudioOptions = picture && v.mute ? { discard: true } : {
      ...(sound ? { bitrate: Math.round(sound), forceTranscode: true } : level ? { bitrate: level, forceTranscode: true } : {}),
      ...(sound && sound < 48_000 ? { numberOfChannels: 1 } : {}),
      ...(to === 'mp3' ? { codec: 'mp3' } : to === 'flac' ? { codec: 'flac' } : to === 'wav' ? { codec: 'pcm-s16' } : aac ? { codec: 'aac' } : {}),
    }
    const vo: ConversionVideoOptions = { discard: !picture, ...(h264 ? { codec: 'avc' } : {}) }
    if (picture && video) {
      const w = await video.getDisplayWidth(), h = await video.getDisplayHeight(), short = Math.min(w, h)
      let want = Math.min(short, num(v, 'height') || short)
      if (bits) {
        const rate = Math.max(40_000, bits - (sound ?? 0))
        // Few bits look better spread over fewer pixels
        const pixels = rate / 30 / 0.05
        want = Math.min(want, Math.max(144, short * Math.sqrt(pixels / (w * h))))
        Object.assign(vo, { bitrate: Math.round(rate), forceTranscode: true })
      } else if (level) Object.assign(vo, { bitrate: level, forceTranscode: true })
      if (want < short) Object.assign(vo, { width: makeEven((w * want) / short), height: makeEven((h * want) / short), fit: 'fill' })
    }
    const target = new BufferTarget()
    const conversion = await Conversion.init({ input, output: new Output({ format: FORMATS[to](), target }), trim, video: vo, audio: ao, tracks: 'primary', showWarnings: false })
    const lost = conversion.discardedTracks.filter((d) => d.reason !== 'discarded_by_user')
    if (!conversion.isValid || (picture && lost.some((d) => d.track === video)) || (!picture && lost.some((d) => d.track === audio))) {
      throw lost.some((d) => /source/.test(d.reason)) ? cannotDecode() : noEncoder(to)
    }
    if (picture && !tries && lost.some((d) => d.track === audio)) job.warn(`${file.name}: the sound was left out, because this browser cannot convert it to ${to.toUpperCase()}.`)
    conversion.onProgress = (p) => job.progress(p)
    const stop = () => void conversion.cancel()
    job.signal.addEventListener('abort', stop)
    try { await conversion.execute() } catch (e) { job.signal.throwIfAborted(); throw e } finally { job.signal.removeEventListener('abort', stop) }
    job.signal.throwIfAborted()
    const blob = new Blob([target.buffer!])
    if (!last || blob.size < last.size) last = blob
    if (!limit || blob.size <= limit) return blob
    squeeze *= (limit / blob.size) * 0.95
  }
  job.warn(`${file.name} could not be made smaller than ${formatBytes(limit)}. The smallest try was ${formatBytes(last!.size)}. A shorter part or a lower resolution will help.`)
  return last!
}

const cannotDecode = () => new ReaderError('Your browser cannot decode this file.', 'It uses a codec the browser does not include. Another browser may have it.')
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function time(text: unknown, fallback: number): number {
  if (!String(text ?? '').trim()) return fallback
  const t = parseTime(String(text))
  if (t === null) throw new ReaderError(`“${text}” is not a time.`, 'Write seconds, such as 90, or minutes and seconds, such as 1:30.')
  return t
}
