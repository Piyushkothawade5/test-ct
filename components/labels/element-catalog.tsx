import type { ReactNode } from 'react'
import { Barcode, Circle, Grid2x2, Image as ImageIcon, Minus, QrCode, ScanBarcode, Slash, Square, Triangle, Type, WrapText } from 'lucide-react'
import type { LabelElement, LabelElementKind } from '@/lib/labels/types'

type Entry = { kind: LabelElementKind; label: string; icon: ReactNode; create: () => Omit<LabelElement, 'id'> }

const size = 16

export const ELEMENT_GROUPS: { title: string; items: Entry[] }[] = [
  {
    title: 'Text',
    items: [
      { kind: 'text', label: 'Text', icon: <Type size={size} />, create: () => ({ kind: 'text', x: 4, y: 4, w: 30, h: 4, text: 'Text', fontSize: 8, bold: true, align: 'left' }) },
      {
        kind: 'textblock',
        label: 'Text block',
        icon: <WrapText size={size} />,
        create: () => ({ kind: 'textblock', x: 4, y: 4, w: 40, h: 10, text: 'Multi-line text that wraps inside the block', fontSize: 7, bold: false, align: 'left' }),
      },
    ],
  },
  {
    title: 'Shapes',
    items: [
      { kind: 'rect', label: 'Box', icon: <Square size={size} />, create: () => ({ kind: 'rect', x: 4, y: 4, w: 12, h: 8, stroke: 0.3 }) },
      { kind: 'ellipse', label: 'Circle', icon: <Circle size={size} />, create: () => ({ kind: 'ellipse', x: 4, y: 4, w: 10, h: 10, stroke: 0.3 }) },
      { kind: 'line', label: 'Line', icon: <Minus size={size} />, create: () => ({ kind: 'line', x: 4, y: 10, w: 20, h: 0, stroke: 0.3 }) },
      { kind: 'diagonal', label: 'Diagonal', icon: <Slash size={size} />, create: () => ({ kind: 'diagonal', x: 4, y: 4, w: 12, h: 8, stroke: 0.3, direction: 'down' }) },
      { kind: 'triangle', label: 'Triangle', icon: <Triangle size={size} />, create: () => ({ kind: 'triangle', x: 4, y: 4, w: 10, h: 8, stroke: 0.3 }) },
      { kind: 'image', label: 'Image', icon: <ImageIcon size={size} />, create: () => ({ kind: 'image', x: 4, y: 4, w: 12, h: 12 }) },
    ],
  },
  {
    title: 'Barcodes',
    items: [
      {
        kind: 'barcode',
        label: '1D barcode',
        icon: <Barcode size={size} />,
        create: () => ({ kind: 'barcode', x: 4, y: 4, w: 40, h: 12, data: '{{serial}}', symbology: 'code128', showText: true }),
      },
      { kind: 'qrcode', label: 'QR code', icon: <QrCode size={size} />, create: () => ({ kind: 'qrcode', x: 4, y: 4, w: 14, h: 14, data: '{{serial}}' }) },
      { kind: 'datamatrix', label: 'Data Matrix', icon: <Grid2x2 size={size} />, create: () => ({ kind: 'datamatrix', x: 4, y: 4, w: 10, h: 10, data: '{{serial}}' }) },
      { kind: 'pdf417', label: 'PDF417', icon: <ScanBarcode size={size} />, create: () => ({ kind: 'pdf417', x: 4, y: 4, w: 34, h: 10, data: '{{serial}}' }) },
    ],
  },
]

const ALL = ELEMENT_GROUPS.flatMap((g) => g.items)

export function kindInfo(kind: LabelElementKind) {
  return ALL.find((e) => e.kind === kind) ?? ALL[0]
}

export function describe(el: LabelElement): string {
  if (el.kind === 'text' || el.kind === 'textblock') return (el.text ?? '').replace(/\s+/g, ' ').slice(0, 40) || 'Empty text'
  if (el.data !== undefined) return el.data.slice(0, 40)
  return kindInfo(el.kind).label
}
