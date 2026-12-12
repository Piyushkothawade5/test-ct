import 'server-only'
import { eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { tiCounter, workOrder } from '@/lib/db/schema'
import { syncTiForWorkOrder } from '@/lib/ti/service'
import { buildSpecification, fiscalYearStart, formatTiNumber, resolveSerial, serialLabel, serialPrefix } from './derive'
import { findItemByCode, getWorkOrder } from './queries'
import { loadSettings, SettingsError, type WorkOrderSettings } from './settings'
import { CELL_FIELDS, fieldLabels, TRACEABILITY_FIELDS, type CellField, type DerivedPreview, type WorkOrderInput, type WorkOrderRow } from './types'

export type ServiceResult<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> }

const MAX_TEXT = 120
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

type Clean = {
  itemCode: string
  woNumber: string
  customer: string
  poNumber: string | null
  poDate: string | null
  poItemNumber: string | null
  quantity: number
  specificationNote: string | null
  serialStart: number | null
}

function validate(input: WorkOrderInput, settings: WorkOrderSettings): { errors: Record<string, string>; clean: Clean | null } {
  const errors: Record<string, string> = {}
  const text = (key: 'itemCode' | 'woNumber' | 'customer' | 'poNumber' | 'poItemNumber', max = MAX_TEXT) => {
    const value = (input[key] ?? '').toString().trim()
    if (value.length > max) errors[key] = `${fieldLabels[key]} must be ${max} characters or fewer`
    return value
  }
  const itemCode = text('itemCode')
  const woNumber = text('woNumber')
  const customer = text('customer')
  const poNumber = text('poNumber')
  const poItemNumber = text('poItemNumber')
  const poDate = (input.poDate ?? '').trim()
  const note = (input.specificationNote ?? '').trim()

  if (poDate && (!DATE_PATTERN.test(poDate) || Number.isNaN(Date.parse(poDate)))) errors.poDate = 'Enter a valid date'
  if (note.length > 500) errors.specificationNote = 'Specification note must be 500 characters or fewer'

  const quantity = input.quantity
  if (quantity != null && (!Number.isInteger(quantity) || quantity < 1 || quantity > 1_000_000)) {
    errors.quantity = 'Quantity must be a whole number between 1 and 1,000,000'
  }
  const serialStart = input.serialStart
  if (serialStart != null && (!Number.isInteger(serialStart) || serialStart < 1 || serialStart > 99_999_999)) {
    errors.serialStart = 'Serial start must be a positive whole number'
  }

  const values: Record<string, unknown> = { itemCode, woNumber, customer, poNumber, poDate, poItemNumber, quantity }
  for (const key of new Set(['itemCode', ...settings.required])) {
    const value = values[key]
    if ((value === '' || value == null) && !errors[key]) {
      errors[key] = `${fieldLabels[key as keyof WorkOrderInput] ?? key} is required`
    }
  }
  if (!woNumber && !errors.woNumber) errors.woNumber = 'Work Order Number is required'
  if (!customer && !errors.customer) errors.customer = 'Customer is required'
  if (quantity == null && !errors.quantity) errors.quantity = 'Quantity is required'

  if (Object.keys(errors).length) return { errors, clean: null }
  return {
    errors,
    clean: {
      itemCode,
      woNumber,
      customer,
      poNumber: poNumber || null,
      poDate: poDate || null,
      poItemNumber: poItemNumber || null,
      quantity: quantity as number,
      specificationNote: note || null,
      serialStart: serialStart ?? null,
    },
  }
}

const fail = (error: string, fieldErrors?: Record<string, string>) => ({ ok: false as const, error, fieldErrors })

function isUniqueViolation(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } }
  return (e?.code ?? e?.cause?.code) === '23505'
}

/** Builds the editable input for an existing row, as the form and grid see it. */
export function rowToInput(row: WorkOrderRow): WorkOrderInput {
  return {
    itemCode: row.itemCode,
    woNumber: row.woNumber,
    customer: row.customer,
    poNumber: row.poNumber ?? '',
    poDate: row.poDate ?? '',
    poItemNumber: row.poItemNumber ?? '',
    quantity: row.quantity,
    specificationNote: row.specificationNote ?? '',
    serialStart: row.serialManual ? row.serialStart : null,
  }
}

