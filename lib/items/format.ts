import type { CoreElement, CoreSlot, ItemType, WindingSegment } from './types'

const num = (value: number) => Number(value.toFixed(3)).toString()

export function ratioLabel(primary: number[], secondary: number[]): string | null {
  if (!primary.length && !secondary.length) return null
  const left = primary.length ? primary.map(num).join('-') : '?'
  const right = secondary.length ? secondary.map(num).join('-') : '?'
  return `${left}/${right} A`
}

export function coreElementLabel(element: CoreElement): string {
  if (element.shape === 'circular') {
    return `${element.material} ${num(element.innerDiameter)}×${num(element.outerDiameter)}×${num(element.height)}`
  }
  return `${element.material} ${num(element.innerWidth)}×${num(element.innerHeight)} / ${num(element.outerWidth)}×${num(element.outerHeight)} × ${num(element.stackHeight)}`
}

export function coreTotalTurns(windings: { turns?: number | null }[]): number | null {
  const total = windings.reduce((sum, w) => sum + (w.turns ?? 0), 0)
  return total > 0 ? total : null
}

export function isCoreUsed(slot: CoreSlot): boolean {
  return Object.entries(slot).some(([, v]) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined && v !== ''))
}

export function coreSummary(slot: Pick<CoreSlot, 'elements'>): string | null {
  if (!slot.elements.length) return null
  return slot.elements.map(coreElementLabel).join(' + ')
}

export function conductorSummary(segment: WindingSegment): string {
  return segment.conductors.map((c) => `${c.quantity}×${c.swg} SWG`).join(' + ')
}

export function windingSummary(segment: WindingSegment): string {
  return `${segment.segment}: ${segment.turns}T, ${conductorSummary(segment)}`
}

/** VT (non-standard) items may be used on Work Orders but not on Technical Instructions. */
export function canUseOnTechnicalInstruction(itemType: ItemType): boolean {
  return itemType === 'CT'
}
