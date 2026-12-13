import 'server-only'
import { asc, eq, isNotNull, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { appSetting, coreMaterial, item, swgSize } from '@/lib/db/schema'

export type SettingsResult = { ok: true } | { ok: false; error: string }

export type MaterialRow = { id: number; name: string; active: boolean }
export type SwgRow = { gauge: number; diameterMm: string }
export type CtRules = {
  pattern: string
  sequencePadding: number
  ctTypeCodes: Record<string, string>
}
export type CtTypeUsage = { ctType: string; items: number }

const fail = (error: string): SettingsResult => ({ ok: false, error })

export async function listMaterials(): Promise<MaterialRow[]> {
  return db.select().from(coreMaterial).orderBy(asc(coreMaterial.name))
}

export async function addMaterial(rawName: string): Promise<SettingsResult> {
  const name = rawName.trim()
  if (!name || name.length > 60) return fail('Enter a material name of up to 60 characters.')
  const existing = await db
    .select({ id: coreMaterial.id })
    .from(coreMaterial)
    .where(sql`lower(${coreMaterial.name}) = lower(${name})`)
    .limit(1)
  if (existing.length) return fail(`"${name}" already exists.`)
  await db.insert(coreMaterial).values({ name })
  return { ok: true }
}

export async function setMaterialActive(id: number, active: boolean): Promise<SettingsResult> {
  await db.update(coreMaterial).set({ active }).where(eq(coreMaterial.id, id))
  return { ok: true }
}

export async function listSwg(): Promise<SwgRow[]> {
  return db.select().from(swgSize).orderBy(asc(swgSize.gauge))
}

export async function saveSwg(gauge: number, diameterMm: number): Promise<SettingsResult> {
  if (!Number.isInteger(gauge) || gauge < 0 || gauge > 100) return fail('Gauge must be a whole number from 0 to 100.')
  if (!Number.isFinite(diameterMm) || diameterMm <= 0 || diameterMm > 50) return fail('Diameter must be greater than 0 and at most 50 mm.')
  const value = diameterMm.toFixed(4)
  await db
    .insert(swgSize)
    .values({ gauge, diameterMm: value })
    .onConflictDoUpdate({ target: swgSize.gauge, set: { diameterMm: value } })
  return { ok: true }
}

export async function deleteSwg(gauge: number): Promise<SettingsResult> {
  await db.delete(swgSize).where(eq(swgSize.gauge, gauge))
  return { ok: true }
}

export async function loadCtRules(): Promise<CtRules> {
  const [row] = await db.select({ value: appSetting.value }).from(appSetting).where(eq(appSetting.key, 'serial.rule')).limit(1)
  const value = (row?.value ?? {}) as Partial<CtRules>
  return {
    pattern: typeof value.pattern === 'string' ? value.pattern : '{yymm}{code}{seq}',
    sequencePadding: typeof value.sequencePadding === 'number' ? value.sequencePadding : 5,
    ctTypeCodes: value.ctTypeCodes && typeof value.ctTypeCodes === 'object' ? value.ctTypeCodes : {},
  }
}

export async function saveCtRules(input: CtRules): Promise<SettingsResult> {
  if (typeof input.pattern !== 'string' || !input.pattern.includes('{seq}')) return fail('The serial pattern must contain {seq}.')
  if (!input.pattern.includes('{code}')) return fail('The serial pattern must contain {code} so each CT type gets its own series.')
  if (!Number.isInteger(input.sequencePadding) || input.sequencePadding < 1 || input.sequencePadding > 10) {
    return fail('Sequence padding must be between 1 and 10.')
  }
  const codes: Record<string, string> = {}
  const used = new Set<string>()
  for (const [rawType, rawCode] of Object.entries(input.ctTypeCodes ?? {})) {
    const type = rawType.trim()
    const code = String(rawCode).trim().toUpperCase()
    if (!type || type.length > 60) return fail('Each CT type must be 1 to 60 characters.')
    if (!/^[A-Z0-9]{1,6}$/.test(code)) return fail(`Code for "${type}" must be 1 to 6 letters or digits.`)
    if (type in codes) return fail(`CT type "${type}" is listed twice.`)
    if (used.has(code)) return fail(`Code "${code}" is used by more than one CT type.`)
    used.add(code)
    codes[type] = code
  }
  const value = { pattern: input.pattern, sequencePadding: input.sequencePadding, ctTypeCodes: codes }
  await db
    .insert(appSetting)
    .values({ key: 'serial.rule', value })
    .onConflictDoUpdate({ target: appSetting.key, set: { value, updatedAt: new Date() } })
  return { ok: true }
}

export async function ctTypesInUse(): Promise<CtTypeUsage[]> {
  const rows = await db
    .select({ ctType: item.ctType, items: sql<number>`count(*)::int` })
    .from(item)
    .where(isNotNull(item.ctType))
    .groupBy(item.ctType)
    .orderBy(asc(item.ctType))
  return rows.map((r) => ({ ctType: r.ctType as string, items: r.items }))
}
