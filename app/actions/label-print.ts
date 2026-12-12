'use server'

import { headers } from 'next/headers'
import { and, eq, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { labelPrint, labelSerial, user } from '@/lib/db/schema'
import { findLink, toRole } from '@/lib/nav'
import { getTi } from '@/lib/ti/queries'
import { getLabelTemplate, sourceFromTi } from '@/lib/labels/queries'
import { labelValues, rowCountFor } from '@/lib/labels/rows'
import { renderLabelPdf } from '@/lib/labels/pdf'
import { nthSerial } from '@/lib/labels/serials'

const input = z.object({
  tiId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(500),
  drg: z.string().max(60).default(''),
  printerName: z.string().max(200).nullable(),
})

export type PrepareResult = { ok: true; printId: number; serials: string[]; pdfBase64: string } | { ok: false; error: string }

async function requireLabelUser() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return null
  const [record] = await db.select({ role: user.role, active: user.active }).from(user).where(eq(user.id, session.user.id)).limit(1)
  if (!record?.active || !findLink('/labels')?.roles.includes(toRole(record.role))) return null
  return session.user.id
}

/** Reserves the next serial numbers and builds the PDF. Nothing counts as printed until the printer confirms. */
export async function prepareLabelPrintAction(raw: unknown): Promise<PrepareResult> {
  const userId = await requireLabelUser()
  if (!userId) return { ok: false, error: 'You do not have access to print labels.' }
  const parsed = input.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'Enter a quantity between 1 and 500.' }
  const { tiId, quantity, drg, printerName } = parsed.data

  const ti = await getTi(tiId)
  if (!ti) return { ok: false, error: 'This TI was not found.' }
  if (ti.status !== 'checked') return { ok: false, error: 'Labels can be printed only after the TI is checked.' }

  const source = sourceFromTi(ti)
  const template = await getLabelTemplate(ti.data.order.itemCode, rowCountFor(source))
  if (template.isDefault || template.id === null) return { ok: false, error: 'Save a label template for this item first.' }
  if (!template.requiresLabel) return { ok: false, error: 'This item is marked as not needing a label.' }

  const limit = ti.data.order.quantity
  const reserved = await db.transaction(async (tx): Promise<{ error: string } | { printId: number; serials: string[] }> => {
    await tx.execute(sql`select pg_advisory_xact_lock(${tiId})`)
    const [{ count }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(labelSerial)
      .where(and(eq(labelSerial.tiId, tiId), ne(labelSerial.status, 'failed')))
    if (count + quantity > limit) return { error: `Only ${Math.max(0, limit - count)} serial numbers are left on this TI (quantity ${limit}).` }

    const serials = Array.from({ length: quantity }, (_, i) => nthSerial(source.firstSerial, count + i))
    const [print] = await tx
      .insert(labelPrint)
      .values({ tiId, templateId: template.id, quantity, printerName, createdBy: userId })
      .returning({ id: labelPrint.id })
    await tx.insert(labelSerial).values(serials.map((serial) => ({ tiId, printId: print.id, serial })))
    return { printId: print.id, serials }
  })
  if ('error' in reserved) return { ok: false, error: reserved.error }

  try {
    const pages = reserved.serials.map((serial) => ({ ...labelValues(source, serial), drg: drg.trim() }))
    const pdf = await renderLabelPdf(
      { widthMm: template.widthMm, heightMm: template.heightMm, elements: template.elements, barcodeValue: template.barcodeValue, showBarcode: template.requiresBarcode },
      pages,
    )
    return { ok: true, printId: reserved.printId, serials: reserved.serials, pdfBase64: Buffer.from(pdf).toString('base64') }
  } catch (error) {
    await finishPrint(reserved.printId, false, error instanceof Error ? error.message : 'Could not build the label PDF.')
    return { ok: false, error: 'Could not build the label PDF.' }
  }
}

async function finishPrint(printId: number, printed: boolean, error?: string) {
  await db.transaction(async (tx) => {
    const [print] = await tx.select({ status: labelPrint.status }).from(labelPrint).where(eq(labelPrint.id, printId)).limit(1)
    if (!print || print.status !== 'reserved') return
    await tx
      .update(labelPrint)
      .set({ status: printed ? 'printed' : 'failed', error: printed ? null : (error ?? 'Printing failed').slice(0, 500), completedAt: new Date() })
      .where(eq(labelPrint.id, printId))
    if (printed) {
      await tx
        .update(labelSerial)
        .set({ status: 'printed', printCount: 1, printedAt: new Date() })
        .where(eq(labelSerial.printId, printId))
    } else {
      // Release the serial numbers so the next print reuses them.
      await tx.delete(labelSerial).where(eq(labelSerial.printId, printId))
    }
  })
}

export async function completeLabelPrintAction(printId: number, printed: boolean, error?: string): Promise<{ ok: boolean }> {
  const userId = await requireLabelUser()
  if (!userId || !Number.isInteger(printId)) return { ok: false }
  const [print] = await db.select({ createdBy: labelPrint.createdBy }).from(labelPrint).where(eq(labelPrint.id, printId)).limit(1)
  if (!print || print.createdBy !== userId) return { ok: false }
  await finishPrint(printId, printed, error)
  return { ok: true }
}
