import bwipjs from 'bwip-js/generic'
import type { LabelElement } from './types'

export type BarcodeGeometry =
  | { type: 'linear'; bars: { x: number; w: number }[]; modules: number }
  | { type: 'matrix'; cols: number; rows: number; cells: { x: number; y: number }[] }

const cache = new Map<string, BarcodeGeometry | null>()

function bcidFor(el: LabelElement): string {
  if (el.kind === 'barcode') return el.symbology ?? 'code128'
  return el.kind
}

/** Bars (in modules) or dark cells for a barcode. Returns null when the value can't be encoded. */
export function barcodeGeometry(el: LabelElement, value: string): BarcodeGeometry | null {
  const bcid = bcidFor(el)
  const key = `${bcid}\u0000${value}`
  if (cache.has(key)) return cache.get(key) ?? null
  let result: BarcodeGeometry | null = null
  try {
    if (!value) throw new Error('empty')
    const [raw] = bwipjs.raw({ bcid, text: value }) as unknown as {
      sbs?: number[]
      pixs?: number[]
      pixx?: number
      pixy?: number
    }[]
    if (raw.sbs) {
      const bars: { x: number; w: number }[] = []
      let cursor = 0
      raw.sbs.forEach((width, i) => {
        if (i % 2 === 0) bars.push({ x: cursor, w: width })
        cursor += width
      })
      result = { type: 'linear', bars, modules: cursor }
    } else if (raw.pixs && raw.pixx && raw.pixy) {
      const cols = raw.pixx
      const cells: { x: number; y: number }[] = []
      raw.pixs.forEach((on, i) => {
        if (on) cells.push({ x: i % cols, y: Math.floor(i / cols) })
      })
      result = { type: 'matrix', cols, rows: raw.pixy, cells }
    }
  } catch {
    result = null
  }
  if (cache.size > 500) cache.clear()
  cache.set(key, result)
  return result
}

/** Height reserved for the human readable line of a 1D barcode, in mm. */
export const BARCODE_TEXT_MM = 3

/** Layout of a barcode inside its element box, in mm relative to the box. */
export function barcodeLayout(el: LabelElement) {
  const linear = el.kind === 'barcode'
  const showText = linear && el.showText !== false
  const textH = showText ? Math.min(BARCODE_TEXT_MM, el.h * 0.4) : 0
  const barsY = showText && el.textAbove ? textH : 0
  const textY = showText ? (el.textAbove ? 0 : el.h - textH) : 0
  if (linear) return { barsX: 0, barsY, barsW: el.w, barsH: el.h - textH, textH, textY, showText }
  return { barsX: 0, barsY: 0, barsW: el.w, barsH: el.h, textH: 0, textY: 0, showText: false }
}

/** Rectangles (mm, relative to the element) that make up the barcode symbol. */
export function barcodeRects(el: LabelElement, geometry: BarcodeGeometry): { x: number; y: number; w: number; h: number }[] {
  const { barsX, barsY, barsW, barsH } = barcodeLayout(el)
  if (geometry.type === 'linear') {
    const unit = barsW / geometry.modules
    return geometry.bars.map((b) => ({ x: barsX + b.x * unit, y: barsY, w: b.w * unit, h: barsH }))
  }
  const square = el.kind === 'qrcode' || el.kind === 'datamatrix'
  const cw = barsW / geometry.cols
  const ch = square ? cw : barsH / geometry.rows
  const cellW = square ? Math.min(cw, barsH / geometry.rows) : cw
  const cellH = square ? cellW : ch
  const offX = (barsW - cellW * geometry.cols) / 2
  const offY = square ? (barsH - cellH * geometry.rows) / 2 : 0
  return geometry.cells.map((c) => ({ x: barsX + offX + c.x * cellW, y: barsY + offY + c.y * cellH, w: cellW, h: cellH }))
}
