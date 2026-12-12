import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib'
import { code128Modules } from './code128'
import { fillText } from './rows'
import type { LabelElement } from './types'

const MM = 72 / 25.4
const PT_TO_MM = 0.3528

type Spec = {
  widthMm: number
  heightMm: number
  elements: LabelElement[]
  barcodeValue: string
  showBarcode: boolean
}

/** One PDF page per label, sized exactly to the label so the printer needs no scaling. */
export async function renderLabelPdf(spec: Spec, labels: Record<string, string>[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const pageW = spec.widthMm * MM
  const pageH = spec.heightMm * MM

  for (const values of labels) {
    const page = pdf.addPage([pageW, pageH])
    for (const el of spec.elements) {
      const x = el.x * MM
      const w = el.w * MM
      const h = el.h * MM
      const top = pageH - el.y * MM

      if (el.kind === 'rect') {
        page.drawRectangle({ x, y: top - h, width: w, height: h, borderWidth: (el.stroke ?? 0.3) * MM, borderColor: rgb(0, 0, 0) })
      } else if (el.kind === 'line') {
        page.drawLine({ start: { x, y: top }, end: { x: x + w, y: top }, thickness: (el.stroke ?? 0.3) * MM, color: rgb(0, 0, 0) })
      } else if (el.kind === 'barcode') {
        if (!spec.showBarcode) continue
        const modules = code128Modules(fillText(spec.barcodeValue, values))
        const total = modules.reduce((a, b) => a + b, 0)
        const unit = w / total
        let cursor = x
        modules.forEach((m, i) => {
          if (i % 2 === 0) page.drawRectangle({ x: cursor, y: top - h, width: m * unit, height: h, color: rgb(0, 0, 0) })
          cursor += m * unit
        })
      } else {
        drawText(page, el.bold ? bold : regular, fillText(el.text ?? '', values), el, x, w, top)
      }
    }
  }
  return pdf.save()
}

function drawText(page: ReturnType<PDFDocument['addPage']>, font: PDFFont, text: string, el: LabelElement, x: number, w: number, top: number) {
  const base = (el.fontSize ?? 8) * (PT_TO_MM * MM)
  const lines = text.split('\n')
  const widest = Math.max(...lines.map((l) => font.widthOfTextAtSize(l, base)), 0)
  const size = widest > w && w > 0 ? Math.max(3, (base * w) / widest) : base
  lines.forEach((line, i) => {
    const lineWidth = font.widthOfTextAtSize(line, size)
    const offset = el.align === 'center' ? (w - lineWidth) / 2 : el.align === 'right' ? w - lineWidth : 0
    page.drawText(line, { x: x + offset, y: top - size * 0.85 - i * size * 1.05, size, font, color: rgb(0, 0, 0) })
  })
}
