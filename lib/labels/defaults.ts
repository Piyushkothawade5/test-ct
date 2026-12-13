import type { LabelElement } from './types'

let counter = 0
export const newId = () => `el-${Date.now().toString(36)}-${(counter++).toString(36)}`

const PT_PER_MM = 2.835

/** Starting layout for a label with `rows` tap rows. The user then edits it and saves it for the item. */
export function defaultElements(rows: number, widthMm: number, heightMm: number): LabelElement[] {
  const pad = 2
  const drgW = Math.min(26, widthMm * 0.26)
  const textW = widthMm - drgW - pad * 3
  const lines = 5 + rows
  const lineH = (heightMm - pad * 2) / lines
  // One size for every line so the label reads evenly; 8 pt fits the longest row on a 100 mm label.
  const fontSize = Math.max(4, Math.min(8 * (textW / 68), lineH * PT_PER_MM * 0.85))
  const text = (t: string, line: number, extra: Partial<LabelElement> = {}): LabelElement => ({
    id: newId(),
    kind: 'text',
    x: pad,
    y: pad + line * lineH,
    w: textW,
    h: lineH,
    text: t,
    fontSize,
    bold: true,
    align: 'left',
    ...extra,
  })

  const els: LabelElement[] = [
    text('{{mfg}}', 0),
    text('Sr No : {{serial}}', 1, { w: textW * 0.55 }),
    text('Item No : {{itemNo}}', 1, { x: pad + textW * 0.55, w: textW * 0.45 }),
    text('CTR : {{ctr}}', 2),
  ]
  for (let i = 1; i <= rows; i++) els.push(text(`{{tap${i}}}`, 2 + i))
  els.push(
    text('I.L : {{il}}   Freq : {{freq}}   INS CL : {{insCl}}', 3 + rows),
    text('{{refStd}}   STC : {{stc}}', 4 + rows, { w: textW * 0.62 }),
    text('Wire Color : {{wireColour}}', 5 + rows),
  )

  const dx = widthMm - drgW - pad
  const boxH = Math.min(heightMm * 0.42, 14)
  const boxY = pad + 6
  const sq = Math.min(3.2, boxH * 0.25)
  els.push(
    { id: newId(), kind: 'text', x: dx, y: pad, w: drgW, h: 4, text: 'P1', fontSize: 7, bold: true, align: 'center' },
    { id: newId(), kind: 'rect', x: dx, y: boxY, w: drgW, h: boxH, stroke: 0.3 },
  )
  for (let i = 0; i < 3; i++) {
    const cx = dx + (drgW / 3) * i + (drgW / 3 - sq) / 2
    els.push(
      { id: newId(), kind: 'rect', x: cx, y: boxY + boxH * 0.2, w: sq, h: sq, stroke: 0.3 },
      { id: newId(), kind: 'text', x: cx - 1, y: boxY + boxH * 0.2 + sq + 0.5, w: sq + 2, h: 3, text: `S${i + 1}`, fontSize: 6, bold: true, align: 'center' },
    )
  }
  els.push(
    { id: newId(), kind: 'text', x: dx, y: boxY + boxH + 0.5, w: drgW, h: 4, text: 'P2', fontSize: 7, bold: true, align: 'center' },
    { id: newId(), kind: 'text', x: dx, y: heightMm - pad - 8, w: drgW, h: 4, text: '{{origin}}', fontSize: 6, bold: true, align: 'center' },
    { id: newId(), kind: 'text', x: dx, y: heightMm - pad - 4, w: drgW, h: 4, text: 'Mfg Year : {{mfgYear}}', fontSize: 6, bold: true, align: 'center' },
  )
  return els
}
