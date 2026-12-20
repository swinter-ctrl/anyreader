import { mimeOf } from '../names'
import { ReaderError } from '../types'
import { decodePnm, decodeQoi, decodeTga, largestJpeg, type Pixels } from './decoders'
import { DECODED, NATIVE, RAW } from './formats'
export { IMAGE_EXTENSIONS } from './formats'

export interface DecodedImage {
  pages: (() => Promise<Blob>)[]
  /** Something the user should know, such as "Camera preview". */
  note?: string
}

/** Turns any supported image into blobs that an <img> can show. */
export async function decodeImage(file: Blob, ext: string): Promise<DecodedImage> {
  if (NATIVE.includes(ext)) return one(new Blob([file], { type: mimeOf(ext) }))
  if (!DECODED.includes(ext) && !RAW.includes(ext)) throw new Error(`no decoder for .${ext}`)
  if (ext === 'svgz') {
    const svg = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).blob()
    return one(new Blob([svg], { type: mimeOf('svg') }))
  }
  if (ext === 'heic' || ext === 'heif') {
    const { heicTo } = await import('heic-to/csp')
    return one(await heicTo({ blob: file, type: 'image/png' }))
  }

  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  switch (ext) {
    case 'jxl': {
      const { default: decode } = await import('@jsquash/jxl/decode')
      return one(await encode(await decode(buffer)))
    }
    case 'tif':
    case 'tiff': {
      const { default: UTIF } = await import('utif2')
      const ifds = UTIF.decode(buffer).filter((d) => d.t256 && d.t257)
      if (!ifds.length) throw new Error('no images found in this TIFF')
      return {
        pages: ifds.map((ifd) => () => {
          UTIF.decodeImage(buffer, ifd)
          return encode({ width: ifd.width, height: ifd.height, data: new Uint8ClampedArray(UTIF.toRGBA8(ifd)) })
        }),
      }
    }
    case 'psd':
    case 'psb': {
      const { readPsd } = await import('ag-psd')
      const psd = readPsd(buffer, { skipLayerImageData: true, skipThumbnail: true })
      if (!psd.canvas) throw new ReaderError('This PSD has no merged image.', 'Save it in Photoshop with “Maximize Compatibility” turned on.')
      return one(await toBlob(psd.canvas))
    }
    case 'tga': return one(await encode(decodeTga(bytes)))
    case 'qoi': return one(await encode(decodeQoi(bytes)))
    case 'ppm': case 'pgm': case 'pbm': case 'pnm': return one(await encode(decodePnm(bytes)))
  }
  const jpeg = largestJpeg(bytes)
  if (!jpeg) throw new ReaderError('This camera file has no preview inside.', 'AnyReader shows the JPEG that the camera stores in RAW files. This one does not have any.')
  return { ...one(new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })), note: 'Camera preview' }
}

const one = (blob: Blob): DecodedImage => ({ pages: [async () => blob] })

async function encode({ width, height, data }: Pixels | ImageData): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0)
  return toBlob(canvas)
}
const toBlob = (c: HTMLCanvasElement) =>
  new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('the image is too large for this browser')))))
