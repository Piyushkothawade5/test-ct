import 'server-only'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import type { TiSheet } from './export-model'

const PAGE = { width: 595.28, height: 841.89 }
const MARGIN = 28
const TABLE_WIDTH = PAGE.width - MARGIN * 2
const ROW_HEIGHT = 15.5
const black = rgb(0, 0, 0)
const grey = rgb(0.92, 0.92, 0.92)
const band = rgb(0.85, 0.85, 0.85)

/** Standard PDF fonts only cover Latin-1, so ohm and similar symbols are spelled out. */
const safe = (value: string) =>
  value
    .replace(/\u03a9/g, ' ohm')
    .replace(/[\u00d7]/g, 'x')
    .replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '?')

export async function buildTiPdf(sheet: TiSheet): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(`${sheet.title} ${sheet.fileName}`)
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const page = doc.addPage([PAGE.width, PAGE.height])
  let y = PAGE.height - MARGIN

  const fit = (font: PDFFont, value: string, size: number, width: number) => {
    let out = safe(value)
    while (out.length > 1 && font.widthOfTextAtSize(out, size) > width - 6) out = out.slice(0, -1)
    return out === safe(value) ? out : `${out.slice(0, -1)}.`
  }

  type Cell = { x: number; w: number; text: string; bold?: boolean; fill?: boolean; align?: 'left' | 'center'; size?: number }
  const row = (cells: Cell[], height = ROW_HEIGHT) => {
    y -= height
    for (const c of cells) {
      const size = c.size ?? 8.5
      const font = c.bold ? bold : regular
      page.drawRectangle({ x: c.x, y, width: c.w, height, borderColor: black, borderWidth: 0.6, color: c.fill ? grey : undefined })
      const label = fit(font, c.text, size, c.w)
      const textWidth = font.widthOfTextAtSize(label, size)
      page.drawText(label, {
        x: c.align === 'center' ? c.x + (c.w - textWidth) / 2 : c.x + 3,
        y: y + (height - size) / 2 + 1.5,
        size,
        font,
      })
    }
  }
  const banner = (text: string, height: number, size: number) => {
    y -= height
    page.drawRectangle({ x: MARGIN, y, width: TABLE_WIDTH, height, borderColor: black, borderWidth: 0.6, color: band })
    const w = bold.widthOfTextAtSize(text, size)
    page.drawText(text, { x: MARGIN + (TABLE_WIDTH - w) / 2, y: y + (height - size) / 2 + 1.5, size, font: bold })
  }

  // Column grid mirrors the Excel sheet: A is wider than B-D, E-F are narrower.
  const units = [28, 22, 22, 22, 18, 18]
  const total = units.reduce((a, b) => a + b, 0)
  const widths = units.map((u) => (u / total) * TABLE_WIDTH)
  const xs = widths.map((_, i) => MARGIN + widths.slice(0, i).reduce((a, b) => a + b, 0))
  const span = (from: number, to: number) => ({ x: xs[from], w: widths.slice(from, to + 1).reduce((a, b) => a + b, 0) })

  banner(sheet.title, 24, 14)
  banner(sheet.subtitle, 18, 11)
  y -= 8

  for (let i = 0; i < sheet.header.length; i += 2) {
    const left = sheet.header[i]
    const right = sheet.header[i + 1]
    const cells: Cell[] = [
      { ...span(0, 0), text: left.label, bold: true, fill: true },
      { ...span(1, 2), text: left.value },
    ]
    if (right) cells.push({ ...span(3, 3), text: right.label, bold: true, fill: true }, { ...span(4, 5), text: right.value })
    row(cells)
  }
  y -= 8

  banner('ELECTRICAL DETAILS', 16, 9.5)
  row(sheet.electrical.map((e, i) => ({ x: xs[i], w: widths[i], text: e.label, bold: true, fill: true, align: 'center' as const })))
  row(sheet.electrical.map((e, i) => ({ x: xs[i], w: widths[i], text: e.value, align: 'center' as const })))
  y -= 8

  banner('CORE PARTICULARS', 16, 9.5)
  row(
    ['PARTICULARS', 'Core 1', 'Core 2', 'Core 3'].map((text, i) => ({ x: xs[i], w: widths[i], text, bold: true, fill: true, align: 'center' as const })),
  )
  const coreHeight = 13.2
  sheet.coreRows.forEach((r, index) => {
    row(
      [
        { x: xs[0], w: widths[0], text: r.label, bold: true, fill: true },
        ...r.values.map((v, i) => ({ x: xs[i + 1], w: widths[i + 1], text: v, align: 'center' as const })),
      ],
      coreHeight,
    )
    if (index === 6) y -= 4
  })

  for (const f of sheet.footerRows) {
    row(
      [
        { x: xs[0], w: widths[0], text: f.label, bold: true, fill: true },
        { ...span(1, 5), text: f.value },
      ],
      coreHeight,
    )
  }
  y -= 8

  row(
    [
      { ...span(0, 0), text: 'Note', bold: true, fill: true },
      { ...span(1, 3), text: sheet.note },
      { ...span(4, 4), text: 'Rev. No.', bold: true, fill: true },
      { ...span(5, 5), text: sheet.revision },
    ],
    24,
  )
  const signatures: [string, string][] = [
    ['Created By', sheet.createdBy],
    ['Checked By', sheet.checkedBy],
    ['Approved By', sheet.approvedBy],
  ]
  row(signatures.flatMap(([label, value], i) => [
    { x: xs[i * 2], w: widths[i * 2], text: label, bold: true, fill: true },
    { x: xs[i * 2 + 1], w: widths[i * 2 + 1], text: value },
  ]))

  void (page satisfies PDFPage)
  return doc.save()
}
