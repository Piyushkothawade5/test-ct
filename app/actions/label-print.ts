'use server'

import { and, asc, eq, inArray, lt, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/lib/db'
import { labelPrint, labelSerial, labelUnlockRequest, user } from '@/lib/db/schema'
import { getTi } from '@/lib/ti/queries'
import { getLabelTemplate, sourceFromTi } from '@/lib/labels/queries'
import { labelValues, rowCountFor } from '@/lib/labels/rows'
import { renderLabelPdf } from '@/lib/labels/pdf'
import { nthSerial } from '@/lib/labels/serials'
import { getLabelAdmin, getLabelUser } from '@/lib/labels/access'
import { notify } from '@/lib/notifications'

const STALE_RESERVATION_MINUTES = 15

export type PrepareResult =
  | { ok: true; printId: number; serials: string[]; copies: number; widthMm: number; heightMm: number; pdfBase64: string }
  | { ok: false; error: string }

/**
 * Next.js hides a thrown server-action error in production ("Minified React error #441"),
 * which leaves the print page with no way to say what went wrong. Wrapping the action turns
 * the throw into a normal { ok: false } result carrying the real reason.
 */
function describe(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const e = error as { message?: string; code?: string; detail?: string; constraint?: string; table?: string }
    const parts = [e.message, e.detail, e.constraint && `constraint ${e.constraint}`, e.table && `table ${e.table}`, e.code && `code ${e.code}`]
    const text = parts.filter(Boolean).join(' — ')
    if (text) return text
  }
  return String(error)
}

async function guarded(label: string, run: () => Promise<PrepareResult>): Promise<PrepareResult> {
  try {
    return await run()
  } catch (error) {
    console.error(`[label-print] ${label} failed`, error)
    return { ok: false, error: `${label}: ${describe(error)}` }
  }
}

const newPrintInput = z.object({
  tiId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(500),
  copies: z.number().int().min(1).max(10),
  drg: z.string().max(60).default(''),
  printerName: z.string().max(200).nullable(),
})

async function loadPrintable(tiId: number) {
  const ti = await getTi(tiId)
  if (!ti) return { error: 'This TI was not found.' } as const
  if (ti.status !== 'checked') return { error: 'Labels can be printed only after the TI is checked.' } as const
  const source = sourceFromTi(ti)
  const template = await getLabelTemplate(ti.data.order.itemCode, rowCountFor(source))
  if (template.isDefault || template.id === null) return { error: 'Save a label template for this item first.' } as const
  if (!template.requiresLabel) return { error: 'This item is marked as not needing a label.' } as const
  return { ti, source, template, templateId: template.id } as const
}

type Printable = Exclude<Awaited<ReturnType<typeof loadPrintable>>, { error: string }>

/** Each serial is repeated `copies` times in a row: 1, 1, 2, 2, 3, 3. */
async function buildPdf({ source, template }: Printable, serials: string[], copies: number, drg: string) {
  const pages = serials.flatMap((serial) => Array.from({ length: copies }, () => ({ ...labelValues(source, serial), drg: drg.trim() })))
  const pdf = await renderLabelPdf(
    { widthMm: template.widthMm, heightMm: template.heightMm, elements: template.elements, barcodeValue: template.barcodeValue, showBarcode: template.requiresBarcode },
    pages,
  )
  return Buffer.from(pdf).toString('base64')
}

/** Releases reservations left behind when a browser closed before the printer answered. */
async function releaseStaleReservations(tiId: number) {
  const cutoff = new Date(Date.now() - STALE_RESERVATION_MINUTES * 60_000)
  const stale = await db
    .select({ id: labelPrint.id })
    .from(labelPrint)
    .where(and(eq(labelPrint.tiId, tiId), eq(labelPrint.status, 'reserved'), lt(labelPrint.createdAt, cutoff)))
  for (const { id } of stale) await finishPrint(id, false, 'No answer from the printer; reservation released.')
}

/** Reserves the next serial numbers and builds the PDF. Nothing counts as printed until the printer confirms. */
export async function prepareLabelPrintAction(raw: unknown): Promise<PrepareResult> {
  return guarded('Preparing the labels', () => prepareLabelPrintImpl(raw))
}

