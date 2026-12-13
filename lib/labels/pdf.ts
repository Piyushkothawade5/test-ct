import {
  PDFDocument,
  concatTransformationMatrix,
  StandardFonts,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  rotateDegrees,
  translate,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib'
import { barcodeGeometry, barcodeLayout, barcodeRects } from './barcode'
import { fillText } from './rows'
import { PT_TO_MM, isStrokeOnly, shapePath, wrapText } from './shapes'
import { BARCODE_KINDS, type LabelElement } from './types'

const MM = 72 / 25.4
const BLACK = rgb(0, 0, 0)
const WHITE = rgb(1, 1, 1)

type Spec = {
  widthMm: number
  heightMm: number
  elements: LabelElement[]
  barcodeValue: string
  showBarcode: boolean
}

type Ctx = { page: PDFPage; pageH: number; regular: PDFFont; bold: PDFFont; images: Map<string, PDFImage | null> }

/** One PDF page per label, sized exactly to the label so the printer needs no scaling. */
export async function renderLabelPdf(spec: Spec, labels: Record<string, string>[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const pageW = spec.widthMm * MM
  const pageH = spec.heightMm * MM

  const images = new Map<string, PDFImage | null>()
  for (const el of spec.elements) {
    if (el.kind !== 'image' || !el.src || images.has(el.src)) continue
    images.set(el.src, await embedImage(pdf, el.src))
  }

  for (const values of labels) {
    const page = pdf.addPage([pageW, pageH])
    const ctx: Ctx = { page, pageH, regular, bold, images }
    for (const el of spec.elements) {
      if (BARCODE_KINDS.includes(el.kind) && !spec.showBarcode) continue
      const rotation = el.rotation ?? 0
      if (rotation) {
        const cx = (el.x + el.w / 2) * MM
        const cy = pageH - (el.y + el.h / 2) * MM
        page.pushOperators(pushGraphicsState(), translate(cx, cy), rotateDegrees(-rotation), translate(-cx, -cy))
      }
      drawElement(ctx, el, values, spec.barcodeValue)
      if (rotation) page.pushOperators(popGraphicsState())
    }
  }
  return pdf.save()
}

async function embedImage(pdf: PDFDocument, src: string): Promise<PDFImage | null> {
  const match = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(src)
  if (!match) return null
  try {
    return match[1] === 'png' ? await pdf.embedPng(match[2]) : await pdf.embedJpg(match[2])
  } catch {
    return null
  }
}

function mmRect(ctx: Ctx, x: number, y: number, w: number, h: number, color = BLACK) {
  ctx.page.drawRectangle({ x: x * MM, y: ctx.pageH - (y + h) * MM, width: w * MM, height: h * MM, color })
}

function drawElement(ctx: Ctx, el: LabelElement, values: Record<string, string>, fallbackBarcode: string) {
  const ink = el.reverse ? WHITE : BLACK
  if (el.reverse) mmRect(ctx, el.x, el.y, el.w, Math.max(el.h, el.stroke ?? 0.3))

  const path = shapePath(el)
  if (path) {
    const stroke = el.stroke ?? 0.3
    const options = { x: 0, y: ctx.pageH, scale: MM }
    if (el.filled && !isStrokeOnly(el)) ctx.page.drawSvgPath(path, { ...options, color: ink })
    else ctx.page.drawSvgPath(path, { ...options, borderColor: ink, borderWidth: stroke })
    return
  }

  if (el.kind === 'image') {
    const image = el.src ? ctx.images.get(el.src) : null
    if (image) ctx.page.drawImage(image, { x: el.x * MM, y: ctx.pageH - (el.y + el.h) * MM, width: el.w * MM, height: el.h * MM })
    return
  }

  if (BARCODE_KINDS.includes(el.kind)) {
    const value = fillText(el.data ?? fallbackBarcode, values)
    const geometry = barcodeGeometry(el, value)
    if (!geometry) return
    for (const r of barcodeRects(el, geometry)) mmRect(ctx, el.x + r.x, el.y + r.y, r.w, r.h, ink)
    const layout = barcodeLayout(el)
    if (layout.showText) {
      const size = layout.textH * 0.85 * MM
      const width = ctx.regular.widthOfTextAtSize(value, size)
      ctx.page.drawText(value, {
        x: el.x * MM + (el.w * MM - width) / 2,
        y: ctx.pageH - (el.y + layout.textY) * MM - size * 0.85,
        size,
        font: ctx.regular,
        color: ink,
      })
    }
    return
  }

  drawText(ctx, el, fillText(el.text ?? '', values), ink)
}

function drawText(ctx: Ctx, el: LabelElement, text: string, color: ReturnType<typeof rgb>) {
  const font = el.bold ? ctx.bold : ctx.regular
  const w = el.w * MM
  const base = (el.fontSize ?? 8) * PT_TO_MM * MM
  let size = base
  let lines: string[]
  if (el.kind === 'textblock') {
    lines = wrapText(text, w, (s) => font.widthOfTextAtSize(s, base))
  } else {
    lines = text.split('\n')
    const widest = Math.max(...lines.map((l) => font.widthOfTextAtSize(l, base)), 0)
    if (el.fit && widest > w && w > 0) size = Math.max(3, (base * w) / widest)
  }
  const top = ctx.pageH - el.y * MM
  if (el.kind === 'text' && el.stretch) {
    const widest = Math.max(...lines.map((l) => font.widthOfTextAtSize(l, base)), 0)
    const sx = widest > 0 && w > 0 ? w / widest : 1
    ctx.page.pushOperators(pushGraphicsState(), concatTransformationMatrix(sx, 0, 0, 1, el.x * MM, 0))
    lines.forEach((line, i) => ctx.page.drawText(line, { x: 0, y: top - base * 0.85 - i * base * 1.15, size: base, font, color }))
    ctx.page.pushOperators(popGraphicsState())
    return
  }
  lines.forEach((line, i) => {
    const lineWidth = font.widthOfTextAtSize(line, size)
    const offset = el.align === 'center' ? (w - lineWidth) / 2 : el.align === 'right' ? w - lineWidth : 0
    ctx.page.drawText(line, { x: el.x * MM + offset, y: top - size * 0.85 - i * size * 1.15, size, font, color })
  })
}
