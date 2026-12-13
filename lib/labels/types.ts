import type { CoreSlot } from '@/lib/items/types'

export type LabelElementKind =
  | 'text'
  | 'textblock'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'diagonal'
  | 'triangle'
  | 'image'
  | 'barcode'
  | 'qrcode'
  | 'datamatrix'
  | 'pdf417'

export const LINEAR_SYMBOLOGIES = [
  { value: 'code128', label: 'Code 128' },
  { value: 'code39', label: 'Code 39' },
  { value: 'code93', label: 'Code 93' },
  { value: 'interleaved2of5', label: 'Interleaved 2 of 5' },
  { value: 'ean13', label: 'EAN-13' },
  { value: 'ean8', label: 'EAN-8' },
  { value: 'upca', label: 'UPC-A' },
  { value: 'codabar', label: 'Codabar' },
] as const
export type LinearSymbology = (typeof LINEAR_SYMBOLOGIES)[number]['value']

/** All positions and sizes are in millimetres from the top-left of the label. */
export type LabelElement = {
  id: string
  kind: LabelElementKind
  x: number
  y: number
  w: number
  h: number
  /** Clockwise rotation around the element's centre. */
  rotation?: 0 | 90 | 180 | 270
  /** Print white on a black background. */
  reverse?: boolean
  /** Text content; may contain {{field}} placeholders filled from the database. */
  text?: string
  fontSize?: number
  /** Shrink a single-line text to fit its box width. Off by default so every text keeps its exact size. */
  fit?: boolean
  /**
   * Single-line text only. The glyph height comes from fontSize and the text is
   * scaled horizontally to exactly fill the box width, like a condensed or wide font.
   */
  stretch?: boolean
  bold?: boolean
  align?: 'left' | 'center' | 'right'
  /** Border thickness in mm for shapes and lines. */
  stroke?: number
  /** Fill shapes solid black instead of drawing an outline. */
  filled?: boolean
  /** Corner rounding of a box, in mm. */
  radius?: number
  /** Direction of a diagonal line: down to the right, or up to the right. */
  direction?: 'down' | 'up'
  /** Barcode data; may contain {{field}} placeholders. Falls back to the template barcode value. */
  data?: string
  symbology?: LinearSymbology
  /** Human readable text under (or over) a 1D barcode. */
  showText?: boolean
  textAbove?: boolean
  /** PNG or JPEG data URL for image elements. */
  src?: string
}

export const BARCODE_KINDS: LabelElementKind[] = ['barcode', 'qrcode', 'datamatrix', 'pdf417']

export type LabelTemplate = {
  id: number | null
  itemCode: string
  rowCount: number
  widthMm: number
  heightMm: number
  requiresLabel: boolean
  requiresBarcode: boolean
  barcodeSymbology: 'code128'
  barcodeValue: string
  printerName: string | null
  elements: LabelElement[]
  /** True when no template was saved yet and the starting layout is shown. */
  isDefault: boolean
  updatedAt: string | null
}

/** Everything a label needs from a TI or, when no TI exists yet, from the Item master. */
export type LabelSource = {
  itemNo: string
  ratioText: string
  cores: CoreSlot[]
  bil: string
  stc: string
  frequency: string
  insulationClass: string
  referenceStandard: string
  firstSerial: string
  year: string
  origin: 'ti' | 'item'
  tiNumber: string | null
}

export type TapRow = { text: string }

export const LABEL_FIELDS: { key: string; label: string; sample: string }[] = [
  { key: 'mfg', label: 'Manufacturer', sample: 'Mfg : Shubhada Polymers Product Pvt Ltd, Nashik' },
  { key: 'serial', label: 'Serial number', sample: '2611TPC11959' },
  { key: 'itemNo', label: 'Item number', sample: 'ER00001218' },
  { key: 'ctr', label: 'CTR (ratio)', sample: '600/1A' },
  { key: 'wireColour', label: 'Wire colour', sample: 'RED, BLACK' },
  { key: 'il', label: 'Insulation level', sample: '0.72/3kV' },
  { key: 'stc', label: 'STC', sample: '26.3kA/3SECS' },
  { key: 'freq', label: 'Frequency', sample: '50Hz' },
  { key: 'insCl', label: 'Insulation class', sample: 'E' },
  { key: 'refStd', label: 'Reference standard', sample: 'IEC 61869-1&2' },
  { key: 'mfgYear', label: 'Manufacturing year', sample: '2026' },
  { key: 'origin', label: 'Origin', sample: 'Made in India' },
  { key: 'drg', label: 'DRG (typed at print)', sample: '' },
  ...Array.from({ length: 12 }, (_, i) => ({
    key: `tap${i + 1}`,
    label: `Tap row ${i + 1}`,
    sample: '1S1-1S2 : 100/1A, 2.5 VA, CL : 5P10',
  })),
]