async function prepareLabelPrintImpl(raw: unknown): Promise<PrepareResult> {
  const actor = await getLabelUser()
  if (!actor) return { ok: false, error: 'You do not have access to print labels.' }
  const parsed = newPrintInput.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'Enter a quantity between 1 and 500 and 1 to 10 copies.' }
  const { tiId, quantity, copies, drg, printerName } = parsed.data

  const printable = await loadPrintable(tiId)
  if ('error' in printable) return { ok: false, error: printable.error ?? 'This TI cannot be printed.' }
  await releaseStaleReservations(tiId)

  const limit = printable.ti.data.order.quantity
  const reserved = await db.transaction(async (tx): Promise<{ error: string } | { printId: number; serials: string[] }> => {
    await tx.execute(sql`select pg_advisory_xact_lock(${tiId})`)
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(labelSerial)
      .where(and(eq(labelSerial.tiId, tiId), ne(labelSerial.status, 'failed')))
    if (count >= limit) return { error: `All ${limit} serial numbers on this TI are printed. Request an unlock from an administrator to reprint.` }
    if (count + quantity > limit) return { error: `Only ${limit - count} serial numbers are left on this TI (quantity ${limit}).` }

    const serials = Array.from({ length: quantity }, (_, i) => nthSerial(printable.source.firstSerial, count + i))
    const [print] = await tx
      .insert(labelPrint)
      .values({ tiId, templateId: printable.templateId, quantity, copies, kind: 'new', printerName, createdBy: actor.userId })
      .returning({ id: labelPrint.id })
    await tx.insert(labelSerial).values(serials.map((serial) => ({ tiId, printId: print.id, serial })))
    return { printId: print.id, serials }
  })
  if ('error' in reserved) return { ok: false, error: reserved.error }

  try {
    const pdfBase64 = await buildPdf(printable, reserved.serials, copies, drg)
    return { ok: true, printId: reserved.printId, serials: reserved.serials, copies, widthMm: printable.template.widthMm, heightMm: printable.template.heightMm, pdfBase64 }
  } catch (error) {
    await finishPrint(reserved.printId, false, error instanceof Error ? error.message : 'Could not build the label PDF.')
    return { ok: false, error: 'Could not build the label PDF.' }
  }
}

const reprintInput = z.object({
  unlockId: z.number().int().positive(),
  drg: z.string().max(60).default(''),
  printerName: z.string().max(200).nullable(),
})

/** Prints an admin-approved range of serials that were already printed once. */
export async function prepareReprintAction(raw: unknown): Promise<PrepareResult> {
  return guarded('Preparing the reprint', () => prepareReprintImpl(raw))
}

