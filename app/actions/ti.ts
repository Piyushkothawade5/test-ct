'use server'

import { revalidatePath } from 'next/cache'
import { getTiActor } from '@/lib/ti/access'
import { getTi } from '@/lib/ti/queries'
import { checkTi, rejectTi, reopenTi, saveTi } from '@/lib/ti/service'
import type { TiCorrection, TiInput, TiResult, TiRow } from '@/lib/ti/types'

const DENIED = { ok: false as const, error: "You don't have permission to do this." }
const NOT_FOUND = { ok: false as const, error: 'This TI no longer exists.' }

const validId = (id: number) => Number.isInteger(id) && id > 0

async function done(result: TiResult<TiRow>): Promise<TiResult<TiRow>> {
  if (result.ok) revalidatePath('/ti', 'layout')
  return result
}

export async function saveTiAction(id: number, input: TiInput, submit: boolean): Promise<TiResult<TiRow>> {
  const actor = await getTiActor()
  if (!actor?.canEdit) return DENIED
  if (!validId(id)) return NOT_FOUND
  const current = await getTi(id)
  if (!current) return NOT_FOUND
  return done(await saveTi(actor.userId, id, input, submit === true))
}

export async function checkTiAction(id: number): Promise<TiResult<TiRow>> {
  const actor = await getTiActor()
  if (!actor?.canReview) return DENIED
  if (!validId(id)) return NOT_FOUND
  return done(await checkTi(actor.userId, id))
}

export async function rejectTiAction(id: number, corrections: TiCorrection[], note: string): Promise<TiResult<TiRow>> {
  const actor = await getTiActor()
  if (!actor?.canReview) return DENIED
  if (!validId(id)) return NOT_FOUND
  return done(await rejectTi(actor.userId, id, Array.isArray(corrections) ? corrections : [], String(note ?? '')))
}

export async function reopenTiAction(id: number, reason: string): Promise<TiResult<TiRow>> {
  const actor = await getTiActor()
  if (!actor?.isAdmin) return DENIED
  if (!validId(id)) return NOT_FOUND
  return done(await reopenTi(actor.userId, id, String(reason ?? '')))
}
