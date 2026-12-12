import 'server-only'
import ExcelJS from 'exceljs'
import type { TiSheet } from './export-model'

const thin = { style: 'thin' as const, color: { argb: 'FF000000' } }
const border = { top: thin, left: thin, bottom: thin, right: thin }
const labelFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFF2F2F2' } }
const bandFill = { type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb: 'FFD9D9D9' } }

/** The Excel layout follows the shop-floor TI sheet: six columns, A is the label column. */
export async function buildTiWorkbook(sheet: TiSheet): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Technical Instruction', {
    pageSetup: {
      paperSize: 9,
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
    },
  })
  ws.columns = [{ width: 28 }, { width: 22 }, { width: 22 }, { width: 22 }, { width: 18 }, { width: 18 }]

  let r = 1
  const style = (row: number, from: number, to: number, opts: { bold?: boolean; fill?: boolean; band?: boolean; center?: boolean; size?: number }) => {
    for (let c = from; c <= to; c++) {
      const cell = ws.getCell(row, c)
      cell.border = border
      cell.font = { name: 'Calibri', size: opts.size ?? 11, bold: opts.bold }
      cell.alignment = { vertical: 'middle', horizontal: opts.center ? 'center' : 'left', wrapText: true }
      if (opts.band) cell.fill = bandFill
      else if (opts.fill) cell.fill = labelFill
    }
  }
  const banner = (value: string, height: number, size: number) => {
    ws.mergeCells(r, 1, r, 6)
    ws.getCell(r, 1).value = value
    style(r, 1, 6, { bold: true, band: true, center: true, size })
    ws.getRow(r).height = height
    r++
  }

  banner(sheet.title, 24, 16)
  banner(sheet.subtitle, 20, 12)
  r++

  for (let i = 0; i < sheet.header.length; i += 2) {
    const [left, right] = [sheet.header[i], sheet.header[i + 1]]
    ws.getCell(r, 1).value = left.label
    ws.mergeCells(r, 2, r, 3)
    ws.getCell(r, 2).value = left.value
    if (right) {
      ws.getCell(r, 4).value = right.label
      ws.mergeCells(r, 5, r, 6)
      ws.getCell(r, 5).value = right.value
    }
    style(r, 1, 6, {})
    style(r, 1, 1, { bold: true, fill: true })
    style(r, 4, 4, { bold: true, fill: true })
    r++
  }
  r++

  banner('ELECTRICAL DETAILS', 18, 11)
  sheet.electrical.forEach((e, i) => {
    ws.getCell(r, i + 1).value = e.label
    ws.getCell(r + 1, i + 1).value = e.value
  })
  style(r, 1, 6, { bold: true, fill: true, center: true })
  style(r + 1, 1, 6, { center: true })
  r += 3

  banner('CORE PARTICULARS', 18, 11)
  ws.getCell(r, 1).value = 'PARTICULARS'
  ;['Core 1', 'Core 2', 'Core 3'].forEach((name, i) => (ws.getCell(r, i + 2).value = name))
  style(r, 1, 4, { bold: true, fill: true, center: true })
  r++

  sheet.coreRows.forEach((row, index) => {
    ws.getCell(r, 1).value = row.label
    row.values.forEach((v, i) => (ws.getCell(r, i + 2).value = v || null))
    style(r, 1, 4, { center: true })
    style(r, 1, 1, { bold: true, fill: true })
    r++
    // The design sheet leaves a gap between the electrical test values and the construction values.
    if (index === 6) r++
  })

  for (const row of sheet.footerRows) {
    ws.getCell(r, 1).value = row.label
    ws.mergeCells(r, 2, r, 6)
    ws.getCell(r, 2).value = row.value || null
    style(r, 1, 6, {})
    style(r, 1, 1, { bold: true, fill: true })
    r++
  }
  r++

  ws.getCell(r, 1).value = 'Note'
  ws.mergeCells(r, 2, r, 4)
  ws.getCell(r, 2).value = sheet.note || null
  ws.getCell(r, 5).value = 'Rev. No.'
  ws.getCell(r, 6).value = sheet.revision || null
  style(r, 1, 6, {})
  style(r, 1, 1, { bold: true, fill: true })
  style(r, 5, 5, { bold: true, fill: true })
  ws.getRow(r).height = 30
  r++

  const signatures: [string, string][] = [
    ['Created By', sheet.createdBy],
    ['Checked By', sheet.checkedBy],
    ['Approved By', sheet.approvedBy],
  ]
  signatures.forEach(([label, value], i) => {
    ws.getCell(r, i * 2 + 1).value = label
    ws.getCell(r, i * 2 + 2).value = value || null
    style(r, i * 2 + 1, i * 2 + 1, { bold: true, fill: true })
    style(r, i * 2 + 2, i * 2 + 2, {})
  })

  return Buffer.from(await wb.xlsx.writeBuffer())
}
