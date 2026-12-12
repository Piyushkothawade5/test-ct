import 'server-only'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import type { TiSheet } from './export-model'
import { LOGO_PNG_BASE64, LOGO_SIZE } from './logo-data'

/**
 * Single A4 page laid out like the previous TI print: bordered header, inline
 * "LABEL : value" info table, stacked electrical row, 37-slot core table with a
 * gap after the electrical rows, then note/rev and signature strips.
 */
const PAGE = { width: 595.28, height: 841.89 }
const PAD_X = 20
const PAD_Y = 16
const WIDTH = PAGE.width - PAD_X * 2
const FONT = 9
const LABEL = 8
const ROW_H = 15.3
const SEP_H = 6.1
const LINE = 0.75
const black = rgb(0, 0, 0)
const headFill = rgb(0.8, 0.8, 0.8)

/** Standard PDF fonts only cover Latin-1, so ohm and similar symbols are spelled out. */
const safe = (value: string) =>
  value
    .replace(/\u03a9/g, ' ohm')
    .replace(/[\u00d7]/g, 'x')
    .replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?')

const SEPARATOR_AFTER = 'Max. Exc. C/n.'
const BORDER_TOP_ON = 'Core Dimensions'

export async function buildTiPdf(sheet: TiSheet): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(`${sheet.title} ${sheet.fileName}`)
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const page: PDFPage = doc.addPage([PAGE.width, PAGE.height])
  let y = PAGE.height - PAD_Y

  const line = (x1: number, y1: number, x2: number, y2: number) =>
    page.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: LINE, color: black })
  const box = (x: number, top: number, w: number, h: number, fill?: boolean) =>
    page.drawRectangle({ x, y: top - h, width: w, height: h, borderColor: black, borderWidth: LINE, color: fill ? headFill : undefined })

  /** Shrinks the font down to a floor, then truncates with a dot. */
  const fitText = (font: PDFFont, value: string, size: number, width: number) => {
    const text = safe(value)
    let s = size
    while (s > 6.5 && font.widthOfTextAtSize(text, s) > width) s -= 0.5
    let out = text
    while (out.length > 1 && font.widthOfTextAtSize(out, s) > width) out = out.slice(0, -1)
    return { text: out === text ? out : `${out.slice(0, -1)}.`, size: s }
  }
  const draw = (
    value: string,
    x: number,
    baseline: number,
    maxWidth: number,
    opts: { bold?: boolean; size?: number; center?: boolean } = {},
  ) => {
    const font = opts.bold ? bold : regular
    const { text, size } = fitText(font, value, opts.size ?? FONT, maxWidth)
    const w = font.widthOfTextAtSize(text, size)
    page.drawText(text, { x: opts.center ? x + (maxWidth - w) / 2 : x, y: baseline, size, font, color: black })
  }
  const wrap = (value: string, width: number, size: number) => {
    const out: string[] = []
    for (const para of safe(value).split(/\r?\n/)) {
      let current = ''
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = current ? `${current} ${word}` : word
        if (regular.widthOfTextAtSize(next, size) > width && current) {
          out.push(current)
          current = word
        } else current = next
      }
      out.push(current)
    }
    return out
  }

  // Header
  const headerH = 40
  box(PAD_X, y, WIDTH, headerH)
  const logo = await doc.embedPng(Buffer.from(LOGO_PNG_BASE64, 'base64'))
  const logoScale = Math.min(92 / LOGO_SIZE.width, (headerH - 10) / LOGO_SIZE.height)
  const logoW = LOGO_SIZE.width * logoScale
  const logoH = LOGO_SIZE.height * logoScale
  page.drawImage(logo, { x: PAD_X + 6, y: y - headerH / 2 - logoH / 2, width: logoW, height: logoH })
  const rightW = 145
  const centerX = PAD_X + 105
  const centerW = WIDTH - 105 - rightW
  draw(sheet.title, centerX, y - 17, centerW, { bold: true, size: 11, center: true })
  draw(sheet.subtitle, centerX, y - 30, centerW, { size: 9, center: true })
  const rightX = PAD_X + WIDTH - rightW - 6
  const tiNo = sheet.header.find((h) => h.label === 'TI no')?.value ?? ''
  const tiDate = sheet.header.find((h) => h.label === 'TI DATE')?.value ?? ''
  draw('TI no :', rightX, y - 16, 40, { bold: true })
  draw(tiNo, rightX + 42, y - 16, rightW - 48)
  draw('TI DATE :', rightX, y - 29, 48, { bold: true })
  draw(tiDate, rightX + 50, y - 29, rightW - 56)
  y -= headerH

  // Info table: five rows of two inline "LABEL : value" cells
  const info = sheet.header.filter((h) => h.label !== 'TI no' && h.label !== 'TI DATE')
  const infoRowH = 15.5
  const half = WIDTH / 2
  for (let i = 0; i < info.length; i += 2) {
    for (let c = 0; c < 2; c++) {
      const cell = info[i + c]
      if (!cell) continue
      const x = PAD_X + c * half
      box(x, y, half, infoRowH)
      const labelText = `${cell.label} :`
      const labelW = Math.min(bold.widthOfTextAtSize(safe(labelText), LABEL), half * 0.6)
      draw(labelText, x + 5, y - infoRowH + 5, labelW + 2, { bold: true, size: LABEL })
      draw(cell.value, x + 5 + labelW + 5, y - infoRowH + 5, half - labelW - 14)
    }
    y -= infoRowH
  }

  // Electrical row: bold label above the value
  const weights = [1.2, 1.5, 1.7, 1.0, 0.9, 1.7]
  const weightSum = weights.reduce((a, b) => a + b, 0)
  const elecH = 26
  let ex = PAD_X
  sheet.electrical.forEach((e, i) => {
    const w = (weights[i] / weightSum) * WIDTH
    box(ex, y, w, elecH)
    draw(e.label, ex + 4, y - 10, w - 8, { bold: true, size: LABEL })
    draw(e.value, ex + 4, y - 21, w - 8)
    ex += w
  })
  y -= elecH

  // Core table
  y -= 4
  const labelW = WIDTH * 0.34
  const coreW = (WIDTH - labelW) / 3
  const colX = [PAD_X, PAD_X + labelW, PAD_X + labelW + coreW, PAD_X + labelW + coreW * 2]
  const widths = [labelW, coreW, coreW, coreW]
  const head = ['PARTICULARS', 'Core 1', 'Core 2', 'Core 3']
  head.forEach((t, i) => {
    box(colX[i], y, widths[i], ROW_H, true)
    draw(t, colX[i] + 4, y - ROW_H + 5, widths[i] - 8, { bold: true, size: LABEL, center: true })
  })
  y -= ROW_H

  sheet.coreRows.forEach((r) => {
    box(colX[0], y, labelW, ROW_H)
    draw(r.label, colX[0] + 4, y - ROW_H + 5, labelW - 8, { size: LABEL })
    r.values.forEach((v, i) => {
      box(colX[i + 1], y, coreW, ROW_H)
      draw(v, colX[i + 1] + 4, y - ROW_H + 5, coreW - 8)
    })
    y -= ROW_H
    if (r.label === SEPARATOR_AFTER) {
      line(PAD_X, y, PAD_X, y - SEP_H)
      line(PAD_X + WIDTH, y, PAD_X + WIDTH, y - SEP_H)
      y -= SEP_H
    }
  })
  void BORDER_TOP_ON

  for (const f of sheet.footerRows) {
    box(PAD_X, y, labelW, ROW_H)
    draw(f.label, PAD_X + 4, y - ROW_H + 5, labelW - 8, { size: LABEL })
    box(PAD_X + labelW, y, WIDTH - labelW, ROW_H)
    draw(f.value, PAD_X + labelW + 4, y - ROW_H + 5, WIDTH - labelW - 8)
    y -= ROW_H
  }

  // Note and revision
  y -= 4
  const noteH = 30
  const noteW = WIDTH * 0.8
  box(PAD_X, y, noteW, noteH)
  box(PAD_X + noteW, y, WIDTH - noteW, noteH)
  draw('NOTE', PAD_X + 5, y - 11, 60, { bold: true, size: LABEL })
  wrap(sheet.note, noteW - 10, FONT)
    .slice(0, 2)
    .forEach((l, i) => draw(l, PAD_X + 5, y - 21 - i * 10, noteW - 10))
  draw('REV NO.', PAD_X + noteW + 5, y - 11, WIDTH - noteW - 10, { bold: true, size: LABEL })
  draw(sheet.revision, PAD_X + noteW + 5, y - 22, WIDTH - noteW - 10)
  y -= noteH

  // Signatures: inline "LABEL : Name"
  y -= 4
  const sigH = 17
  const sigW = WIDTH / 3
  ;(
    [
      ['CREATED BY', sheet.createdBy],
      ['CHECKED BY', sheet.checkedBy],
      ['APPROVED BY', sheet.approvedBy],
    ] as const
  ).forEach(([label, name], i) => {
    const x = PAD_X + i * sigW
    box(x, y, sigW, sigH)
    const lw = bold.widthOfTextAtSize(`${label} :`, LABEL)
    draw(`${label} :`, x + 6, y - sigH + 6, lw + 2, { bold: true, size: LABEL })
    draw(name, x + 6 + lw + 6, y - sigH + 6, sigW - lw - 18)
  })

  return doc.save()
}
