import type { LabelElement } from './types'

let counter = 0
export const newId = () => `el-${Date.now().toString(36)}-${(counter++).toString(36)}`

const PT_PER_MM = 2.835

/** Starting layout for a label with `rows` tap rows. The user then edits it and saves it for the item. */
export function defaultElements(rows: number, widthMm: number, heightMm: number): LabelElement[] {
  const pad = 2
  const drgW = Math.min(26, widthMm * 0.26)
  const fullW = widthMm - pad * 2
  const lines = 5 + rows
  const lineH = (heightMm - pad * 2) / lines
  // One size for every line so the label reads evenly; boxes span the full width so nothing wraps.
  const fontSize = Math.max(4, Math.min(9.5, lineH * PT_PER_MM * 0.85))
  const text = (t: string, line: number, extra: Partial<LabelElement> = {}): LabelElement => ({
    id: newId(),
    kind: 'text',
    x: pad,
    y: pad + line * lineH,
    w: fullW,
    h: lineH,
    text: t,
    fontSize,
    bold: true,
    align: 'left',
    ...extra,
  })

  const els: LabelElement[] = [
    text('{{mfg}}', 0),
    text('Sr No : {{serial}}', 1, { w: fullW * 0.5 }),
    text('Item No : {{itemNo}}', 1, { x: pad + fullW * 0.5, w: fullW * 0.5 }),
    text('CTR : {{ctr}}', 2),
  ]
  for (let i = 1; i <= rows; i++) els.push(text(`{{tap${i}}}`, 2 + i))
  els.push(
    text('I.L : {{il}}   Freq : {{freq}}   INS CL : {{insCl}}', 3 + rows),
    text('{{refStd}}   STC : {{stc}}', 4 + rows, { w: fullW - drgW }),
    text('Wire Color : {{wireColour}}', 5 + rows),
  )

  const dx = widthMm - drgW - pad
  const small = Math.max(4, fontSize * 0.75)
  els.push(
    text('{{origin}}', 3.9 + rows, { x: dx, w: drgW, align: 'center', fontSize: small }),
    text('Mfg Year : {{mfgYear}}', 4.5 + rows, { x: dx, w: drgW, align: 'center', fontSize: small }),
  )
  return els
}