async function prepareReprintImpl(raw: unknown): Promise<PrepareResult> {
  const actor = await getLabelUser()
  if (!actor) return { ok: false, error: 'You do not have access to print labels.' }
  const parsed = reprintInput.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'Invalid reprint request.' }
  const { unlockId, drg, printerName } = parsed.data

  const [request] = await db.select().from(labelUnlockRequest).where(eq(labelUnlockRequest.id, unlockId)).limit(1)
  if (!request || request.status !== 'approved') return { ok: false, error: 'This unlock is not approved or was already used.' }
  if (request.requestedBy !== actor.userId && actor.role !== 'admin') return { ok: false, error: 'Only the person who asked for this unlock can use it.' }

  const printable = await loadPrintable(request.tiId)
  if ('error' in printable) return { ok: false, error: printable.error ?? 'This TI cannot be printed.' }
  await releaseStaleReservations(request.tiId)

  const serials = await serialsInRange(request.tiId, request.fromSerial, request.toSerial)
  if (serials.length !== request.serialCount) return { ok: false, error: 'The approved serial range no longer matches the printed serials.' }

  const created = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${request.tiId})`)
    const [busy] = await tx
      .select({ id: labelPrint.id })
      .from(labelPrint)
      .where(and(eq(labelPrint.unlockId, unlockId), eq(labelPrint.status, 'reserved')))
      .limit(1)
    if (busy) return null
    const [print] = await tx
      .insert(labelPrint)
      .values({
        tiId: request.tiId,
        templateId: printable.templateId,
        quantity: serials.length,
        copies: request.copies,
        kind: 'reprint',
        unlockId,
        printerName,
        createdBy: actor.userId,
      })
      .returning({ id: labelPrint.id })
    return print.id
  })
  if (created === null) return { ok: false, error: 'This reprint is already being printed.' }

  try {
    const pdfBase64 = await buildPdf(printable, serials, request.copies, drg)
    return { ok: true, printId: created, serials, copies: request.copies, widthMm: printable.template.widthMm, heightMm: printable.template.heightMm, pdfBase64 }
  } catch (error) {
    await finishPrint(created, false, error instanceof Error ? error.message : 'Could not build the label PDF.')
    return { ok: false, error: 'Could not build the label PDF.' }
  }
}

/** Printed serials of a TI, in print order, from `from` to `to` inclusive. */
async function serialsInRange(tiId: number, from: string, to: string): Promise<string[]> {
  const rows = await db
    .select({ serial: labelSerial.serial })
    .from(labelSerial)
    .where(and(eq(labelSerial.tiId, tiId), eq(labelSerial.status, 'printed')))
    .orderBy(asc(labelSerial.id))
  const list = rows.map((r) => r.serial)
  const start = list.indexOf(from)
  const end = list.indexOf(to)
  if (start < 0 || end < start) return []
  return list.slice(start, end + 1)
}

async function finishPrint(printId: number, printed: boolean, error?: string) {
  await db.transaction(async (tx) => {
    const [print] = await tx
      .select({ status: labelPrint.status, kind: labelPrint.kind, copies: labelPrint.copies, unlockId: labelPrint.unlockId, tiId: labelPrint.tiId })
      .from(labelPrint)
      .where(eq(labelPrint.id, printId))
      .limit(1)
    if (!print || print.status !== 'reserved') return
    await tx
      .update(labelPrint)
      .set({ status: printed ? 'printed' : 'failed', error: printed ? null : (error ?? 'Printing failed').slice(0, 500), completedAt: new Date() })
      .where(eq(labelPrint.id, printId))

    if (print.kind === 'reprint') {
      if (!printed || print.unlockId === null) return
      const [request] = await tx.select().from(labelUnlockRequest).where(eq(labelUnlockRequest.id, print.unlockId)).limit(1)
      if (!request) return
      const rows = await tx
        .select({ id: labelSerial.id, serial: labelSerial.serial })
        .from(labelSerial)
        .where(and(eq(labelSerial.tiId, print.tiId), eq(labelSerial.status, 'printed')))
        .orderBy(asc(labelSerial.id))
      const start = rows.findIndex((r) => r.serial === request.fromSerial)
      const end = rows.findIndex((r) => r.serial === request.toSerial)
      const ids = start >= 0 && end >= start ? rows.slice(start, end + 1).map((r) => r.id) : []
      if (ids.length) {
        await tx
          .update(labelSerial)
          .set({ printCount: sql`${labelSerial.printCount} + ${print.copies}`, printedAt: new Date() })
          .where(inArray(labelSerial.id, ids))
      }
      await tx.update(labelUnlockRequest).set({ status: 'used', usedAt: new Date() }).where(eq(labelUnlockRequest.id, request.id))
      return
    }

    if (printed) {
      await tx.update(labelSerial).set({ status: 'printed', printCount: print.copies, printedAt: new Date() }).where(eq(labelSerial.printId, printId))
    } else {
      // Release the serial numbers so the next print reuses them.
      await tx.delete(labelSerial).where(eq(labelSerial.printId, printId))
    }
  })
}

export async function completeLabelPrintAction(printId: number, printed: boolean, error?: string): Promise<{ ok: boolean }> {
  // Never throws: this runs after the printer already has the job, so a bookkeeping
  // failure here must not be reported to the user as a failed print.
  try {
    const actor = await getLabelUser()
    if (!actor || !Number.isInteger(printId)) return { ok: false }
    const [print] = await db.select({ createdBy: labelPrint.createdBy }).from(labelPrint).where(eq(labelPrint.id, printId)).limit(1)
    if (!print || print.createdBy !== actor.userId) return { ok: false }
    await finishPrint(printId, printed, typeof error === 'string' ? error : undefined)
    return { ok: true }
  } catch (bookkeepingError) {
    console.error('[label-print] recording the print failed', bookkeepingError)
    return { ok: false }
  }
}

const unlockInput = z.object({
  tiId: z.number().int().positive(),
  fromSerial: z.string().min(1).max(80),
  toSerial: z.string().min(1).max(80),
  copies: z.number().int().min(1).max(10),
  reason: z.string().trim().min(5, 'Give a reason of at least 5 characters.').max(500),
})

export type ActionResult = { ok: true } | { ok: false; error: string }

/** Asks an administrator to allow a reprint of already printed serials. */
export async function requestLabelUnlockAction(raw: unknown): Promise<ActionResult> {
  const actor = await getLabelUser()
  if (!actor) return { ok: false, error: 'You do not have access to print labels.' }
  const parsed = unlockInput.safeParse(raw)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Check the request.' }
  const { tiId, fromSerial, toSerial, copies, reason } = parsed.data

  const ti = await getTi(tiId)
  if (!ti || ti.status !== 'checked') return { ok: false, error: 'This TI is not available for printing.' }
  const serials = await serialsInRange(tiId, fromSerial, toSerial)
  if (!serials.length) return { ok: false, error: 'Choose a range of serials that are already printed, first to last.' }

  try {
    await db.insert(labelUnlockRequest).values({ tiId, fromSerial, toSerial, serialCount: serials.length, copies, reason, requestedBy: actor.userId })
  } catch {
    return { ok: false, error: 'This TI already has an open unlock request.' }
  }

  const admins = await db.select({ id: user.id }).from(user).where(and(eq(user.role, 'admin'), eq(user.active, true)))
  await Promise.all(
    admins.map((admin) =>
      notify(admin.id, {
        title: `Label unlock requested for ${ti.tiNumber}`,
        body: `${actor.name} asks to reprint ${fromSerial} to ${toSerial} (${serials.length} serials × ${copies}). Reason: ${reason}`,
        href: '/labels/unlock-requests',
      }),
    ),
  )
  return { ok: true }
}

/** Withdraws the requester's own pending unlock request. */
export async function cancelLabelUnlockAction(id: number): Promise<ActionResult> {
  const actor = await getLabelUser()
  if (!actor || !Number.isInteger(id)) return { ok: false, error: 'You do not have access.' }
  const updated = await db
    .update(labelUnlockRequest)
    .set({ status: 'rejected', decisionNote: 'Withdrawn by requester', decidedBy: actor.userId, decidedAt: new Date() })
    .where(and(eq(labelUnlockRequest.id, id), eq(labelUnlockRequest.requestedBy, actor.userId), inArray(labelUnlockRequest.status, ['pending', 'approved'])))
    .returning({ id: labelUnlockRequest.id })
  return updated.length ? { ok: true } : { ok: false, error: 'This request can no longer be withdrawn.' }
}

const decisionInput = z.object({
  id: z.number().int().positive(),
  approve: z.boolean(),
  note: z.string().trim().max(500).default(''),
})

export async function decideLabelUnlockAction(raw: unknown): Promise<ActionResult> {
  const admin = await getLabelAdmin()
  if (!admin) return { ok: false, error: 'Only administrators can decide unlock requests.' }
  const parsed = decisionInput.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'Invalid decision.' }
  const { id, approve, note } = parsed.data
  if (!approve && !note) return { ok: false, error: 'Give a reason for rejecting.' }

  const [updated] = await db
    .update(labelUnlockRequest)
    .set({ status: approve ? 'approved' : 'rejected', decidedBy: admin.userId, decisionNote: note || null, decidedAt: new Date() })
    .where(and(eq(labelUnlockRequest.id, id), eq(labelUnlockRequest.status, 'pending')))
    .returning()
  if (!updated) return { ok: false, error: 'This request was already decided.' }

  if (updated.requestedBy) {
    const ti = await getTi(updated.tiId)
    await notify(updated.requestedBy, {
      title: `Label unlock ${approve ? 'approved' : 'rejected'}${ti ? ` for ${ti.tiNumber}` : ''}`,
      body: approve ? `You can reprint ${updated.fromSerial} to ${updated.toSerial} once.` : `Reason: ${note}`,
      href: `/label-print?ti=${updated.tiId}`,
    })
  }
  return { ok: true }
}
