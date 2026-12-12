import 'server-only'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { appSetting, item, technicalInstruction, user, workOrder } from '@/lib/db/schema'
import { emptyCoreSlot, CORE_SLOT_COUNT, type CoreSlot } from '@/lib/items/types'
import { serialLabel as formatSerial } from '@/lib/work-orders/derive'
import { loadSettings } from '@/lib/work-orders/settings'
import { getTi } from './queries'
import { correctionFields, type TiCorrection, type TiData, type TiInput, type TiOrder, type TiResult, type TiRow } from './types'

const fail = (error: string, fieldErrors?: Record<string, string>) => ({ ok: false as const, error, fieldErrors })

type WorkOrderRecord = typeof workOrder.$inferSelect
type ItemRecord = typeof item.$inferSelect

const padCores = (cores: CoreSlot[]): CoreSlot[] =>
  Array.from({ length: CORE_SLOT_COUNT }, (_, i) => ({ ...emptyCoreSlot(), ...(cores[i] ?? {}) }))

function orderFrom(wo: WorkOrderRecord, it: ItemRecord, serialLabel: string): TiOrder {
  return {
    customerName: wo.customer,
    customerOrderNumber: wo.poNumber ?? '',
    customerOrderDate: wo.poDate,
    woNumber: wo.woNumber,
    poItemNumber: wo.poItemNumber ?? '',
    quantity: wo.quantity,
    itemCode: it.itemCode,
    customerPartCode: it.customerPartCode ?? '',
    ctType: it.ctType ?? '',
    serialLabel,
  }
}

/** Copies the item's engineering data so later Item master edits cannot change the TI. */
function snapshotFrom(wo: WorkOrderRecord, it: ItemRecord, serialLabel: string): TiData {
  return {
    order: orderFrom(wo, it, serialLabel),
    electrical: {
      primaryRatios: [...it.primaryRatios],
      secondaryRatios: [...it.secondaryRatios],
      ratedVoltage: it.ratedVoltage ?? '',
    },
    cores: padCores(structuredClone(it.cores)),
    spec: {
      bil: it.bil ?? '',
      frequencyHz: it.frequencyHz,
      stc: it.stc ?? '',
      secondaryTerminal: it.secondaryTerminal ?? '',
      dimensions: it.dimensions ?? '',
      referenceStandard: it.referenceStandard ?? '',
      insulationClass: it.insulationClass ?? '',
      gaDrawing: it.gaDrawing ?? '',
    },
    item: {
      primaryTurns: it.primaryTurns,
      primaryCopper: it.primaryCopper ?? '',
      former: it.former ?? '',
      primaryLengthMm: it.primaryLengthMm,
      primaryWeightKg: it.primaryWeightKg,
      totalWeightKg: it.totalWeightKg,
    },
  }
}

async function serialLabelFor(wo: WorkOrderRecord): Promise<string> {
  if (wo.serialPrefix == null || wo.serialStart == null || wo.serialEnd == null) return ''
  const settings = await loadSettings()
  return formatSerial(settings.serial, wo.serialPrefix, wo.serialStart, wo.serialEnd)
}

/**
 * Creates the TI the moment a Work Order exists, or refreshes the order part of an unchecked TI
 * after the Work Order changed. Engineering data is only copied once, at creation.
 */
export async function syncTiForWorkOrder(workOrderId: number, actorId: string | null): Promise<void> {
  const [row] = await db
    .select({ wo: workOrder, it: item, ti: technicalInstruction })
    .from(workOrder)
    .innerJoin(item, eq(item.id, workOrder.itemId))
    .leftJoin(technicalInstruction, eq(technicalInstruction.workOrderId, workOrder.id))
    .where(eq(workOrder.id, workOrderId))
    .limit(1)
  if (!row) return
  const label = await serialLabelFor(row.wo)

  if (!row.ti) {
    await db
      .insert(technicalInstruction)
      .values({ workOrderId, data: snapshotFrom(row.wo, row.it, label), createdBy: actorId })
      .onConflictDoNothing({ target: technicalInstruction.workOrderId })
    return
  }
  if (row.ti.status === 'checked') return
  await db
    .update(technicalInstruction)
    .set({ data: { ...row.ti.data, order: orderFrom(row.wo, row.it, label) }, updatedAt: new Date() })
    .where(eq(technicalInstruction.id, row.ti.id))
}

/** Creates TIs for Work Orders saved before TIs were generated automatically. */
export async function backfillMissingTis(): Promise<void> {
  const missing = await db
    .select({ id: workOrder.id, createdBy: workOrder.createdBy })
    .from(workOrder)
    .leftJoin(technicalInstruction, eq(technicalInstruction.workOrderId, workOrder.id))
    .where(isNull(technicalInstruction.id))
  for (const row of missing) await syncTiForWorkOrder(row.id, row.createdBy)
}

