import { coreTotalTurns } from '@/lib/items/format'
import { CORE_SLOT_COUNT, WINDING_SEGMENTS, type CoreElement, type CoreSlot } from '@/lib/items/types'
import type { TiRow } from './types'

const num = (value: number) => Number(value.toFixed(3)).toString()
const text = (value: string | number | null | undefined) => (value === null || value === undefined ? '' : String(value))
const withUnit = (value: number | null | undefined, unit: string) => (value === null || value === undefined ? '' : `${num(value)}${unit}`)

function elementDimensions(e: CoreElement): string {
  if (e.shape === 'circular') return [e.innerDiameter, e.outerDiameter, e.height].map(num).join('X')
  return [e.innerWidth, e.innerHeight, e.outerWidth, e.outerHeight, e.stackHeight].map(num).join('X')
}

export type TiSheetCoreRow = { label: string; values: string[] }

export type TiSheet = {
  title: string
  subtitle: string
  header: { label: string; value: string }[]
  electrical: { label: string; value: string }[]
  coreRows: TiSheetCoreRow[]
  /** Rows that span every core column in the sheet. */
  footerRows: { label: string; value: string }[]
  note: string
  revision: string
  createdBy: string
  checkedBy: string
  approvedBy: string
  fileName: string
}

function ratioText(primary: number[], secondary: number[]) {
  if (!primary.length && !secondary.length) return ''
  return `${primary.map(num).join('-')}/${secondary.map(num).join('-')}A`
}

export function buildTiSheet(ti: TiRow): TiSheet {
  const { order, electrical, spec, item } = ti.data
  const cores: (CoreSlot | undefined)[] = Array.from({ length: CORE_SLOT_COUNT }, (_, i) => ti.data.cores[i])
  const perCore = (fn: (core: CoreSlot) => string) => cores.map((core) => (core ? fn(core) : ''))
  const segment = (core: CoreSlot, name: string) => core.windings.find((w) => w.segment === name)

  const coreRows: TiSheetCoreRow[] = [
    { label: 'RATIO', values: perCore((c) => text(c.ratio)) },
    { label: 'Burden (VA)', values: perCore((c) => withUnit(c.burdenVa, 'VA')) },
    { label: 'Accuracy Class', values: perCore((c) => text(c.accuracyClass)) },
    { label: 'ISF', values: perCore((c) => text(c.isf)) },
    { label: 'Min. Knee pt. volt.', values: perCore((c) => withUnit(c.kneePointVoltage, 'V')) },
    { label: 'Max. Rct @ 75\u00b0c', values: perCore((c) => withUnit(c.maxRct, '\u03a9')) },
    { label: 'Max. Exc. C/n.', values: perCore((c) => text(c.maxExcitationCurrent)) },
    { label: 'Core Dimensions', values: perCore((c) => c.elements.map(elementDimensions).join(' + ')) },
    { label: 'Core Material', values: perCore((c) => c.elements.map((e) => e.material).join(' + ')) },
    { label: 'Core weight (Kg)', values: perCore((c) => withUnit(c.coreWeightKg, 'kg')) },
    { label: 'Sec. Total Turns', values: perCore((c) => text(coreTotalTurns(c.windings))) },
    { label: 'Sec. Ter. Marking', values: perCore((c) => text(c.secTerminalMarking)) },
  ]
  for (const name of WINDING_SEGMENTS) {
    coreRows.push({
      label: `Sec. Conductor (${name})`,
      values: perCore((c) =>
        segment(c, name)
          ?.conductors.map((x) => `${x.swg}swg X ${x.quantity}`)
          .join(' + ') ?? '',
      ),
    })
    coreRows.push({ label: `Sec. Turns (${name})`, values: perCore((c) => text(segment(c, name)?.turns)) })
  }
  coreRows.push(
    { label: 'Sec. Copper weight (kg)', values: perCore((c) => withUnit(c.secCopperWeightKg, 'kg')) },
    { label: 'Finished Core Dim. (mm)', values: perCore((c) => text(c.finishedCoreDim)) },
    { label: 'Sec Connection', values: perCore((c) => text(c.secConnection)) },
    { label: 'Wire Length', values: perCore((c) => withUnit(c.wireLengthMm, 'mm')) },
    { label: 'Wire Colour', values: perCore((c) => text(c.wireColour)) },
  )

  const initials = (p: { name: string; initials: string | null } | null) => (p ? (p.initials ?? p.name) : '')

  return {
    title: 'TECHNICAL INSTRUCTION',
    subtitle: 'CURRENT TRANSFORMER',
    header: [
      { label: 'TI no', value: ti.tiNumber },
      { label: 'TI DATE', value: ti.tiDate },
      { label: 'CUSTOMER NAME', value: order.customerName },
      { label: 'CUS. ORDER. NO.', value: order.customerOrderNumber },
      { label: 'CUS. ORDER DATE', value: order.customerOrderDate ?? '' },
      { label: 'Cust. Item No / Part code', value: order.customerPartCode },
      { label: 'W.O. NO.', value: order.woNumber },
      { label: 'PO ITEM NO.', value: order.poItemNumber },
      { label: 'ITEM NO', value: order.itemCode },
      { label: 'CT TYPE', value: order.ctType },
      { label: 'QTY', value: `${order.quantity} NOS` },
      { label: 'Sr. No.', value: order.serialLabel },
    ],
    electrical: [
      { label: 'RATIO', value: ratioText(electrical.primaryRatios, electrical.secondaryRatios) },
      { label: 'RATED VOLTAGE', value: electrical.ratedVoltage },
      { label: 'STC', value: spec.stc },
      { label: 'I.L.', value: spec.bil },
      { label: 'FREQ.', value: spec.frequencyHz === null ? '' : `${num(spec.frequencyHz)}Hz` },
      { label: 'REF. STD.', value: spec.referenceStandard },
    ],
    coreRows,
    footerRows: [
      { label: 'CT final dim', value: spec.dimensions },
      { label: 'GA Drg', value: spec.gaDrawing },
      { label: 'INS CLASS', value: spec.insulationClass },
      { label: 'PRI Turns', value: text(item.primaryTurns) },
      { label: 'PRI Copper', value: item.primaryCopper },
      { label: 'Former', value: item.former },
      { label: 'PRI Length', value: withUnit(item.primaryLengthMm, 'mm') },
      { label: 'PRI Weight', value: withUnit(item.primaryWeightKg, 'kg') },
      { label: 'Sec. Terminal', value: spec.secondaryTerminal },
      { label: 'Total Weight', value: withUnit(item.totalWeightKg, 'kg') },
      { label: 'Ref TI', value: '' },
    ],
    note: ti.note ?? '',
    revision: ti.revision > 0 ? String(ti.revision) : '',
    createdBy: initials(ti.preparedBy),
    checkedBy: initials(ti.checkedBy),
    approvedBy: ti.status === 'checked' ? initials(ti.approver) : '',
    fileName: ti.tiNumber.replace(/[^\w.-]+/g, '-'),
  }
}
