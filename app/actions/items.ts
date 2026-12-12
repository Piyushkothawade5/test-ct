'use server'

import { revalidatePath } from 'next/cache'
import { and, eq, inArray, ne } from 'drizzle-orm'
import { db } from '@/lib/db'
import { coreMaterial, item, swgSize } from '@/lib/db/schema'
import { getItemActor } from '@/lib/items/access'
import { agreedDimensions } from '@/lib/items/queries'
import type { ActionResult } from '@/lib/items/types'
import { flattenIssues, ITEM_CODE_PATTERN, itemInputSchema, type ItemInput } from '@/lib/items/validation'

const NO_PERMISSION = { ok: false as const, error: "You don't have permission to edit items." }

async function checkReferences(input: ItemInput): Promise<Record<string, string>> {
  const errors: Record<string, string> = {}
  const materials = [...new Set(input.cores.flatMap((c) => c.elements.map((e) => e.material)))]
  const gauges = [...new Set(input.cores.flatMap((core) => core.windings.flatMap((w) => w.conductors.map((c) => c.swg))))]

  const [knownMaterials, knownGauges] = await Promise.all([
    materials.length
      ? db
          .select({ name: coreMaterial.name })
          .from(coreMaterial)
          .where(and(inArray(coreMaterial.name, materials), eq(coreMaterial.active, true)))
      : [],
    gauges.length ? db.select({ gauge: swgSize.gauge }).from(swgSize).where(inArray(swgSize.gauge, gauges)) : [],
  ])
  const materialSet = new Set(knownMaterials.map((m) => m.name))
  const gaugeSet = new Set(knownGauges.map((g) => g.gauge))

  input.cores.forEach((core, ci) =>
    core.elements.forEach((el, ei) => {
      if (!materialSet.has(el.material)) errors[`cores.${ci}.elements.${ei}.material`] = 'Unknown core material'
    }),
  )
  input.cores.forEach((core, ci) =>
    core.windings.forEach((w, wi) =>
      w.conductors.forEach((c, cdi) => {
        if (!gaugeSet.has(c.swg)) errors[`cores.${ci}.windings.${wi}.conductors.${cdi}.swg`] = 'Unknown SWG'
      }),
    ),
  )
  return errors
}

function isUniqueViolation(error: unknown) {
  const code = (error as { code?: string; cause?: { code?: string } })?.code ?? (error as { cause?: { code?: string } })?.cause?.code
  return code === '23505'
}

async function validate(raw: unknown) {
  const parsed = itemInputSchema.safeParse(raw)
  if (!parsed.success) {
    return { ok: false as const, error: 'Please fix the highlighted fields.', fieldErrors: flattenIssues(parsed.error) }
  }
  const refErrors = await checkReferences(parsed.data)
  if (Object.keys(refErrors).length) {
    return { ok: false as const, error: 'Some reference values are not recognised.', fieldErrors: refErrors }
  }
  return { ok: true as const, data: parsed.data }
}

const DUPLICATE = {
  ok: false as const,
  error: 'This item code is already in use.',
  fieldErrors: { itemCode: 'Item code already exists' },
}

export async function createItem(raw: unknown): Promise<ActionResult<{ id: number }>> {
  const actor = await getItemActor('edit')
  if (!actor) return NO_PERMISSION

  const result = await validate(raw)
  if (!result.ok) return result

  try {
    const [created] = await db
      .insert(item)
      .values({ ...result.data, createdBy: actor.userId, updatedBy: actor.userId })
      .returning({ id: item.id })
    revalidatePath('/items')
    return { ok: true, data: { id: created.id } }
  } catch (error) {
    if (isUniqueViolation(error)) return DUPLICATE
    console.error('[items] create failed', error)
    return { ok: false, error: 'Could not save the item. Please try again.' }
  }
}

export async function updateItem(id: number, raw: unknown): Promise<ActionResult<{ id: number }>> {
  if (!Number.isInteger(id) || id <= 0) return { ok: false, error: 'Invalid item' }
  const actor = await getItemActor('edit')
  if (!actor) return NO_PERMISSION

  const result = await validate(raw)
  if (!result.ok) return result

  try {
    const [updated] = await db
      .update(item)
      .set({ ...result.data, updatedBy: actor.userId, updatedAt: new Date() })
      .where(eq(item.id, id))
      .returning({ id: item.id })
    if (!updated) return { ok: false, error: 'This item no longer exists.' }
    revalidatePath('/items')
    revalidatePath(`/items/${id}`)
    return { ok: true, data: { id } }
  } catch (error) {
    if (isUniqueViolation(error)) return DUPLICATE
    console.error('[items] update failed', error)
    return { ok: false, error: 'Could not save the item. Please try again.' }
  }
}

export async function isItemCodeAvailable(code: string, excludeId?: number): Promise<boolean> {
  const actor = await getItemActor('edit')
  if (!actor || typeof code !== 'string' || !ITEM_CODE_PATTERN.test(code)) return false
  const [existing] = await db
    .select({ id: item.id })
    .from(item)
    .where(
      excludeId && Number.isInteger(excludeId)
        ? and(eq(item.itemCode, code), ne(item.id, excludeId))
        : eq(item.itemCode, code),
    )
    .limit(1)
  return !existing
}

export async function suggestDimensions(customerPartCode: string, excludeId?: number) {
  const actor = await getItemActor('edit')
  if (!actor || typeof customerPartCode !== 'string') return { status: 'none' as const }
  const code = customerPartCode.trim().slice(0, 60)
  if (!code) return { status: 'none' as const }
  return agreedDimensions(code, excludeId && Number.isInteger(excludeId) ? excludeId : undefined)
}