const MAX_TEXT = 200

const text = (value: unknown, max = MAX_TEXT) => String(value ?? '').trim().slice(0, max)

function validate(input: TiInput): { errors: Record<string, string>; clean: TiInput } {
  const errors: Record<string, string> = {}
  const ratios = (values: unknown, key: 'primaryRatios' | 'secondaryRatios') => {
    const list = Array.isArray(values) ? values.map(Number) : []
    if (list.some((n) => !Number.isFinite(n) || n <= 0)) errors[`electrical.${key}`] = 'Ratios must be positive numbers'
    return list.filter((n) => Number.isFinite(n) && n > 0)
  }
  const frequency = input.spec.frequencyHz
  if (frequency != null && (!Number.isFinite(frequency) || frequency <= 0 || frequency > 1000)) {
    errors['spec.frequencyHz'] = 'Enter a frequency between 1 and 1000 Hz'
  }
  if (String(input.note ?? '').length > 1000) errors.note = 'Notes must be 1000 characters or fewer'

  const num = (v: unknown, path: string, label: string) => {
    if (v == null || v === '') return null
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0) {
      errors[path] = `${label} must be a positive number`
      return null
    }
    return n
  }

  const cores = padCores(Array.isArray(input.cores) ? input.cores : []).map((slot, i): CoreSlot => ({
    ...slot,
    ratio: text(slot.ratio) || null,
    burdenVa: num(slot.burdenVa, `cores.${i}`, `Core ${i + 1} burden`),
    accuracyClass: text(slot.accuracyClass) || null,
    isf: text(slot.isf) || null,
    kneePointVoltage: num(slot.kneePointVoltage, `cores.${i}`, `Core ${i + 1} knee point voltage`),
    maxRct: num(slot.maxRct, `cores.${i}`, `Core ${i + 1} Rct`),
    maxExcitationCurrent: text(slot.maxExcitationCurrent) || null,
    secConnection: text(slot.secConnection) || null,
    wireLengthMm: num(slot.wireLengthMm, `cores.${i}`, `Core ${i + 1} wire length`),
    wireColour: text(slot.wireColour) || null,
  }))

  const clean: TiInput = {
    note: String(input.note ?? '').trim().slice(0, 1000),
    electrical: {
      primaryRatios: ratios(input.electrical?.primaryRatios, 'primaryRatios'),
      secondaryRatios: ratios(input.electrical?.secondaryRatios, 'secondaryRatios'),
      ratedVoltage: text(input.electrical?.ratedVoltage),
    },
    spec: {
      bil: text(input.spec?.bil),
      frequencyHz: frequency == null ? null : Number(frequency),
      stc: text(input.spec?.stc),
      secondaryTerminal: text(input.spec?.secondaryTerminal),
      dimensions: text(input.spec?.dimensions),
      referenceStandard: text(input.spec?.referenceStandard),
      insulationClass: text(input.spec?.insulationClass),
      gaDrawing: text(input.spec?.gaDrawing),
    },
    cores,
  }
  return { errors, clean }
}

/** Required before a TI can go for checking, so reviewers never receive an empty record. */
function completenessErrors(input: TiInput): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!input.electrical.primaryRatios.length) errors['electrical.primaryRatios'] = 'Enter at least one primary ratio'
  if (!input.electrical.secondaryRatios.length) errors['electrical.secondaryRatios'] = 'Enter at least one secondary ratio'
  if (!input.cores.some((c) => c.ratio || c.burdenVa != null || c.accuracyClass)) {
    errors['cores.0'] = 'Fill in at least one core'
  }
  return errors
}

const isLocked = (ti: TiRow) => ti.status === 'checked'

