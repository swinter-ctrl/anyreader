import { PDFDocument, type PDFImage } from '@cantoo/pdf-lib'
import { jpegOrientation } from '../core/images/encoders'
import { num, targetSize, type Values } from './options'
import { PAPER_SIZE } from './paper'
import { drawPicture, encodeCanvas, loadPicture } from './pictures'


/** Adds one page per picture. JPEGs that need no change go in as they are, without losing quality. */
export async function addPicturePage(pdf: PDFDocument, blob: Blob, ext: string, v: Values) {
  let image: PDFImage | undefined
  if ((ext === 'jpg' || ext === 'jpeg') && (v.resize ?? 'keep') === 'keep') {
    const bytes = new Uint8Array(await blob.arrayBuffer())
    if (jpegOrientation(bytes) === 1) image = await pdf.embedJpg(bytes).catch(() => undefined)
  }
  if (!image) {
    const p = await loadPicture(blob)
    try {
      const c = drawPicture(p, targetSize(p.width, p.height, v), true)
      image = await pdf.embedJpg(await (await encodeCanvas(c, 'jpg', num(v, 'quality') || 88)).arrayBuffer())
    } finally { p.close() }
  }
  const paper = PAPER_SIZE[String(v.paper)]
  // 96 pixels to the inch
  let [w, h] = [image.width * 0.75, image.height * 0.75]
  if (!paper) {
    const s = Math.min(1, 14400 / Math.max(w, h)) // the largest page PDF allows
    pdf.addPage([w * s, h * s]).drawImage(image, { x: 0, y: 0, width: w * s, height: h * s })
    return
  }
  const [pw, ph] = w > h ? [paper[1], paper[0]] : paper
  const margin = v.margin ? 28 : 0
  const s = Math.min((pw - margin * 2) / w, (ph - margin * 2) / h)
  w *= s
  h *= s
  pdf.addPage([pw, ph]).drawImage(image, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h })
}

export async function finishPdf(pdf: PDFDocument): Promise<Uint8Array> {
  pdf.setProducer('AnyReader')
  pdf.setCreator('AnyReader')
  return pdf.save()
}
