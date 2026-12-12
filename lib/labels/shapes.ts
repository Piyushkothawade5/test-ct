import type { LabelElement } from './types'

const n = (v: number) => Number(v.toFixed(3))

/**
 * SVG path (absolute mm on the label) for a shape element. Outlines are inset by half
 * the stroke so the border stays inside the element box, as on a ZPL printer.
 */
export function shapePath(el: LabelElement): string | null {
  const s = el.filled ? 0 : (el.stroke ?? 0.3) / 2
  const x = el.x + s
  const y = el.y + s
  const w = Math.max(0, el.w - s * 2)
  const h = Math.max(0, el.h - s * 2)

  switch (el.kind) {
    case 'rect': {
      const r = Math.min(el.radius ?? 0, w / 2, h / 2)
      if (r <= 0) return `M${n(x)} ${n(y)}H${n(x + w)}V${n(y + h)}H${n(x)}Z`
      return [
        `M${n(x + r)} ${n(y)}`,
        `H${n(x + w - r)}`,
        `A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)}`,
        `V${n(y + h - r)}`,
        `A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)}`,
        `H${n(x + r)}`,
        `A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)}`,
        `V${n(y + r)}`,
        `A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)}`,
        'Z',
      ].join('')
    }
    case 'ellipse': {
      const rx = w / 2
      const ry = h / 2
      const cx = x + rx
      return `M${n(cx - rx)} ${n(y + ry)}A${n(rx)} ${n(ry)} 0 1 1 ${n(cx + rx)} ${n(y + ry)}A${n(rx)} ${n(ry)} 0 1 1 ${n(cx - rx)} ${n(y + ry)}Z`
    }
    case 'triangle':
      return `M${n(x + w / 2)} ${n(y)}L${n(x + w)} ${n(y + h)}L${n(x)} ${n(y + h)}Z`
    case 'line':
      return `M${n(el.x)} ${n(el.y)}H${n(el.x + el.w)}`
    case 'diagonal':
      return el.direction === 'up'
        ? `M${n(el.x)} ${n(el.y + el.h)}L${n(el.x + el.w)} ${n(el.y)}`
        : `M${n(el.x)} ${n(el.y)}L${n(el.x + el.w)} ${n(el.y + el.h)}`
    default:
      return null
  }
}

export const isShape = (el: LabelElement) => ['rect', 'ellipse', 'triangle', 'line', 'diagonal'].includes(el.kind)
export const isStrokeOnly = (el: LabelElement) => el.kind === 'line' || el.kind === 'diagonal'

/** Wraps text to fit a width, given a function that measures a string in mm. */
export function wrapText(text: string, width: number, measure: (s: string) => number): string[] {
  const out: string[] = []
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean)
    if (!words.length) {
      out.push('')
      continue
    }
    let line = words[0]
    for (const word of words.slice(1)) {
      const next = `${line} ${word}`
      if (measure(next) <= width) line = next
      else {
        out.push(line)
        line = word
      }
    }
    out.push(line)
  }
  return out
}

export const PT_TO_MM = 0.3528
