'use server'

import { headers } from 'next/headers'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { labelTemplate, user } from '@/lib/db/schema'
import { findLink, toRole } from '@/lib/nav'
import { getLabelSource } from '@/lib/labels/queries'
import { rowCountFor } from '@/lib/labels/rows'

const element = z.object({
  id: z.string().min(1).max(60),
  kind: z.enum(['text', 'rect', 'line', 'barcode']),
  x: z.number().min(-50).max(400),
  y: z.number().min(-50).max(400),
  w: z.number().min(0).max(400),
  h: z.number().min(0).max(400),
  text: z.string().max(500).optional(),
  fontSize: z.number().min(2).max(72).optional(),
  bold: z.boolean().optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  stroke: z.number().min(0).max(5).optional(),
})

const input = z.object({
  itemCode: z.string().min(1).max(100),
  widthMm: z.number().min(10).max(300),
  heightMm: z.number().min(10).max(300),
  requiresLabel: z.boolean(),
  requiresBarcode: z.boolean(),
  barcodeValue: z.string().min(1).max(200),
  printerName: z.string().max(200).nullable(),
  elements: z.array(element).max(300),
})

export type SaveLabelTemplateResult = { ok: true; rowCount: number } | { ok: false; error: string }

export async function saveLabelTemplateAction(raw: unknown): Promise<SaveLabelTemplateResult> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user) return { ok: false, error: 'Please sign in again.' }
  const [record] = await db.select({ role: user.role, active: user.active }).from(user).where(eq(user.id, session.user.id)).limit(1)
  if (!record?.active || !findLink('/labels')?.roles.includes(toRole(record.role))) {
    return { ok: false, error: "You don't have permission to edit label templates." }
  }

  const parsed = input.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'The template has invalid values. Check the size and elements.' }
  const data = parsed.data

  // The layout number is always decided by the Item master, never by the browser.
  const source = await getLabelSource(data.itemCode)
  if (!source) return { ok: false, error: 'That item code does not exist.' }
  const rowCount = rowCountFor(source)

  const values = {
    widthMm: String(data.widthMm),
    heightMm: String(data.heightMm),
    requiresLabel: data.requiresLabel,
    requiresBarcode: data.requiresBarcode,
    barcodeValue: data.barcodeValue,
    printerName: data.printerName,
    elements: data.elements,
    updatedBy: session.user.id,
    updatedAt: new Date(),
  }
  await db
    .insert(labelTemplate)
    .values({ itemCode: data.itemCode, rowCount, createdBy: session.user.id, ...values })
    .onConflictDoUpdate({ target: [labelTemplate.itemCode, labelTemplate.rowCount], set: values })
  return { ok: true, rowCount }
}
