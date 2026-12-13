import 'server-only'
import { and, eq, lte, gte, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { item, workOrder } from '@/lib/db/schema'
import { ratioLabel } from '@/lib/items/format'
import { SettingsError, type SerialRule, type SpecField, type TiNumbering } from './settings'

type Db = Pick<typeof db, 'select' | 'execute'>
export type ItemRecordRow = typeof item.$inferSelect

export const pad = (n: number, width: number) => String(n).padStart(width, '0')

export function fiscalYearStart(date: Date, startMonth: number): number {
  return date.getMonth() + 1 >= startMonth ? date.getFullYear() : date.getFullYear() - 1
}

export function formatTiNumber(rule: TiNumbering, fyStart: number, seq: number): string {
  const fy = `${pad(fyStart % 100, 2)}-${pad((fyStart + 1) % 100, 2)}`
  return rule.pattern.replace('{fy}', fy).replace('{seq}', pad(seq, rule.sequencePadding))
}

const specSources: Record<string, (i: ItemRecordRow) => string | null> = {
  ctType: (i) => i.ctType,
  ratio: (i) => ratioLabel(i.primaryRatios, i.secondaryRatios),
  ratedVoltage: (i) => i.ratedVoltage,
  bil: (i) => i.bil,
  frequencyHz: (i) => (i.frequencyHz == null ? null : String(i.frequencyHz)),
  stc: (i) => i.stc,
  referenceStandard: (i) => i.referenceStandard,
  insulationClass: (i) => i.insulationClass,
  customerPartCode: (i) => i.customerPartCode,
}

/** Specification is always generated from the item master, so item data is never copied as free text. */
export function buildSpecification(record: ItemRecordRow, fields: SpecField[]): string {
  return fields
    .flatMap((field) => {
      const value = specSources[field.source]?.(record)
      return value ? [`${field.label}: ${value}${field.suffix ?? ''}`] : []
    })
    .join(' | ')
}

export function serialPrefix(rule: SerialRule, ctType: string | null, fyStart: number, date: Date = new Date()): string {
  const code = ctType ? rule.ctTypeCodes[ctType] : undefined
  if (!code) {
    throw new SettingsError(
      ctType
        ? `No serial code is configured for CT type "${ctType}".`
        : 'This item has no CT type, so a serial range cannot be generated.',
    )
  }
  const yymm = pad(date.getFullYear() % 100, 2) + pad(date.getMonth() + 1, 2)
  return rule.pattern
    .replace('{yymm}', yymm)
    .replace('{code}', code)
    .replace('{yy}', pad(fyStart % 100, 2))
    .replace('{seq}', '')
}

export const serialLabel = (rule: SerialRule, prefix: string, start: number, end: number) => {
  const render = (n: number) => prefix + pad(n, rule.sequencePadding)
  return `${render(start)} – ${render(end)}`
}

export type SerialResult = { prefix: string; start: number; end: number; manual: boolean }

/** Allocates (or validates) a serial range for a prefix, rejecting overlaps with other Work Orders. */
export async function resolveSerial(
  executor: Db,
  params: {
    prefix: string
    quantity: number
    excludeId?: number
    current?: { prefix: string | null; start: number | null; manual: boolean } | null
    requestedStart?: number | null
  },
): Promise<SerialResult> {
  const { prefix, quantity, excludeId, current, requestedStart } = params
  const others = excludeId ? ne(workOrder.id, excludeId) : undefined

  let start: number
  let manual = false
  if (requestedStart != null) {
    start = requestedStart
    manual = true
  } else if (current && current.prefix === prefix && current.start != null) {
    start = current.start
    manual = current.manual
  } else {
    const [{ max }] = await executor
      .select({ max: sql<number | null>`max(${workOrder.serialEnd})` })
      .from(workOrder)
      .where(and(eq(workOrder.serialPrefix, prefix), others))
    start = (max ?? 0) + 1
  }

  const end = start + quantity - 1
  const [clash] = await executor
    .select({ tiNumber: workOrder.tiNumber })
    .from(workOrder)
    .where(
      and(eq(workOrder.serialPrefix, prefix), lte(workOrder.serialStart, end), gte(workOrder.serialEnd, start), others),
    )
    .limit(1)
  if (clash) throw new SettingsError(`That serial range overlaps ${clash.tiNumber}.`)

  return { prefix, start, end, manual }
}
