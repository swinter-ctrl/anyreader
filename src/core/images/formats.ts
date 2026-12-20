/** Formats every current browser draws by itself. */
export const NATIVE = ['png', 'apng', 'jpg', 'jpeg', 'jfif', 'jpe', 'gif', 'webp', 'avif', 'bmp', 'svg', 'ico', 'cur']
/** Formats decoded by a library or by decoders.ts. */
export const DECODED = ['heic', 'heif', 'jxl', 'tif', 'tiff', 'psd', 'psb', 'tga', 'qoi', 'ppm', 'pgm', 'pbm', 'pnm', 'svgz']
/** Camera files: we show the JPEG preview stored inside. */
export const RAW = ['dng', 'nef', 'nrw', 'cr2', 'cr3', 'arw', 'sr2', 'raf', 'rw2', 'orf', 'pef', 'srw']
export const IMAGE_EXTENSIONS = [...NATIVE, ...DECODED, ...RAW]
