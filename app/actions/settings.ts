'use server'

import { revalidatePath } from 'next/cache'
import { setDefaultApprover } from '@/lib/ti/service'
import { getUserAdmin } from '@/lib/users/service'
import type { TiResult } from '@/lib/ti/types'

export async function setDefaultApproverAction(userId: string): Promise<TiResult> {
  const admin = await getUserAdmin()
  if (!admin) return { ok: false, error: "You don't have permission to change settings." }
  if (typeof userId !== 'string' || !userId) return { ok: false, error: 'Choose an approver.' }
  const result = await setDefaultApprover(userId)
  if (result.ok) revalidatePath('/', 'layout')
  return result
}
