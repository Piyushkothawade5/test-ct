'use server'

import { revalidatePath } from 'next/cache'
import { setDefaultApprover } from '@/lib/ti/service'
import { getUserAdmin } from '@/lib/users/service'
import {
  addMaterial,
  deleteSwg,
  saveCtRules,
  saveSwg,
  setMaterialActive,
  type CtRules,
  type SettingsResult,
} from '@/lib/settings/master'
import type { TiResult } from '@/lib/ti/types'

const DENIED: SettingsResult = { ok: false, error: "You don't have permission to change settings." }

async function guarded(run: () => Promise<SettingsResult>): Promise<SettingsResult> {
  if (!(await getUserAdmin())) return DENIED
  try {
    const result = await run()
    if (result.ok) revalidatePath('/', 'layout')
    return result
  } catch {
    return { ok: false, error: 'Could not save the change. Try again.' }
  }
}

export async function setDefaultApproverAction(userId: string): Promise<TiResult> {
  const admin = await getUserAdmin()
  if (!admin) return { ok: false, error: "You don't have permission to change settings." }
  if (typeof userId !== 'string' || !userId) return { ok: false, error: 'Choose an approver.' }
  const result = await setDefaultApprover(userId)
  if (result.ok) revalidatePath('/', 'layout')
  return result
}

export const addMaterialAction = async (name: string) => guarded(() => addMaterial(String(name ?? '')))

export const setMaterialActiveAction = async (id: number, active: boolean) =>
  guarded(() => setMaterialActive(Number(id), Boolean(active)))

export const saveSwgAction = async (gauge: number, diameterMm: number) =>
  guarded(() => saveSwg(Number(gauge), Number(diameterMm)))

export const deleteSwgAction = async (gauge: number) => guarded(() => deleteSwg(Number(gauge)))

export const saveCtRulesAction = async (rules: CtRules) =>
  guarded(() =>
    saveCtRules({
      pattern: String(rules?.pattern ?? ''),
      sequencePadding: Number(rules?.sequencePadding),
      ctTypeCodes: rules?.ctTypeCodes && typeof rules.ctTypeCodes === 'object' ? rules.ctTypeCodes : {},
    }),
  )
