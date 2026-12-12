import type { CoreSlot } from '@/lib/items/types'

export type LabelElementKind = 'text' | 'rect' | 'line' | 'barcode'

/** All positions and sizes are in millimetres from the top-left of the label. */
export type LabelElement = {
  id: string
  kind: LabelElementKind
  x: number
  y: number
  w: number
  h: number
  /** Text content; may contain {{field}} placeholders filled from the database. */
  text?: string
  fontSize?: number
  bold?: boolean
  align?: 'left' | 'center' | 'right'
  /** Border thickness in mm for rect and line. */
  stroke?: number
}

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
