import { BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output, QUALITY_HIGH, WebMOutputFormat } from 'mediabunny'
import { ReaderError } from '../core/types'
import { makeEven } from './options'

/** Silent video from pictures. Delay is in milliseconds. */
export async function framesToVideo(frames: AsyncIterable<{ canvas: HTMLCanvasElement; delay: number }>, to: 'mp4' | 'webm', signal: AbortSignal): Promise<Blob> {
  const target = new BufferTarget()
  const output = new Output({ format: to === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target })
  let source: CanvasSource | undefined
  let board: HTMLCanvasElement | undefined
  let at = 0
  try {
    for await (const { canvas, delay } of frames) {
      signal.throwIfAborted()
      if (!source || !board) {
        board = document.createElement('canvas')
        board.width = makeEven(canvas.width)
        board.height = makeEven(canvas.height)
        const codec = await getFirstEncodableVideoCodec(output.format.getSupportedVideoCodecs(), { width: board.width, height: board.height })
        if (!codec) throw noEncoder(to)
        source = new CanvasSource(board, { codec, bitrate: QUALITY_HIGH })
        output.addVideoTrack(source)
        await output.start()
      }
      board.getContext('2d')!.drawImage(canvas, 0, 0, board.width, board.height)
      await source.add(at / 1000, delay / 1000)
      at += delay
    }
    await output.finalize()
  } catch (e) {
    if (output.state === 'started') await output.cancel()
    throw e
  }
  return new Blob([target.buffer!], { type: `video/${to}` })
}

export const noEncoder = (to: string) =>
  new ReaderError(`This browser cannot make ${to.toUpperCase()} files.`, 'It has no encoder for that format. Chrome or Edge on a computer can make the most formats.')
