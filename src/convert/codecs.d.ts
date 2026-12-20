declare module '@jsquash/avif/codec/enc/avif_enc.js' {
  const factory: (o: object) => Promise<{ encode(d: Uint8Array, w: number, h: number, o: object): Uint8Array<ArrayBuffer> | null }>
  export default factory
}
declare module '@jsquash/jxl/codec/enc/jxl_enc.js' {
  const factory: (o: object) => Promise<{ encode(d: Uint8ClampedArray, w: number, h: number, o: object): Uint8Array<ArrayBuffer> | null }>
  export default factory
}
declare module '@jsquash/webp/codec/enc/webp_enc_simd.js' {
  const factory: (o: object) => Promise<{ encode(d: Uint8ClampedArray, w: number, h: number, o: object): Uint8Array<ArrayBuffer> | null }>
  export default factory
}
declare module 'gifenc' {
  type Palette = number[][]
  interface Encoder {
    writeFrame(index: Uint8Array, width: number, height: number, o: { palette?: Palette; delay?: number; transparent?: boolean; transparentIndex?: number; repeat?: number; dispose?: number }): void
    finish(): void
    bytes(): Uint8Array<ArrayBuffer>
  }
  export function GIFEncoder(): Encoder
  export function quantize(d: Uint8ClampedArray | Uint8Array, colours: number, o?: { format?: 'rgb565' | 'rgb444' | 'rgba4444'; oneBitAlpha?: boolean }): Palette
  export function applyPalette(d: Uint8ClampedArray | Uint8Array, p: Palette, format?: string): Uint8Array
}
declare module 'turndown-plugin-gfm' {
  import type TurndownService from 'turndown'
  export const gfm: TurndownService.Plugin
}