export async function saveWorkOrder(userId: string, input: WorkOrderInput, existingId?: number): Promise<ServiceResult<WorkOrderRow>> {
  try {
    const settings = await loadSettings()
    const { errors, clean } = validate(input, settings)
    if (!clean) return fail('Please fix the highlighted fields.', errors)

    const record = await findItemByCode(clean.itemCode)
    if (!record) return fail('Please fix the highlighted fields.', { itemCode: 'Select a valid item from the Item master' })

    const existing = existingId ? await getWorkOrder(existingId) : null
    if (existingId && !existing) return fail('This Work Order no longer exists.')

    if (existing?.tiChecked) {
      const before = rowToInput(existing)
      const locked = (Object.keys(before) as (keyof WorkOrderInput)[]).filter(
        (key) => !TRACEABILITY_FIELDS.includes(key as CellField) && String(before[key] ?? '') !== String(input[key] ?? '').trim(),
      )
      if (locked.length) {
        return fail('This Work Order is linked to a checked TI, so only specification and serial details can change.', {
          [locked[0]]: 'Read-only while the TI is checked',
        })
      }
    }

    const fy = fiscalYearStart(new Date(), settings.ti.fiscalYearStartMonth)
    // An existing record keeps the prefix (and fiscal year) it was numbered under unless its CT type changed.
    const prefix =
      existing?.serialPrefix && existing.ctType === record.ctType
        ? existing.serialPrefix
        : serialPrefix(settings.serial, record.ctType, fy)

    const saved = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${prefix}))`)
      const serial = await resolveSerial(tx, {
        prefix,
        quantity: clean.quantity,
        excludeId: existingId,
        current: existing
          ? { prefix: existing.serialPrefix, start: existing.serialStart, manual: false }
          : null,
        requestedStart: clean.serialStart,
      })

      const fields = {
        itemId: record.id,
        woNumber: clean.woNumber,
        customer: clean.customer,
        poNumber: clean.poNumber,
        poDate: clean.poDate,
        poItemNumber: clean.poItemNumber,
        quantity: clean.quantity,
        specificationNote: clean.specificationNote,
        serialPrefix: serial.prefix,
        serialStart: serial.start,
        serialEnd: serial.end,
        serialManual: serial.manual,
        updatedBy: userId,
        updatedAt: new Date(),
      }

      if (existingId) {
        await tx.update(workOrder).set(fields).where(eq(workOrder.id, existingId))
        return existingId
      }

      const [counter] = await tx
        .insert(tiCounter)
        .values({ fyStart: fy, lastSeq: 1 })
        .onConflictDoUpdate({ target: tiCounter.fyStart, set: { lastSeq: sql`${tiCounter.lastSeq} + 1` } })
        .returning({ seq: tiCounter.lastSeq })
      const [created] = await tx
        .insert(workOrder)
        .values({
          ...fields,
          tiNumber: formatTiNumber(settings.ti, fy, counter.seq),
          tiYear: fy,
          tiSeq: counter.seq,
          createdBy: userId,
        })
        .returning({ id: workOrder.id })
      return created.id
    })

    // The TI is created with the Work Order. A failure here is repaired by the register's backfill.
    await syncTiForWorkOrder(saved, userId).catch((error) => console.error('[work-orders] TI sync failed', error))

    const row = await getWorkOrder(saved)
    return row ? { ok: true, data: row } : fail('Saved, but the record could not be reloaded.')
  } catch (error) {
    if (error instanceof SettingsError) return fail(error.message, /serial/i.test(error.message) ? { serialStart: error.message } : undefined)
    if (isUniqueViolation(error)) return fail('Another user saved at the same time. Please try again.')
    console.error('[work-orders] save failed', error)
    return fail('Could not save the Work Order. Please try again.')
  }
}

export async function updateCell(userId: string, id: number, field: CellField, value: string | number | null): Promise<ServiceResult<WorkOrderRow>> {
  if (!CELL_FIELDS.includes(field)) return fail('This field cannot be edited.')
  const existing = await getWorkOrder(id)
  if (!existing) return fail('This Work Order no longer exists.')
  if (existing.tiChecked && !TRACEABILITY_FIELDS.includes(field)) {
    return fail('Read-only while the linked TI is checked.')
  }

  const input = rowToInput(existing)
  if (field === 'quantity' || field === 'serialStart') {
    const n = value === '' || value == null ? null : Number(value)
    ;(input as Record<string, unknown>)[field] = n != null && Number.isFinite(n) ? n : NaN
    if (Number.isNaN(input[field] as number)) return fail(`${fieldLabels[field]} must be a number.`)
  } else {
    ;(input as Record<string, unknown>)[field] = value == null ? '' : String(value)
  }
  return saveWorkOrder(userId, input, id)
}

export async function previewDerived(input: {
  itemCode: string
  quantity: number | null
  serialStart: number | null
  excludeId?: number
}): Promise<ServiceResult<DerivedPreview>> {
  try {
    const settings = await loadSettings()
    const record = await findItemByCode(input.itemCode.trim())
    if (!record) return fail('Item not found', { itemCode: 'Select a valid item from the Item master' })

    const base: DerivedPreview = {
      itemId: record.id,
      itemCode: record.itemCode,
      ctType: record.ctType,
      customerPartCode: record.customerPartCode,
      defaultCustomer: record.defaultCustomer,
      specification: buildSpecification(record, settings.specification),
      serialLabel: null,
      serialStart: null,
      serialEnd: null,
      serialManual: false,
      serialError: null,
    }
    if (!input.quantity || input.quantity < 1) return { ok: true, data: base }

    try {
      const fy = fiscalYearStart(new Date(), settings.ti.fiscalYearStartMonth)
      const prefix = serialPrefix(settings.serial, record.ctType, fy)
      const serial = await resolveSerial(db, {
        prefix,
        quantity: input.quantity,
        excludeId: input.excludeId,
        requestedStart: input.serialStart,
      })
      return {
        ok: true,
        data: {
          ...base,
          serialLabel: serialLabel(settings.serial, prefix, serial.start, serial.end),
          serialStart: serial.start,
          serialEnd: serial.end,
          serialManual: serial.manual,
        },
      }
    } catch (error) {
      if (error instanceof SettingsError) return { ok: true, data: { ...base, serialError: error.message } }
      throw error
    }
  } catch (error) {
    if (error instanceof SettingsError) return fail(error.message)
    console.error('[work-orders] preview failed', error)
    return fail('Could not load item details.')
  }
}