/** Saves edits. `submit` also sends the TI to the checker. */
export async function saveTi(actorId: string, id: number, input: TiInput, submit: boolean): Promise<TiResult<TiRow>> {
  const ti = await getTi(id)
  if (!ti) return fail('This TI no longer exists.')
  if (isLocked(ti)) return fail('This TI is checked and locked. Ask an administrator to reopen it.')

  const { errors, clean } = validate(input)
  const all = submit ? { ...errors, ...completenessErrors(clean) } : errors
  if (Object.keys(all).length) return fail('Please fix the highlighted fields.', all)

  await db
    .update(technicalInstruction)
    .set({
      data: { ...ti.data, electrical: clean.electrical, spec: clean.spec, cores: clean.cores },
      note: clean.note || null,
      status: submit ? 'pending_check' : ti.status,
      corrections: submit ? [] : ti.corrections,
      rejectionNote: submit ? null : ti.rejectionNote,
      ...(submit ? { preparedBy: actorId, preparedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(technicalInstruction.id, id), sql`${technicalInstruction.status} <> 'checked'`))

  const saved = await getTi(id)
  return saved ? { ok: true, data: saved } : fail('Saved, but the TI could not be reloaded.')
}

export async function defaultApprover(): Promise<{ id: string; name: string } | null> {
  const [setting] = await db.select({ value: appSetting.value }).from(appSetting).where(eq(appSetting.key, 'ti.defaultApprover')).limit(1)
  const id = typeof setting?.value === 'string' ? setting.value : null
  if (!id) return null
  const [approver] = await db.select({ id: user.id, name: user.name, active: user.active }).from(user).where(eq(user.id, id)).limit(1)
  return approver?.active ? { id: approver.id, name: approver.name } : null
}

export async function checkTi(actorId: string, id: number): Promise<TiResult<TiRow>> {
  const ti = await getTi(id)
  if (!ti) return fail('This TI no longer exists.')
  if (ti.status === 'checked') return fail('This TI is already checked.')
  if (ti.status === 'rejected') return fail('This TI was rejected and is waiting for corrections.')
  if (ti.createdById === actorId || ti.preparedBy?.id === actorId) {
    return fail('You prepared this TI, so someone else must check it.')
  }
  const approver = await defaultApprover()
  if (!approver) return fail('No default approver is configured. Ask an administrator to set one in Settings before checking.')

  await db.transaction(async (tx) => {
    await tx
      .update(technicalInstruction)
      .set({ status: 'checked', checkedBy: actorId, checkedAt: new Date(), approverId: approver.id, corrections: [], rejectionNote: null, updatedAt: new Date() })
      .where(eq(technicalInstruction.id, id))
    await tx.update(workOrder).set({ tiChecked: true }).where(eq(workOrder.id, ti.workOrderId))
  })
  const saved = await getTi(id)
  return saved ? { ok: true, data: saved } : fail('Checked, but the TI could not be reloaded.')
}

export async function rejectTi(actorId: string, id: number, corrections: TiCorrection[], note: string): Promise<TiResult<TiRow>> {
  const ti = await getTi(id)
  if (!ti) return fail('This TI no longer exists.')
  if (ti.status !== 'pending_check') return fail('Only TIs pending check can be rejected.')
  if (ti.createdById === actorId || ti.preparedBy?.id === actorId) {
    return fail('You prepared this TI, so someone else must review it.')
  }
  const allowed = new Set(correctionFields.map((f) => f.value))
  const clean = corrections
    .map((c) => {
      const suggested = text(c.suggested, 120)
      return { field: String(c.field), message: text(c.message, 300), ...(suggested ? { suggested } : {}) }
    })
    .filter((c) => allowed.has(c.field) && c.message)
  const general = text(note, 500)
  if (!clean.length && !general) return fail('Add at least one correction or a note explaining the rejection.')

  await db
    .update(technicalInstruction)
    .set({ status: 'rejected', corrections: clean, rejectionNote: general || null, updatedAt: new Date() })
    .where(eq(technicalInstruction.id, id))
  const saved = await getTi(id)
  return saved ? { ok: true, data: saved } : fail('Rejected, but the TI could not be reloaded.')
}

export async function reopenTi(actorId: string, id: number, reason: string): Promise<TiResult<TiRow>> {
  const ti = await getTi(id)
  if (!ti) return fail('This TI no longer exists.')
  if (ti.status !== 'checked') return fail('Only checked TIs can be reopened.')
  const why = text(reason, 300)
  if (!why) return fail('Enter a reason for reopening this TI.')

  await db.transaction(async (tx) => {
    await tx
      .update(technicalInstruction)
      .set({
        status: 'pending_check',
        revision: ti.revision + 1,
        revisionNote: why,
        checkedBy: null,
        checkedAt: null,
        approverId: null,
        reopenedBy: actorId,
        updatedAt: new Date(),
      })
      .where(eq(technicalInstruction.id, id))
    await tx.update(workOrder).set({ tiChecked: false }).where(eq(workOrder.id, ti.workOrderId))
  })
  const saved = await getTi(id)
  return saved ? { ok: true, data: saved } : fail('Reopened, but the TI could not be reloaded.')
}

export type ApproverCandidate = { id: string; name: string; role: string }

export async function listApproverCandidates(): Promise<ApproverCandidate[]> {
  const rows = await db.select({ id: user.id, name: user.name, role: user.role, active: user.active }).from(user).orderBy(user.name)
  return rows.filter((r) => r.active && (r.role === 'checker' || r.role === 'admin')).map(({ id, name, role }) => ({ id, name, role: role ?? 'checker' }))
}

export async function setDefaultApprover(userId: string): Promise<TiResult> {
  const candidates = await listApproverCandidates()
  if (!candidates.some((c) => c.id === userId)) return fail('Choose an active checker or administrator.')
  await db
    .insert(appSetting)
    .values({ key: 'ti.defaultApprover', value: userId })
    .onConflictDoUpdate({ target: appSetting.key, set: { value: userId, updatedAt: new Date() } })
  return { ok: true }
}
